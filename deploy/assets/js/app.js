/* app.js — v3 业务逻辑：兑换 / 7 分类实时价格 / 详情页 / 持仓 / 预警 / 排行 / 备份
 * 规范见 shared/specs/finance-terminal-v2.md。核心计算一律走 FinanceCore。
 * 存储键名不变（gft.watchlist.v1 / holdings.v1 / alerts.v1），新增 gft.settings.v1；
 * 旧数据（v1 字符串自选、done 布尔预警、Space 式符号）在读取时归一化，不删除不重置。 */
(function(){
  'use strict';
  var CFG = window.GFT_CONFIG, U = window.SharedUtils, API = window.GFT_API, CH = window.GFT_CHARTS, FC = window.FinanceCore;
  var state = { fx:null, crypto:null, gold:null, silver:null, markets:null, rankQuotes:null, rankQuotesAt:null, auto:true, timer:null, lastRefresh:null,
    converterList:[], offlineFx:false, offlineCrypto:false,
    catalog:[], catalogBySymbol:{}, catalogLoaded:false,
    view:'home', detailSymbol:null, detailRange:'1D', detailIndicator:'none',
    activeCategory:'index',
    rankTab:'gainers', rankFilter:'all', editingHoldingId:null, editingAlertId:null };
  var $ = function(id){ return document.getElementById(id); };
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }

  // 目录加载失败时的最小内置目录（仅保证页面可用；正常情况用 shared/data/symbols.json）
  var EMBEDDED_CATALOG = [
    { symbol:'bitcoin', assetClass:'crypto', code:'BTC', nameZh:'比特币', nameEn:'Bitcoin', pinyin:'bi te bi', exchange:'CRYPTO', exchangeZh:'加密货币', tradingViewSymbol:'BITSTAMP:BTCUSD', currency:'USD', group:'' },
    { symbol:'ethereum', assetClass:'crypto', code:'ETH', nameZh:'以太坊', nameEn:'Ethereum', pinyin:'yi tai fang', exchange:'CRYPTO', exchangeZh:'加密货币', tradingViewSymbol:'BITSTAMP:ETHUSD', currency:'USD', group:'' },
    { symbol:'gold', assetClass:'metal', code:'XAU', nameZh:'黄金', nameEn:'Gold', pinyin:'huang jin', exchange:'METAL', exchangeZh:'贵金属', tradingViewSymbol:'OANDA:XAUUSD', currency:'USD', group:'' },
    { symbol:'silver', assetClass:'metal', code:'XAG', nameZh:'白银', nameEn:'Silver', pinyin:'bai yin', exchange:'METAL', exchangeZh:'贵金属', tradingViewSymbol:'OANDA:XAGUSD', currency:'USD', group:'' },
    { symbol:'USD/CNY', assetClass:'fx', code:'USD/CNY', nameZh:'美元/人民币', nameEn:'US Dollar / Chinese Yuan', pinyin:'mei yuan ren min bi', exchange:'FX', exchangeZh:'外汇', tradingViewSymbol:'FX:USDCNY', currency:'CNY', group:'' },
    { symbol:'USD/THB', assetClass:'fx', code:'USD/THB', nameZh:'美元/泰铢', nameEn:'US Dollar / Thai Baht', pinyin:'mei yuan tai zhu', exchange:'FX', exchangeZh:'外汇', tradingViewSymbol:'FX:USDTHB', currency:'THB', group:'' },
    { symbol:'SPX', assetClass:'index', code:'SPX', nameZh:'标普500', nameEn:'S&P 500', pinyin:'biao pu 500', exchange:'INDEX', exchangeZh:'指数', tradingViewSymbol:'SP:SPX', currency:'USD', group:'' },
    { symbol:'NDX', assetClass:'index', code:'NDX', nameZh:'纳斯达克100', nameEn:'Nasdaq 100', pinyin:'na si da ke 100', exchange:'INDEX', exchangeZh:'指数', tradingViewSymbol:'NASDAQ:NDX', currency:'USD', group:'' }
  ];

  /* ---------- 设置 ---------- */
  function loadSettings(){
    var stored = U.store.get(CFG.storageKeys.settings, null);
    return FC.normalizeSettings(stored || {});
  }
  function getSettings(){ if(!state.settings) state.settings = loadSettings(); return state.settings; }
  function saveSettings(){ U.store.set(CFG.storageKeys.settings, getSettings()); }

  /* ---------- 数据读取（归一化，不删除旧数据） ---------- */
  // 自选读取：种子默认只在键从未存在时写一次；键存在但读不出（损坏）时返回 []
  // 且不写回，损坏原值保留待恢复（见 FinanceCore.loadWatchlist）。
  function getWatchlist(){
    var key = CFG.storageKeys.watchlist;
    var r = FC.loadWatchlist(U.store.get(key, null), U.store.has(key), CFG.defaultWatchlist);
    if(r.seed) U.store.set(key, r.list);
    return r.list;
  }
  function saveWatchlist(list){ U.store.set(CFG.storageKeys.watchlist, list); }
  function getHoldings(){
    var raw = U.store.get(CFG.storageKeys.holdings, []);
    return (Array.isArray(raw) ? raw : []).map(function(h){
      return { id:h.id, symbol:FC.normalizeSymbol(h.symbol, 'portable'), qty:h.qty, cost:h.cost };
    });
  }
  function saveHoldings(list){ U.store.set(CFG.storageKeys.holdings, list); }
  function getAlerts(){
    var raw = U.store.get(CFG.storageKeys.alerts, []);
    return (Array.isArray(raw) ? raw : []).map(function(a){ return FC.normalizeAlertEntry(a); }).filter(function(a){ return !!a; });
  }
  function saveAlerts(list){ U.store.set(CFG.storageKeys.alerts, list); }

  /* ---------- 目录 ---------- */
  async function loadCatalog(){
    var urls = [CFG.catalog.primary, CFG.catalog.fallback];
    for(var i=0;i<urls.length;i++){
      try{
        var res = await fetch(urls[i]);
        if(!res.ok) continue;
        var data = await res.json();
        if(Array.isArray(data) && data.length > 50){ setCatalog(data); return true; }
      }catch(e){ /* 试下一个来源 */ }
    }
    setCatalog(EMBEDDED_CATALOG);
    return false;
  }
  function setCatalog(data){
    state.catalog = data;
    state.catalogBySymbol = {};
    data.forEach(function(e){ state.catalogBySymbol[e.symbol] = e; });
    state.catalogLoaded = true;
  }
  function catalogEntry(symbol){
    var s = FC.normalizeSymbol(symbol, 'portable');
    return state.catalogBySymbol[s] || null;
  }
  function displayName(symbol){
    var e = catalogEntry(symbol);
    if(e) return e.nameZh || e.nameEn || e.symbol;
    var map = { 'fx-usd-cny':'美元/人民币', 'bitcoin':'比特币', 'ethereum':'以太坊', 'gold':'黄金', 'silver':'白银' };
    return map[symbol] || symbol;
  }
  // v3.5.3 两行产品名：第一行中文名，第二行英文名/代码（FinanceCore.productSubName
  // 定规则：外汇用货币对、股票用代码、贵金属用交易代码、加密用英文名、指数短英文名
  // 否则用 symbol）。无目录条目时第二行用 symbol 本身。
  function subFor(symbol){
    var e = catalogEntry(symbol);
    if(e) return FC.productSubName(e);
    return FC.normalizeSymbol(symbol, 'portable');
  }
  function nameLinesHtml(zh, sub){
    return '<span class="pname"><span class="pzh">'+esc(zh)+'</span><span class="psub">'+esc(sub)+'</span></span>';
  }
  function nameCellHtml(symbol){
    return nameLinesHtml(displayName(symbol), subFor(symbol));
  }
  function categoryOf(symbol){
    var e = catalogEntry(symbol);
    if(e) return e.assetClass;
    var w = getWatchlist().filter(function(x){ return x.symbol === FC.normalizeSymbol(symbol, 'portable'); })[0];
    return w ? w.category : '';
  }
  function categoryLabel(id){
    var c = CFG.categories.filter(function(x){ return x.id === id; })[0];
    return c ? c.label : id;
  }
  function isMapped(symbol){
    if(catalogEntry(symbol)) return true;
    return ['bitcoin','ethereum','solana','binancecoin','ripple','dogecoin','gold','silver'].indexOf(FC.normalizeSymbol(symbol, 'portable')) >= 0;
  }

  /* ---------- 价格解析（不编造：无直连价返回 available:false） ---------- */
  // 过期按源更新时间（sourceUpdatedAt）算，不按抓取时间算：日更价抓回来
  // 也不会因为“刚抓”就冒充新鲜。kind 取结果自带的 kind（如 'intraday'）。
  function isResultStale(kind, res){
    if(!res || !res.ok) return false;
    var k = (res && res.kind) || kind;
    var max = CFG.freshness && CFG.freshness[k] ? CFG.freshness[k].maxAgeMs : null;
    var when = (res && res.sourceUpdatedAt) || (res && res.fetchedAt);
    return FC.isStale(when, max);
  }
  function priceInfo(symbol){
    var s = FC.normalizeSymbol(symbol, 'portable');
    var e = catalogEntry(s);
    var kind = e ? e.assetClass : '';
    // 加密货币
    if(state.crypto && state.crypto.ok && state.crypto.data[s]){
      var cOffline = !!state.crypto.offline;
      // 离线缓存价（v3.5.3）：跳过 5 分钟过期判定，直接显示缓存价并标注
      // “离线缓存”；在线价仍按源更新时间判过期（外汇 36 小时规则不动）。
      var stale = cOffline ? false : isResultStale('crypto', state.crypto);
      return { symbol:s, kind:'crypto', price: stale ? null : state.crypto.data[s].usd,
        change: stale ? null : state.crypto.data[s].usd_24h_change,
        source: state.crypto.source, sourceUpdatedAt: state.crypto.sourceUpdatedAt, fetchedAt: state.crypto.fetchedAt,
        cached: cOffline,
        stale: stale, available: !stale, error: stale ? '数据过期，请刷新' : (state.crypto.fallback ? '备用 Binance，无 24h 涨跌' : '') };
    }
    // 贵金属
    if(s === 'gold' || s === 'silver'){
      var m = s === 'gold' ? state.gold : state.silver;
      var mOffline = !!(m && m.offline);
      // 离线缓存价（v3.5.3）：跳过 10 分钟过期判定，直接显示缓存价并标注
      // “离线缓存”（标签本身说明是旧价，不冒充新鲜）；在线价仍按源更新时间判过期。
      var mStale = mOffline ? false : isResultStale('metal', m);
      return { symbol:s, kind:'metal', price: (m && m.ok && !mStale) ? m.price : null, change: null,
        source:'gold-api.com', sourceUpdatedAt: m && m.ok ? m.sourceUpdatedAt : null, fetchedAt: m ? m.fetchedAt : null,
        cached: mOffline,
        stale: mStale, available: !!(m && m.ok && !mStale), error: mStale ? '数据过期，请刷新' : (m && !m.ok ? m.error : '') };
    }
    // 外汇：用汇率表交叉算价；Yahoo 日内源带当日涨跌（pairChanges），日更备用源无涨跌
    var pair = s;
    if(pair === 'fx-usd-cny') pair = 'USD/CNY';
    if(pair.indexOf('/') > 0 && state.fx && state.fx.ok){
      var parts = pair.split('/');
      var rate = FC.convertCurrency(1, parts[0], parts[1], state.fx.rates);
      var fStale = isResultStale('fx', state.fx);
      var pairChange = (state.fx.pairChanges && state.fx.pairChanges[pair] !== undefined) ? state.fx.pairChanges[pair] : null;
      return { symbol:s, kind:'fx', fxKind: state.fx.kind || 'fx', fallback: !!state.fx.fallback,
        cached: !!state.fx.offline,
        price: (rate === null || fStale) ? null : rate, change: pairChange,
        source: state.fx.source, sourceUpdatedAt: state.fx.sourceUpdatedAt, fetchedAt: state.fx.fetchedAt,
        stale: fStale, available: rate !== null && !fStale, error: fStale ? '数据过期，请刷新' : (rate === null ? '该货币对暂无汇率' : '') };
    }
    // 指数 / 美股 / 中国股票 / 香港股票 / 原油：便携版无直连数字价，价格见 TradingView 图表
    if(kind === 'index' || kind === 'us-stock' || kind === 'cn-stock' || kind === 'hk-stock'){
      return { symbol:s, kind:kind, price:null, change:null, source:'TradingView',
        sourceUpdatedAt:null, fetchedAt: state.lastRefresh, stale:false, available:false, error:'价格见图表' };
    }
    return { symbol:s, kind:kind, price:null, change:null, source:'—', sourceUpdatedAt:null,
      fetchedAt:null, stale:false, available:false, error:'不可用' };
  }
  function freshnessText(info){
    if(!info) return '';
    if(info.stale) return '过期';
    if(info.cached) return '离线缓存';
    if(info.kind === 'fx'){
      if(info.fxKind === 'intraday') return '刷新后更新';
      return info.fallback ? '日更（备用）' : '日更';
    }
    if(info.kind === 'crypto' || info.kind === 'metal') return '近实时';
    if(info.kind === 'index' || info.kind === 'us-stock' || info.kind === 'cn-stock' || info.kind === 'hk-stock') return '实时/延迟以 TradingView 为准';
    return '';
  }
  /* 黄金人民币价（v3.5.1）：美元价（美元/盎司）→ 元/克，用兑换区同一张汇率表
     （state.fx.rates，优先日内价；离线时为缓存汇率，调用方在标注里说明）。
     返回 { value, rate, fxOffline }；金价本身无价/过期返回 null（整行按现有
     “不可用”/“数据过期”处理）；金价有但汇率缺失返回 { value:null, rate:null }，
     调用方显示“暂无人民币价”，不编造数字。 */
  function goldCnyInfo(){
    var info = priceInfo('gold');
    if(!info || info.price === null || info.price === undefined) return null;
    var rate = (state.fx && state.fx.ok && state.fx.rates) ? Number(state.fx.rates.CNY) : NaN;
    var value = FC.goldCnyPerGram(info.price, rate);
    return { value: value, rate: (Number.isFinite(rate) && rate > 0) ? rate : null,
      fxOffline: !!(state.fx && state.fx.offline) };
  }

  /* ---------- 兑换区（v3.5：全球货币搜索 + 离线缓存汇率） ---------- */
  // 缓存结构 { fx:{rates,kind,source,sourceUpdatedAt,pairChanges,savedAt},
  //            crypto:{data,source,savedAt} }，键名 gft.fx-cache.v1（新增，不改旧键）。
  // 每次成功取到汇率/加密价后立即写缓存；页面退出/隐藏时（pagehide/beforeunload）
  // 再存一次当前汇率。无网时用缓存兑换并明确标注“离线缓存”“约”，不编造汇率。
  function loadFxCache(){
    try{ return U.store.get(CFG.storageKeys.fxCache, null); }catch(e){ return null; }
  }
  // 缓存读入 state（离线态，供入口与刷新失败回落共用；纯读缓存，不改写）。
  // 返回 { fx, crypto, metals, markets }：各为是否读到了可用缓存。缓存的
  // sourceUpdatedAt 原样保留，过期仍按源更新时间 36 小时判定，不拿缓存写入
  // 时间冒充新鲜。only 可指定只恢复其中几部分（如 { fx:false }），
  // refreshAll 里金属/排行失败时用它，避免把刚取到的新鲜汇率/加密价盖回缓存。
  function applyFxCache(only){
    only = only || {};
    var want = function(k){ return only[k] !== false; };
    var c = loadFxCache();
    var applied = { fx: false, crypto: false, metals: false, markets: false };
    if(want('fx') && c && c.fx && c.fx.rates && Object.keys(c.fx.rates).length){
      state.fx = { ok:true, offline:true, kind: c.fx.kind || 'fx', source: c.fx.source || '缓存',
        fallback:true, fetchedAt: new Date(c.fx.savedAt),
        sourceUpdatedAt: c.fx.sourceUpdatedAt ? new Date(c.fx.sourceUpdatedAt) : new Date(c.fx.savedAt),
        updatedAt: c.fx.sourceUpdatedAt ? new Date(c.fx.sourceUpdatedAt) : new Date(c.fx.savedAt),
        base:'USD', rates: c.fx.rates, pairChanges: c.fx.pairChanges || {},
        filledFrom:null, filledCurrencies:[], cacheSavedAt: c.fx.savedAt };
      state.offlineFx = true; applied.fx = true;
    }
    if(want('crypto') && c && c.crypto && c.crypto.data && Object.keys(c.crypto.data).length){
      state.crypto = { ok:true, offline:true, source: c.crypto.source || '缓存',
        fetchedAt: new Date(c.crypto.savedAt), sourceUpdatedAt: new Date(c.crypto.savedAt),
        updatedAt: new Date(c.crypto.savedAt), data: c.crypto.data, cacheSavedAt: c.crypto.savedAt };
      state.offlineCrypto = true; applied.crypto = true;
    }
    // 贵金属缓存价（v3.5.3）：断网时价格行显示上次缓存价并标注“离线缓存”，
    // 而不是“不可用”；过期判定在 priceInfo 里对离线价跳过（标签本身说明是旧价）。
    if(want('metals') && c && c.metals){
      ['gold','silver'].forEach(function(kind){
        var mm = c.metals[kind];
        if(mm && typeof mm.price === 'number'){
          state[kind] = { ok:true, offline:true, source:'gold-api.com',
            fetchedAt: new Date(mm.savedAt),
            sourceUpdatedAt: mm.sourceUpdatedAt ? new Date(mm.sourceUpdatedAt) : new Date(mm.savedAt),
            updatedAt: mm.sourceUpdatedAt ? new Date(mm.sourceUpdatedAt) : new Date(mm.savedAt),
            price: mm.price, currency:'USD', cacheSavedAt: mm.savedAt };
          applied.metals = true;
        }
      });
    }
    // 排行缓存（v3.5.3）：CoinGecko markets 列表，断网时排行榜照常显示缓存数据
    if(want('markets') && c && c.markets && Array.isArray(c.markets.data) && c.markets.data.length){
      state.markets = { ok:true, offline:true, source: c.markets.source || 'CoinGecko',
        fetchedAt: new Date(c.markets.savedAt), sourceUpdatedAt: new Date(c.markets.savedAt),
        updatedAt: new Date(c.markets.savedAt), data: c.markets.data, cacheSavedAt: c.markets.savedAt };
      applied.markets = true;
    }
    return applied;
  }
  function saveFxCache(){
    try{
      var prev = loadFxCache() || {};
      if(state.fx && state.fx.ok && !state.fx.offline){
        prev.fx = { rates: state.fx.rates, kind: state.fx.kind, source: state.fx.source,
          sourceUpdatedAt: state.fx.sourceUpdatedAt ? new Date(state.fx.sourceUpdatedAt).toISOString() : null,
          pairChanges: state.fx.pairChanges || {}, savedAt: Date.now() };
      }
      if(state.crypto && state.crypto.ok && !state.crypto.offline){
        prev.crypto = { data: state.crypto.data, source: state.crypto.source, savedAt: Date.now() };
      }
      // 贵金属与排行缓存（v3.5.3）：在线取到价才写，离线不覆盖旧缓存
      if(state.gold && state.gold.ok && !state.gold.offline){
        prev.metals = prev.metals || {};
        prev.metals.gold = { price: state.gold.price,
          sourceUpdatedAt: state.gold.sourceUpdatedAt ? new Date(state.gold.sourceUpdatedAt).toISOString() : null, savedAt: Date.now() };
      }
      if(state.silver && state.silver.ok && !state.silver.offline){
        prev.metals = prev.metals || {};
        prev.metals.silver = { price: state.silver.price,
          sourceUpdatedAt: state.silver.sourceUpdatedAt ? new Date(state.silver.sourceUpdatedAt).toISOString() : null, savedAt: Date.now() };
      }
      if(state.markets && state.markets.ok && !state.markets.offline){
        prev.markets = { data: state.markets.data, source: state.markets.source, savedAt: Date.now() };
      }
      if(!prev.fx && !prev.crypto && !prev.metals && !prev.markets) return;
      U.store.set(CFG.storageKeys.fxCache, prev);
    }catch(e){ /* 缓存写失败不影响主流程 */ }
  }
  // 加密美元价表 {BTC: 59077, …}，仅当加密价可用时返回（离线缓存价同样可用，标注见 renderConverter）
  function cryptoUsdMap(){
    var map = {};
    if(!state.crypto || !state.crypto.ok || !state.crypto.data) return map;
    state.catalog.forEach(function(e){
      if(e.assetClass !== 'crypto') return;
      var d = state.crypto.data[e.symbol];
      if(d && typeof d.usd === 'number') map[e.code] = d.usd;
    });
    return map;
  }
  function converterCryptoMeta(){
    return state.catalog.filter(function(e){ return e.assetClass === 'crypto'; }).map(function(e){
      return { code: e.code, zh: e.nameZh || null, en: e.nameEn || e.code, pinyin: e.pinyin || '', kind: 'crypto' };
    });
  }
  function isCryptoCode(code){
    return state.catalog.some(function(e){ return e.assetClass === 'crypto' && e.code === code; });
  }
  // 可选货币列表：只含当下有价的货币（法币以汇率表为准，加密以 CoinGecko 价为准）；
  // 汇率未加载时先用 CFG.currencies 默认 15 种顶上，首刷后按实际有价重建。
  function rebuildConverterList(){
    var rates = (state.fx && state.fx.ok) ? state.fx.rates : null;
    var cryptoUsd = cryptoUsdMap();
    var cryptos = converterCryptoMeta().filter(function(c){ return typeof cryptoUsd[c.code] === 'number'; });
    if(!rates || !Object.keys(rates).length){
      var fallbackRates = {};
      (CFG.currencies || []).forEach(function(c){ fallbackRates[c] = 1; });
      state.converterList = FC.listConverterCurrencies(fallbackRates, cryptos);
      return;
    }
    state.converterList = FC.listConverterCurrencies(rates, cryptos);
  }
  function renderConverterOptions(side){
    var sel = $(side === 'from' ? 'fx-from' : 'fx-to');
    var qEl = $(side === 'from' ? 'fx-from-search' : 'fx-to-search');
    if(!sel) return;
    var cur = sel.value;
    var q = qEl ? qEl.value : '';
    var list = q ? FC.searchCurrencies(state.converterList, q) : state.converterList.slice();
    if(cur && !list.some(function(x){ return x.code === cur; })){
      var curItem = state.converterList.filter(function(x){ return x.code === cur; })[0];
      if(curItem) list = [curItem].concat(list);
    }
    sel.innerHTML = list.map(function(x){
      return '<option value="'+esc(x.code)+'"'+(x.code === cur ? ' selected' : '')+'>'+esc(FC.currencyDisplayName(x))+'</option>';
    }).join('');
    if(!cur || sel.value !== cur){
      // 无已选值（首次渲染：init 里在选项生成前设 value 不生效）或当前选中项
      // 已无价（被移出列表）：回落到默认货币对，而不是取列表首项（否则到账货币
      // 永远是 USD，默认 CNY 丢失）。
      sel.value = side === 'from' ? CFG.defaultFrom : CFG.defaultTo;
    }
  }
  function convDecimals(v){
    var a = Math.abs(v);
    if(a !== 0 && a < 0.01) return 6;
    if(a !== 0 && a < 1) return 4;
    return 2;
  }
  function renderConverter(){
    var from=$('fx-from').value, to=$('fx-to').value, amt=parseFloat($('fx-amount').value);
    var out=$('fx-result');
    if(Number.isNaN(amt)){ out.textContent='请输入金额'; return; }
    var rates = (state.fx && state.fx.ok) ? state.fx.rates : null;
    var cryptoUsd = cryptoUsdMap();
    var needCrypto = isCryptoCode(from) || isCryptoCode(to);
    if(!rates && !Object.keys(cryptoUsd).length){
      out.textContent='暂无缓存汇率，请联网后重试';
      return;
    }
    if(!rates && !needCrypto){
      out.textContent='暂无缓存汇率，请联网后重试';
      return;
    }
    if(needCrypto && !Object.keys(cryptoUsd).length){
      out.textContent='该加密货币暂无价格，请联网后重试';
      return;
    }
    var res = FC.convertWithCrypto(amt, from, to, rates || {}, cryptoUsd);
    if(!res){ out.textContent='该货币对暂无汇率'; return; }
    var fromItem = state.converterList.filter(function(x){ return x.code === from; })[0];
    var toItem = state.converterList.filter(function(x){ return x.code === to; })[0];
    var fromLabel = FC.currencyDisplayName(fromItem || FC.currencyMeta(from));
    var toLabel = FC.currencyDisplayName(toItem || FC.currencyMeta(to));
    // 离线：只看本次换算实际用到的那一侧是否走了缓存
    var fxCached = !!(state.fx && state.fx.offline);
    var cryptoCached = needCrypto && !!state.offlineCrypto;
    var offline = fxCached || cryptoCached;
    var approx = offline ? '约 ' : '';
    var note;
    // 缓存是否真的过期：按源更新时间 36 小时判定（不按缓存写入时间）；只有真过期
    // 才提示重新刷新，未过期只标“离线缓存”“约”，不挡数字显示。
    var fxStale = !!(state.fx && isResultStale(state.fx.kind || 'fx', state.fx));
    if(offline){
      var times = [];
      var srcs = [];
      if(fxCached && state.fx.cacheSavedAt){ times.push(new Date(state.fx.cacheSavedAt).getTime()); srcs.push('汇率：' + state.fx.source); }
      if(cryptoCached && state.crypto.cacheSavedAt){ times.push(new Date(state.crypto.cacheSavedAt).getTime()); srcs.push('加密价：' + state.crypto.source); }
      var oldest = times.length ? Math.min.apply(null, times) : null;
      var st = FC.offlineCacheStatus(oldest, Date.now());
      var days = st.ageMs === null ? null : Math.floor(st.ageMs / (24*60*60*1000));
      note = '离线缓存汇率' + (srcs.length ? '（' + srcs.join('；') + '，缓存于 ' + (oldest ? U.formatLocalTime(new Date(oldest)) : '--') + '）' : '（缓存于 ' + (oldest ? U.formatLocalTime(new Date(oldest)) : '--') + '）')
        + '，仅供参考，大概汇率' + (st.old ? ' · 缓存较旧（' + days + ' 天前），仅供参考' : '')
        + (fxStale ? ' · 数据已过期，请点手动刷新' : '');
    } else {
      var fxLabel = state.fx ? FC.freshnessLabel(state.fx.kind || 'fx', state.fx.sourceUpdatedAt) : '';
      if(state.fx && state.fx.fallback && state.fx.kind === 'fx' && !fxStale) fxLabel = '日更（备用）';
      var filledNote = (state.fx && state.fx.filledCurrencies && state.fx.filledCurrencies.length)
        ? ' · 其余 ' + state.fx.filledCurrencies.length + ' 种货币用 ' + (state.fx.filledFrom || '') + '（日更）补全' : '';
      note = '来源：' + (state.fx ? state.fx.source : '—') + ' · 状态：' + fxLabel + (fxStale ? '，请点手动刷新' : '') + ' · 更新：' + U.formatLocalTime(state.fx ? state.fx.sourceUpdatedAt : null) + filledNote;
    }
    out.innerHTML = U.formatNumber(amt,2)+' '+esc(fromLabel)+' = <strong>'+approx+U.formatNumber(res.value, convDecimals(res.value))+' '+esc(toLabel)+'</strong><br><span class="small muted">1 '+esc(fromLabel)+' = '+approx+U.formatNumber(res.rate, convDecimals(res.rate))+' '+esc(toLabel)+' · '+esc(note)+'</span>';
  }

  /* ---------- 实时价格 7 分类 ---------- */
  function rowData(w){
    var info = priceInfo(w.symbol);
    var e = catalogEntry(w.symbol);
    return { entry:e, watch:w, info:info,
      name: displayName(w.symbol),
      code: e ? (e.code || '') : w.symbol,
      price: info.price, change: info.change };
  }
  function renderPrices(){
    var wrap=$('price-categories'); if(!wrap) return;
    var settings = getSettings();
    var list = getWatchlist();
    var favOnly = !!settings.favoritesOnly;
    // 自选按有效分类分组：目录外/分类未知的产品归入 'other'（显示为“其他”标签），
    // 永不静默丢弃。当前选中分类会持久化到设置里，重载后恢复，不再每次回到指数。
    var groups = FC.groupWatchlistByCategory(list, state.catalogBySymbol);
    var hasOther = !!(groups.other && groups.other.length);
    var order = settings.categoryOrder.slice();
    CFG.categories.forEach(function(c){ if(order.indexOf(c.id) < 0) order.push(c.id); });
    if(hasOther && order.indexOf('other') < 0) order.push('other');
    if(order.indexOf(state.activeCategory) < 0 || (state.activeCategory === 'other' && !hasOther)) state.activeCategory = order[0];
    var catId = state.activeCategory;
    var cat = CFG.categories.filter(function(c){ return c.id === catId; })[0];
    // v3.2 横向标签 + 纵向产品列表：7 个分类一行横向排列（手机上可横向滑动），
    // 标签栏只留分类名；点标签切换，下方单个纵向列表显示该分类的自选产品，
    // 一次只显示一个分类。默认选中指数。分类排序（↑↓）保留在列表上方工具条。
    var tabs = order.map(function(id){
      var label = id === 'other' ? '其他' : (CFG.categories.filter(function(x){ return x.id === id; })[0] || {}).label;
      if(!label) return '';
      return '<button class="btn price-tab' + (id === catId ? ' active' : ' secondary') + '" data-tab="'+esc(id)+'" role="tab" aria-selected="'+(id === catId ? 'true' : 'false')+'">'+esc(label)+'</button>';
    }).join('');
    var items = groups[catId] || [];
    var rows = items.map(rowData);
    if(favOnly) rows = rows.filter(function(r){ return r.watch.favorite; });
    rows = FC.sortProducts(rows.map(function(r){ return { symbol:r.watch.symbol, name:r.name, price:r.price, change:r.change, _r:r }; }), settings.productSort)
      .map(function(x){ return x._r; });
    // 收藏置顶：先按收藏分两组再分别排序
    var favs = rows.filter(function(r){ return r.watch.favorite; });
    var rest = rows.filter(function(r){ return !r.watch.favorite; });
    rows = favs.concat(rest);
    var groupRows = {};
    rows.forEach(function(r){
      var g = (r.entry && r.entry.group) || '';
      (groupRows[g] = groupRows[g] || []).push(r);
    });
    var body = '';
    Object.keys(groupRows).forEach(function(g){
      if(g) body += '<div class="small muted" style="margin-top:6px">— ' + esc(g) + ' —</div>';
      body += groupRows[g].map(rowHtml).join('');
    });
    if(!rows.length) body = '<p class="muted small">' + (favOnly ? '本分类暂无收藏。' : '本分类暂无自选，点上方搜索添加产品。') + '</p>';
    // 当前分类来源/状态（单行小字，数据来源必须标注）；外汇分类取实时汇率结果；
    // “其他”分类无固定来源，标注目录外（原名保留）。
    var tabSource = cat ? cat.source : '目录外产品（原名保留）', tabState = '';
    if(catId === 'fx' && state.fx && state.fx.ok){
      tabSource = state.fx.source;
      var fxLbl = FC.freshnessLabel(state.fx.kind || 'fx', state.fx.sourceUpdatedAt);
      if(state.fx.fallback && state.fx.kind === 'fx') fxLbl = '日更（备用）';
      if(state.fx.offline) fxLbl = '离线缓存';
      tabState = ' · ' + fxLbl;
    }
    // 离线缓存的分类在来源行标注“离线缓存”（v3.5.3）
    if(catId === 'crypto' && state.crypto && state.crypto.offline) tabState = ' · 离线缓存';
    if(catId === 'metal' && ((state.gold && state.gold.offline) || (state.silver && state.silver.offline))) tabState = ' · 离线缓存';
    var idx = order.indexOf(catId);
    var noMove = catId === 'other' || idx < 0;
    wrap.innerHTML = '<div class="price-tabbar" role="tablist">' + tabs + '</div>'
      + '<div class="price-toolbar"><span class="small muted">来源：'+esc(tabSource)+esc(tabState)+'</span>'
      + '<span class="tab-move"><button class="btn secondary" data-move="-1" '+((noMove || idx===0)?'disabled':'')+'>↑</button>'
      + '<button class="btn secondary" data-move="1" '+((noMove || idx===order.length-1)?'disabled':'')+'>↓</button></span></div>'
      + '<div class="price-list" role="tabpanel">' + body + '</div>';
    wrap.querySelectorAll('[data-tab]').forEach(function(b){
      b.onclick = function(){
        state.activeCategory = b.getAttribute('data-tab');
        var s = getSettings(); s.activeCategory = state.activeCategory; saveSettings();
        renderPrices();
      };
    });
    wrap.querySelectorAll('[data-move]').forEach(function(b){
      b.onclick = function(){
        var s = getSettings(), d = Number(b.getAttribute('data-move'));
        var i = s.categoryOrder.indexOf(catId);
        var j = i + d;
        if(i < 0 || j < 0 || j >= s.categoryOrder.length) return;
        var t = s.categoryOrder[i]; s.categoryOrder[i] = s.categoryOrder[j]; s.categoryOrder[j] = t;
        saveSettings(); renderPrices();
      };
    });
    wrap.querySelectorAll('[data-open]').forEach(function(el){
      el.onclick = function(){ openDetail(el.getAttribute('data-open')); };
    });
    wrap.querySelectorAll('[data-fav]').forEach(function(b){
      b.onclick = function(ev){
        ev.stopPropagation();
        var sym = b.getAttribute('data-fav');
        var l = getWatchlist();
        l.forEach(function(w){ if(w.symbol === sym) w.favorite = !w.favorite; });
        saveWatchlist(l); renderPrices(); if(state.view === 'detail') renderDetailHeader();
      };
    });
    wrap.querySelectorAll('[data-del]').forEach(function(b){
      b.onclick = function(ev){
        ev.stopPropagation();
        var sym = b.getAttribute('data-del');
        saveWatchlist(getWatchlist().filter(function(w){ return w.symbol !== sym; }));
        renderPrices(); renderHoldings(); renderRankings();
      };
    });
  }
  function rowHtml(r){
    var info = r.info;
    var priceHtml, changeHtml;
    if(info.stale){ priceHtml = '<span class="down">数据过期</span>'; changeHtml = '<span class="down">请刷新</span>'; }
    else if(info.price === null || info.price === undefined){
      priceHtml = info.available === false && info.error === '价格见图表'
        ? '<span class="muted">图表查看</span>' : '<span class="down">不可用</span>';
      changeHtml = '<span class="muted">--</span>';
    } else {
      priceHtml = esc(U.formatNumber(info.price, info.kind === 'fx' ? 4 : 2));
      changeHtml = info.change === null || info.change === undefined
        ? '<span class="muted">--</span>'
        : '<span class="'+(info.change >= 0 ? 'up' : 'down')+'">'+U.formatPct(info.change)+'</span>';
      // v3.5.1：黄金另显人民币价（元/克），美元价（美元/盎司）保留不动；只加黄金
      if(FC.normalizeSymbol(r.watch.symbol, 'portable') === 'gold'){
        var g = goldCnyInfo();
        if(g && g.value !== null){
          priceHtml += '<br><span class="small">¥' + esc(U.formatNumber(g.value, 0)) + '/克</span>'
            + ' <span class="small muted">按 USD/CNY ' + esc(U.formatNumber(g.rate, 4)) + ' 换算，黄金来源 gold-api'
            + (g.fxOffline ? ' · 离线缓存汇率' : '') + '</span>';
        } else if(g){
          priceHtml += '<br><span class="small muted">暂无人民币价</span>';
        }
      }
    }
    var star = r.watch.favorite ? '★' : '☆';
    // v3.5.3：产品名两行——第一行中文名，第二行英文名/代码；目录外产品第二行
    // 追加“目录外”标记（原名保留）。
    var sub = subFor(r.watch.symbol) + (r.entry ? '' : ' · 目录外');
    return '<div class="row price-row" data-open="'+esc(r.watch.symbol)+'" style="cursor:pointer">'
      + '<span class="cell-name"><button class="btn secondary star" data-fav="'+esc(r.watch.symbol)+'">'+star+'</button> '
      + nameLinesHtml(r.name, sub) + '</span>'
      + '<span>'+priceHtml+'</span><span>'+changeHtml+'</span>'
      + '<button class="btn danger" data-del="'+esc(r.watch.symbol)+'">删除</button></div>';
  }

  /* ---------- 搜索 ---------- */
  function renderSearchResults(q){
    var wrap = $('search-results'); if(!wrap) return;
    if(!q || !q.trim()){ wrap.innerHTML = ''; return; }
    var results = FC.searchCatalog(state.catalog, q).slice(0, 8);
    if(!results.length){ wrap.innerHTML = '<p class="muted small">目录中无此产品：“'+esc(q)+'”。可试代码、中文名或拼音。</p>'; return; }
    var mine = {};
    getWatchlist().forEach(function(w){ mine[w.symbol] = true; });
    wrap.innerHTML = results.map(function(e){
      var inList = !!mine[e.symbol];
      return '<div class="row"><span class="cell-name">'+nameLinesHtml(e.nameZh || e.nameEn || e.symbol, FC.productSubName(e) + ' · ' + categoryLabel(e.assetClass))+'</span>'
        + '<span><button class="btn secondary" data-sopen="'+esc(e.symbol)+'">详情</button> '
        + (inList ? '<span class="small muted">已在自选</span>' : '<button class="btn" data-sadd="'+esc(e.symbol)+'">＋自选</button>') + '</span></div>';
    }).join('');
    wrap.querySelectorAll('[data-sopen]').forEach(function(b){ b.onclick = function(){ openDetail(b.getAttribute('data-sopen')); }; });
    wrap.querySelectorAll('[data-sadd]').forEach(function(b){
      b.onclick = function(){
        var sym = b.getAttribute('data-sadd');
        var l = getWatchlist();
        if(!l.some(function(w){ return w.symbol === sym; })){
          l.push({ symbol:sym, category:categoryOf(sym), favorite:false, order:l.length });
          saveWatchlist(l);
        }
        renderSearchResults($('search-input').value); renderPrices();
      };
    });
  }

  /* ---------- 排行榜（Top 10，只显示名称/价格/涨跌幅） ----------
     v3.4：覆盖 7 个分类中有涨跌幅数据的分类。只收有价且有涨跌幅的行，
     无价/无涨跌幅一律不显示、不留空行；涨幅榜只收 change > 0，跌幅榜只收
     change < 0（由 FinanceCore.rankTop 过滤排序）。数据来源：
     加密货币 CoinGecko markets；外汇用汇率表交叉价 + 当日涨跌（pairChanges，
     日更备用源无涨跌则不进榜）；指数与精选股票用 Yahoo Finance 日内价
     （现价与上一收盘价算涨跌幅）；贵金属 gold-api 无涨跌幅数据，不进榜。 */
  function rankingItems(){
    var items = [], excludedStale = 0, excludedNoChange = 0;
    if(state.markets && state.markets.ok){
      state.markets.data.forEach(function(c){
        // 离线缓存的排行数据照常用（已标注离线缓存），不按 5 分钟过期排除；
        // 在线数据仍按抓取时间判过期。
        var stale = state.markets.offline ? false : FC.isStale(state.markets.fetchedAt, CFG.freshness.crypto.maxAgeMs);
        if(stale){ excludedStale++; return; }
        if(typeof c.price_change_percentage_24h !== 'number'){ excludedNoChange++; return; }
        // v3.2：排行榜只显示中文名，不显示英文代码/缩写。CoinGecko 返回的是英文名
        // （如 Bitcoin），优先用目录中文名（比特币）；无中文名时去掉括号英文与末尾代码。
        var ce = catalogEntry(c.id);
        items.push({ symbol:c.id, name:FC.chineseDisplayName(c.name, ce ? ce.nameZh : null), sub: ce ? FC.productSubName(ce) : c.id, price:c.current_price, change:c.price_change_percentage_24h, category:'crypto', currency:'USD', source:'CoinGecko' });
      });
    }
    if(state.fx && state.fx.ok && !isResultStale('fx', state.fx)){
      Object.keys(state.fx.pairChanges || {}).forEach(function(pair){
        var ch = state.fx.pairChanges[pair];
        if(typeof ch !== 'number'){ excludedNoChange++; return; }
        var parts = pair.split('/');
        if(parts.length !== 2){ excludedNoChange++; return; }
        var rate = FC.convertCurrency(1, parts[0], parts[1], state.fx.rates);
        if(rate === null){ excludedNoChange++; return; }
        var ce2 = catalogEntry(pair);
        items.push({ symbol:pair, name: ce2 ? (ce2.nameZh || pair) : pair, sub: pair, price:rate, change:ch, category:'fx', currency:parts[1], source:state.fx.source });
      });
    }
    if(state.rankQuotes && state.rankQuotes.ok){
      Object.keys(state.rankQuotes.data).forEach(function(sym){
        var q = state.rankQuotes.data[sym];
        var ce3 = catalogEntry(sym);
        if(!ce3){ excludedNoChange++; return; }
        items.push({ symbol:sym, name:FC.chineseDisplayName(ce3.nameZh || ce3.nameEn || sym, ce3.nameZh), sub: FC.productSubName(ce3), price:q.price, change:q.change, category:ce3.assetClass, currency:ce3.currency || 'USD', source:'Yahoo Finance' });
      });
    }
    // 贵金属：gold-api 只给现价、无涨跌幅数据，不进榜（不编造）
    if(state.gold && state.gold.ok) excludedNoChange++;
    if(state.silver && state.silver.ok) excludedNoChange++;
    return { items:items, excludedStale:excludedStale, excludedNoChange:excludedNoChange };
  }
  // 排行榜 Yahoo 标的：指数映射 + 精选股票（config.yahooQuotes）
  function buildRankingJobs(){
    var jobs = [], seen = {};
    var idxMap = (CFG.yahooQuotes && CFG.yahooQuotes.indexTickers) || {};
    Object.keys(idxMap).forEach(function(sym){
      if(!seen[sym]){ seen[sym] = 1; jobs.push({ symbol:sym, ticker:idxMap[sym] }); }
    });
    ((CFG.yahooQuotes && CFG.yahooQuotes.rankStocks) || []).forEach(function(sym){
      if(!seen[sym]){ seen[sym] = 1; jobs.push({ symbol:sym, ticker:sym }); }
    });
    return jobs;
  }
  // 排行榜 Yahoo 价 5 分钟缓存一次（不随每 60 秒自动刷新重复请求，防限流）
  async function loadRankQuotes(){
    var cacheMs = (CFG.yahooQuotes && CFG.yahooQuotes.cacheMs) || 5*60*1000;
    if(state.rankQuotes && state.rankQuotesAt && (Date.now() - state.rankQuotesAt.getTime()) < cacheMs) return;
    try{
      var r = await API.getYahooQuotes(buildRankingJobs());
      if(r && r.ok){ state.rankQuotes = r; state.rankQuotesAt = new Date(); renderRankings(); }
    }catch(e){ /* Yahoo 排行源失败：只显示已有分类，不留空行 */ }
  }
  function renderRankings(){
    var wrap=$('rankings'); if(!wrap) return;
    var r = rankingItems();
    // 有可排数据的分类才出现在筛选里；某分类无可排数据就不显示该分类的排行区
    var catsWithData = {};
    r.items.forEach(function(x){ catsWithData[x.category] = true; });
    var sel = $('rank-filter');
    if(sel){
      var cur = state.rankFilter;
      var opts = ['all'].concat(CFG.categories.map(function(c){ return c.id; }).filter(function(id){ return catsWithData[id]; }));
      sel.innerHTML = opts.map(function(id){
        return '<option value="'+esc(id)+'"'+(id === cur ? ' selected' : '')+'>'+esc(id === 'all' ? '全部分类' : categoryLabel(id))+'</option>';
      }).join('');
      if(opts.indexOf(cur) < 0){ state.rankFilter = 'all'; sel.value = 'all'; }
    }
    var list = FC.rankTop(r.items.filter(function(x){ return state.rankFilter === 'all' || x.category === state.rankFilter; }), state.rankTab, 10);
    var rows = list.map(function(x, i){
      return '<div class="row" data-open="'+esc(x.symbol)+'" style="cursor:pointer"><span class="cell-name"><span class="small muted">'+(i+1)+'.</span> '+nameLinesHtml(x.name, x.sub || x.symbol)+'</span><span>'+esc(U.formatNumber(x.price, 2))+' '+esc(x.currency || 'USD')+'</span><span class="'+(x.change>=0?'up':'down')+'">'+U.formatPct(x.change)+'</span></div>';
    }).join('');
    var note = '';
    if(!list.length){
      note = state.rankFilter === 'all'
        ? '<p class="muted">暂无排行数据（行情接口不可用时显示）。</p>'
        : '<p class="muted">该分类暂无可排数据（无涨跌幅数据的标的不进榜）。</p>';
    } else {
      var sources = {};
      list.forEach(function(x){ sources[x.source] = true; });
      note = '<p class="small muted">来源：'+esc(Object.keys(sources).join(' / '))
        + ((state.markets && state.markets.offline) ? ' · 离线缓存' : '')
        + (r.excludedStale ? ' · 已排除过期标的 '+r.excludedStale+' 个' : '')
        + (r.excludedNoChange ? ' · 已排除无涨跌幅数据的标的 '+r.excludedNoChange+' 个' : '') + '</p>';
    }
    wrap.innerHTML = rows + note;
    wrap.querySelectorAll('[data-open]').forEach(function(el){ el.onclick = function(){ openDetail(el.getAttribute('data-open')); }; });
    var g = $('rank-gainers'), l = $('rank-losers');
    if(g){ g.className = 'btn' + (state.rankTab === 'gainers' ? '' : ' secondary'); }
    if(l){ l.className = 'btn' + (state.rankTab === 'losers' ? '' : ' secondary'); }
  }

  /* ---------- 预警 ---------- */
  function alertStatusLabel(a){
    var s = FC.alertStatusFromLegacy(a);
    return s === 'triggered' ? '已触发' : (s === 'paused' ? '已暂停' : '启用中');
  }
  function renderAlertSummary(){
    var wrap = $('alert-summary'); if(!wrap) return;
    var list = getAlerts();
    var trig = list.filter(function(a){ return FC.alertStatusFromLegacy(a) === 'triggered'; }).length;
    var act = list.filter(function(a){ return FC.alertStatusFromLegacy(a) === 'active'; }).length;
    var pau = list.filter(function(a){ return FC.alertStatusFromLegacy(a) === 'paused'; }).length;
    if(!list.length){ wrap.innerHTML = '<p class="muted">暂无预警。</p>'; $('alerts-overview').innerHTML = ''; return; }
    wrap.innerHTML = '<p>已触发 '+trig+' · 启用中 '+act+' · 已暂停 '+pau+'</p>';
    var latest = list.slice().sort(function(a,b){ return (b.id||0) - (a.id||0); }).slice(0, 3);
    $('alerts-overview').innerHTML = latest.map(function(a){
      var info = priceInfo(a.symbol);
      var cur = info.price === null ? '价格不可用' : U.formatNumber(info.price, 2);
      return '<div class="row"><span class="cell-name">'+nameLinesHtml(displayName(a.symbol), subFor(a.symbol))+' '+(a.direction==='above'?'≥':'≤')+' '+esc(U.formatNumber(a.target,2))+'</span><span>'+esc(cur)+'</span><span>'+esc(alertStatusLabel(a))+'</span></div>';
    }).join('');
  }
  function alertRowHtml(a){
    var info = priceInfo(a.symbol);
    var cur = info.price === null ? '价格不可用' : U.formatNumber(info.price, 2);
    var status = FC.alertStatusFromLegacy(a);
    if(state.editingAlertId === String(a.id)){
      return '<div class="row"><span class="cell-name">'+nameLinesHtml(displayName(a.symbol), subFor(a.symbol))+'</span>'
        + '<span><select id="alert-edit-dir"><option value="above"'+(a.direction==='above'?' selected':'')+'>≥ 高于</option><option value="below"'+(a.direction==='below'?' selected':'')+'>≤ 低于</option></select> '
        + '<input id="alert-edit-target" type="number" step="any" value="'+esc(a.target)+'" style="width:110px"></span>'
        + '<span><button class="btn" data-asave="'+esc(a.id)+'">保存</button> <button class="btn secondary" data-acancel>取消</button></span></div>';
    }
    var toggleBtn = status === 'paused'
      ? '<button class="btn secondary" data-atoggle="'+esc(a.id)+'">启用</button>'
      : (status === 'triggered'
        ? '<button class="btn secondary" data-atoggle="'+esc(a.id)+'">重新启用</button>'
        : '<button class="btn secondary" data-atoggle="'+esc(a.id)+'">暂停</button>');
    return '<div class="row"><span class="cell-name">'+nameLinesHtml(displayName(a.symbol), subFor(a.symbol))+' '+(a.direction==='above'?'≥':'≤')+' '+esc(U.formatNumber(a.target,2))+'</span>'
      + '<span>当前 '+esc(cur)+' · '+esc(alertStatusLabel(a))+'</span>'
      + '<span>'+toggleBtn+' <button class="btn secondary" data-aedit="'+esc(a.id)+'">编辑</button> <button class="btn danger" data-adel="'+esc(a.id)+'">删除</button></span></div>';
  }
  function renderAlertsFull(){
    var wrap = $('alerts-full'); if(!wrap) return;
    var list = getAlerts();
    wrap.innerHTML = list.length ? list.map(alertRowHtml).join('') : '<p class="muted">暂无预警。页面打开时才会检查；关闭页面后不监控。</p>';
    bindAlertRowButtons(wrap);
  }
  function bindAlertRowButtons(scope){
    scope.querySelectorAll('[data-adel]').forEach(function(b){
      b.onclick = function(){
        saveAlerts(getAlerts().filter(function(x){ return String(x.id) !== b.getAttribute('data-adel'); }));
        renderAlertSummary(); renderAlertsFull(); if(state.view === 'detail') renderDetailAlerts();
      };
    });
    scope.querySelectorAll('[data-atoggle]').forEach(function(b){
      b.onclick = function(){
        var list = getAlerts();
        list.forEach(function(x){
          if(String(x.id) === b.getAttribute('data-atoggle')){
            var s = FC.alertStatusFromLegacy(x);
            if(s === 'paused'){ x.status = 'active'; x.done = false; }
            else if(s === 'triggered'){ x.status = 'active'; x.done = false; }
            else { x.status = 'paused'; }
          }
        });
        saveAlerts(list); renderAlertSummary(); renderAlertsFull(); if(state.view === 'detail') renderDetailAlerts();
      };
    });
    scope.querySelectorAll('[data-aedit]').forEach(function(b){
      b.onclick = function(){ state.editingAlertId = b.getAttribute('data-aedit'); renderAlertsFull(); if(state.view === 'detail') renderDetailAlerts(); };
    });
    scope.querySelectorAll('[data-acancel]').forEach(function(b){
      b.onclick = function(){ state.editingAlertId = null; renderAlertsFull(); if(state.view === 'detail') renderDetailAlerts(); };
    });
    scope.querySelectorAll('[data-asave]').forEach(function(b){
      b.onclick = function(){
        var dirEl = $('alert-edit-dir') || $('detail-alert-edit-dir');
        var tgtEl = $('alert-edit-target') || $('detail-alert-edit-target');
        var target = tgtEl ? parseFloat(tgtEl.value) : NaN;
        if(Number.isNaN(target)){ alert('请填写目标价'); return; }
        var list = getAlerts();
        list.forEach(function(x){
          if(String(x.id) === b.getAttribute('data-asave')){
            x.target = target; x.direction = dirEl ? dirEl.value : x.direction;
            if(FC.alertStatusFromLegacy(x) === 'triggered'){ x.status = 'active'; x.done = false; }
          }
        });
        state.editingAlertId = null;
        saveAlerts(list); renderAlertSummary(); renderAlertsFull(); if(state.view === 'detail') renderDetailAlerts();
      };
    });
  }
  function checkAlerts(){
    var list = getAlerts(), changed = false;
    list.forEach(function(a){
      if(FC.alertStatusFromLegacy(a) !== 'active') return;
      var info = priceInfo(a.symbol);
      // 离线缓存价不触发预警（旧价可能误触发；恢复联网取到新鲜价后再检查）
      if(info.price === null || info.price === undefined || info.cached) return;
      if(FC.checkAlert(info.price, a.target, a.direction)){
        a.status = 'triggered'; a.done = true; changed = true;
        notify('价格预警：'+displayName(a.symbol)+' 已'+(a.direction==='above'?'≥':'≤')+' '+a.target+'，当前 '+U.formatNumber(info.price,2));
      }
    });
    if(changed){ saveAlerts(list); renderAlertSummary(); renderAlertsFull(); if(state.view === 'detail') renderDetailAlerts(); }
  }
  function notify(msg){
    var banner=$('alert-banner'); if(banner){ banner.textContent='🔔 '+msg; banner.hidden=false; }
    if('Notification' in window && Notification.permission==='granted'){ try{ new Notification('Global Finance Terminal', {body:msg}); }catch(e){} }
  }

  /* ---------- 持仓 ---------- */
  function holdingRowHtml(h){
    var info = priceInfo(h.symbol);
    if(state.editingHoldingId === String(h.id)){
      return '<div class="row"><span class="cell-name">'+nameLinesHtml(displayName(h.symbol), subFor(h.symbol))+'</span>'
        + '<span>数量 <input id="holding-edit-qty" type="number" step="any" value="'+esc(h.qty)+'" style="width:90px"> 成本 <input id="holding-edit-cost" type="number" step="any" value="'+esc(h.cost)+'" style="width:110px"></span>'
        + '<span><button class="btn" data-hsave="'+esc(h.id)+'">保存</button> <button class="btn secondary" data-hcancel>取消</button></span></div>';
    }
    if(info.price === null || info.price === undefined){
      return '<div class="row"><span class="cell-name">'+nameLinesHtml(displayName(h.symbol), subFor(h.symbol))+' × '+esc(h.qty)+'</span><span class="down">'+esc(info.stale ? '数据过期，请刷新' : (info.error === '价格见图表' ? '无直连价，估值见图表' : '价格不可用，无法估值'))+'</span><span><button class="btn secondary" data-hedit="'+esc(h.id)+'">编辑</button> <button class="btn danger" data-hdel="'+esc(h.id)+'">删除</button></span></div>';
    }
    var r = FC.calcHolding(h.qty, h.cost, info.price);
    return '<div class="row"><span class="cell-name">'+nameLinesHtml(displayName(h.symbol), subFor(h.symbol))+' × '+esc(h.qty)+'</span><span>现值 '+U.formatNumber(r.value,2)+' USD</span><span class="'+(r.pnl>=0?'up':'down')+'">盈亏 '+U.formatNumber(r.pnl,2)+'（'+U.formatPct(r.returnPct)+'）</span><span><button class="btn secondary" data-hedit="'+esc(h.id)+'">编辑</button> <button class="btn danger" data-hdel="'+esc(h.id)+'">删除</button></span></div>';
  }
  function renderHoldings(){
    var wrap=$('holdings'); if(!wrap) return;
    var list = getHoldings();
    var sum = $('holdings-summary');
    if(!list.length){
      wrap.innerHTML='<p class="muted">暂无持仓。添加数量与成本后自动计算价值 / 盈亏 / 收益率。</p>';
      if(sum) sum.textContent = '';
      return;
    }
    var totalValue = 0, totalPnl = 0, valued = 0;
    list.forEach(function(h){
      var info = priceInfo(h.symbol);
      if(info.price !== null && info.price !== undefined){
        var r = FC.calcHolding(h.qty, h.cost, info.price);
        totalValue += r.value; totalPnl += r.pnl; valued++;
      }
    });
    if(sum) sum.textContent = valued ? ('可估值 '+valued+' 项 · 总现值 '+U.formatNumber(totalValue,2)+' USD · 总盈亏 '+U.formatNumber(totalPnl,2)+' USD（其余无直连价未计入）') : '全部持仓暂无直连价，无法估值。';
    wrap.innerHTML = list.map(holdingRowHtml).join('');
    bindHoldingRowButtons(wrap);
  }
  function bindHoldingRowButtons(scope){
    scope.querySelectorAll('[data-hdel]').forEach(function(b){
      b.onclick = function(){
        saveHoldings(getHoldings().filter(function(x){ return String(x.id) !== b.getAttribute('data-hdel'); }));
        renderHoldings(); if(state.view === 'detail') renderDetailHoldings();
      };
    });
    scope.querySelectorAll('[data-hedit]').forEach(function(b){
      b.onclick = function(){ state.editingHoldingId = b.getAttribute('data-hedit'); renderHoldings(); if(state.view === 'detail') renderDetailHoldings(); };
    });
    scope.querySelectorAll('[data-hcancel]').forEach(function(b){
      b.onclick = function(){ state.editingHoldingId = null; renderHoldings(); if(state.view === 'detail') renderDetailHoldings(); };
    });
    scope.querySelectorAll('[data-hsave]').forEach(function(b){
      b.onclick = function(){
        var q = parseFloat(($('holding-edit-qty') || {}).value);
        var c = parseFloat(($('holding-edit-cost') || {}).value);
        if(Number.isNaN(q) || Number.isNaN(c)){ alert('请填写数量与成本'); return; }
        var list = getHoldings();
        list.forEach(function(x){ if(String(x.id) === b.getAttribute('data-hsave')){ x.qty = q; x.cost = c; } });
        state.editingHoldingId = null;
        saveHoldings(list); renderHoldings(); if(state.view === 'detail') renderDetailHoldings();
      };
    });
  }

  /* ---------- 详情页 ---------- */
  function openDetail(symbol){
    state.detailSymbol = FC.normalizeSymbol(symbol, 'portable');
    state.detailRange = '1D';
    state.view = 'detail';
    $('view-home').hidden = true;
    $('view-detail').hidden = false;
    renderDetail();
    window.scrollTo(0, 0);
  }
  function closeDetail(){
    state.view = 'home';
    state.detailSymbol = null;
    $('view-detail').hidden = true;
    $('view-home').hidden = false;
  }
  function renderDetail(){
    renderDetailHeader();
    renderDetailRanges();
    renderDetailChart();
    renderDetailHoldings();
    renderDetailAlerts();
  }
  function renderDetailHeader(){
    var sym = state.detailSymbol;
    var e = catalogEntry(sym);
    var info = priceInfo(sym);
    // v3.5.3：详情页标题也两行——中文名 + 英文名/代码
    $('detail-name').innerHTML = esc(displayName(sym)) + '<br><span class="detail-subname">' + esc(subFor(sym)) + '</span>';
    $('detail-sub').textContent = (e ? categoryLabel(e.assetClass) + ' · ' + (e.exchangeZh || e.exchange || '') + ' · ' + (e.currency || '') : sym);
    if(info.stale){ $('detail-price').textContent = '数据过期，请刷新'; }
    else if(info.price === null || info.price === undefined){ $('detail-price').textContent = info.error === '价格见图表' ? '价格见下方图表' : '价格不可用'; }
    else { $('detail-price').textContent = U.formatNumber(info.price, info.kind === 'fx' ? 4 : 2) + (info.kind === 'fx' ? '' : ' USD'); }
    $('detail-change').innerHTML = info.change === null || info.change === undefined
      ? '<span class="muted">24h 涨跌幅 --</span>'
      : '<span class="'+(info.change>=0?'up':'down')+'">24h '+U.formatPct(info.change)+'</span>';
    // v3.5.1：详情页黄金同步显示人民币价（与列表同一换算逻辑）；非黄金清空
    var gcEl = $('detail-gold-cny');
    if(gcEl){
      if(FC.normalizeSymbol(sym, 'portable') === 'gold' && info.price !== null && info.price !== undefined && !info.stale){
        var g2 = goldCnyInfo();
        gcEl.innerHTML = (g2 && g2.value !== null)
          ? '人民币价：<strong>¥' + esc(U.formatNumber(g2.value, 0)) + '/克</strong> <span class="small muted">按 USD/CNY ' + esc(U.formatNumber(g2.rate, 4)) + ' 换算，黄金来源 gold-api' + (g2.fxOffline ? ' · 离线缓存汇率' : '') + '</span>'
          : '<span class="muted">暂无人民币价</span>';
      } else {
        gcEl.innerHTML = '';
      }
    }
    $('detail-meta').textContent = '来源：' + info.source + ' · 状态：' + freshnessText(info)
      + (info.sourceUpdatedAt ? ' · 更新：' + U.formatLocalTime(info.sourceUpdatedAt) : '')
      + (info.error && info.error !== '价格见图表' ? ' · ' + info.error : '');
    var inList = getWatchlist().some(function(w){ return w.symbol === sym; });
    $('detail-watch').textContent = inList ? '已在自选' : '＋ 加入自选';
    var fav = getWatchlist().filter(function(w){ return w.symbol === sym; })[0];
    $('detail-fav').textContent = (fav && fav.favorite) ? '★ 已收藏' : '☆ 收藏';
    var rc = $('detail-range-change');
    if(rc) rc.textContent = info.change === null || info.change === undefined
      ? '区间涨跌幅：24h --；更长区间见图表。'
      : '区间涨跌幅：24h ' + U.formatPct(info.change) + '；更长区间见图表。';
  }
  function renderDetailRanges(){
    var wrap = $('detail-ranges'); if(!wrap) return;
    wrap.innerHTML = CFG.chartRanges.map(function(r){
      return '<button class="btn' + (state.detailRange === r.id ? '' : ' secondary') + '" data-range="'+r.id+'">'+r.label+'</button>';
    }).join('');
    wrap.querySelectorAll('[data-range]').forEach(function(b){
      b.onclick = function(){ state.detailRange = b.getAttribute('data-range'); renderDetailRanges(); renderDetailChart(); };
    });
    var ind = $('detail-indicator');
    if(ind) ind.value = state.detailIndicator;
  }
  function indicatorStudies(){
    switch(state.detailIndicator){
      case 'ma': return ['STD;MA%1Cross'];
      case 'rsi': return ['STD;RSI'];
      case 'macd': return ['STD;MACD'];
      case 'all': return ['STD;MA%1Cross', 'STD;RSI', 'STD;MACD'];
      default: return [];
    }
  }
  function renderDetailChart(){
    var e = catalogEntry(state.detailSymbol);
    var tv = e ? e.tradingViewSymbol : state.detailSymbol;
    var range = CFG.chartRanges.filter(function(r){ return r.id === state.detailRange; })[0] || CFG.chartRanges[0];
    CH.renderChart($('detail-chart'), tv, { interval: range.interval, studies: indicatorStudies() });
  }
  function renderDetailHoldings(){
    var wrap = $('detail-holdings'); if(!wrap) return;
    var list = getHoldings().filter(function(h){ return h.symbol === state.detailSymbol; });
    var section = $('detail-holding-section');
    if(!list.length){
      wrap.innerHTML = '<p class="muted small">该产品暂无持仓。</p>';
      if(section) section.querySelector('h2').textContent = '持仓（暂无）';
      return;
    }
    if(section) section.querySelector('h2').textContent = '持仓';
    wrap.innerHTML = list.map(holdingRowHtml).join('');
    bindHoldingRowButtons(wrap);
  }
  function renderDetailAlerts(){
    var wrap = $('detail-alerts'); if(!wrap) return;
    var list = getAlerts().filter(function(a){ return a.symbol === state.detailSymbol; });
    wrap.innerHTML = list.length ? list.map(alertRowHtml).join('') : '<p class="muted small">该产品暂无预警。</p>';
    bindAlertRowButtons(wrap);
  }

  /* ---------- 市场时钟（底部小字条） ---------- */
  function renderClock(){
    var wrap=$('market-clock'); if(!wrap) return;
    var now=new Date();
    wrap.textContent = CFG.markets.map(function(m){
      var local = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:m.tz}).format(now);
      var parts=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:m.tz}).formatToParts(now);
      var hh=Number(parts.find(function(p){return p.type==='hour';}).value), mm=Number(parts.find(function(p){return p.type==='minute';}).value);
      var mins=hh*60+mm;
      function toMin(s){ var a=s.split(':'); return Number(a[0])*60+Number(a[1]); }
      var day = new Date(new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:m.tz}).format(now)).getDay();
      var open = m.days.indexOf(day) >= 0 && mins >= toMin(m.open) && mins < toMin(m.close);
      return m.name+' '+local+' '+(open?'开市':'闭市');
    }).join(' · ') + '（粗算：常规交易时段与周一至周五，未计午休/节假日/夏令时）';
  }

  /* ---------- 数据备份：JSON / CSV 导出与恢复（合并去重，规范 v2 §3） ---------- */
  function dateStamp(){ var d=new Date(); return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0'); }
  function downloadBlob(filename, content, mime){
    var blob=new Blob([content], {type:mime||'application/octet-stream'});
    var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=filename;
    document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function getSettingsForBackup(){ return getSettings(); }
  function collectBackup(){ return FC.buildBackup({ watchlist:getWatchlist(), holdings:getHoldings(), alerts:getAlerts(), settings:getSettingsForBackup() }); }
  function setBackupStatus(msg, isErr){
    var el=$('backup-status'); if(!el) return;
    el.textContent=msg; el.style.color=isErr?'#ff6b6b':'';
  }
  function unmappedNote(symbols){
    var un = (symbols || []).filter(function(s){ return !isMapped(s) && !catalogEntry(s); });
    return un.length ? '（未映射符号 '+un.slice(0,5).join('、')+' 已原样保留）' : '';
  }
  function applyMergedBackup(data, label){
    var cur = { watchlist:getWatchlist(), holdings:getHoldings(), alerts:getAlerts() };
    var r = FC.mergeBackup(cur, data);
    saveWatchlist(r.merged.watchlist); saveHoldings(r.merged.holdings); saveAlerts(r.merged.alerts);
    if(data.settings){
      var s = getSettings();
      Object.keys(data.settings).forEach(function(k){ s[k] = data.settings[k]; });
      saveSettings();
    }
    renderAll();
    var totalImp = r.imported.watchlist + r.imported.holdings + r.imported.alerts;
    var totalSkip = r.skipped.watchlist + r.skipped.holdings + r.skipped.alerts;
    setBackupStatus(label+'：已导入 '+totalImp+' 项（自选 '+r.imported.watchlist+'、持仓 '+r.imported.holdings+'、预警 '+r.imported.alerts+'），跳过重复 '+totalSkip+' 项。'
      + unmappedNote((data.watchlist||[]).map(function(w){ return typeof w === 'string' ? w : w.symbol; })));
    return r;
  }
  function readFileAsText(file){
    return new Promise(function(resolve, reject){
      var r=new FileReader(); r.onload=function(){ resolve(r.result); }; r.onerror=function(){ reject(new Error('读取文件失败')); }; r.readAsText(file);
    });
  }

  /* ---------- 刷新 ---------- */
  async function refreshAll(){
    $('refresh-status').textContent='刷新中…';
    var fxP=API.getFxRates('USD'), cP=API.getCryptoPrices(), gP=API.getMetalPrice('gold'), sP=API.getMetalPrice('silver'), mP=API.getCryptoMarkets();
    var fx=await fxP, c=await cP, g=await gP, s=await sP, m=await mP;
    // 汇率：在线失败时用离线缓存（v3.5），并明确标注；无缓存则保留错误对象
    var cacheUsed = null;
    if(fx && fx.ok){ state.fx = fx; state.offlineFx = false; }
    else {
      cacheUsed = applyFxCache();
      if(!cacheUsed.fx){ state.fx = fx; state.offlineFx = false; }
    }
    // 加密价：同理用缓存
    if(c && c.ok){ state.crypto = c; state.offlineCrypto = false; }
    else {
      // 只恢复加密价，不盖掉刚取到的新鲜汇率（旧代码全量恢复会盖回缓存汇率）
      if(!cacheUsed) cacheUsed = applyFxCache({ fx:false });
      if(!cacheUsed.crypto){ state.crypto = c; state.offlineCrypto = false; }
    }
    // 贵金属与排行（v3.5.3）：在线失败时用缓存价/缓存排行，只恢复这两部分，
    // 不动汇率/加密价；无缓存时保留错误对象（显示“不可用”，不编造）
    if(g && g.ok){ state.gold = g; } else { var cuG = cacheUsed || applyFxCache({ fx:false, crypto:false }); if(!cuG.metals) state.gold = g; }
    if(s && s.ok){ state.silver = s; } else { var cuS = cacheUsed || applyFxCache({ fx:false, crypto:false }); if(!cuS.metals) state.silver = s; }
    if(m && m.ok){ state.markets = m; } else { var cuM = cacheUsed || applyFxCache({ fx:false, crypto:false }); if(!cuM.markets) state.markets = m; }
    state.lastRefresh=new Date();
    saveFxCache(); // 成功取到的写入缓存（失败侧不覆盖旧缓存）
    rebuildConverterList(); renderConverterOptions('from'); renderConverterOptions('to');
    renderConverter(); renderPrices(); renderHoldings(); renderAlertSummary(); renderAlertsFull(); renderRankings(); renderClock(); checkAlerts();
    loadRankQuotes(); // 排行榜 Yahoo 价（5 分钟缓存）：到货后重绘排行榜，不阻塞本次刷新
    if(state.view === 'detail'){ renderDetailHeader(); renderDetailHoldings(); renderDetailAlerts(); }
    updateRefreshStatus();
  }
  // 刷新状态行（v3.5.3）：在线正常显示最后刷新时间；离线（没网或走了缓存）
  // 追加“离线，显示上次缓存数据（缓存于 …）”，不空白、不报错。
  function offlineCacheNote(){
    var offline = (typeof navigator !== 'undefined' && navigator.onLine === false)
      || state.offlineFx || state.offlineCrypto
      || (state.gold && state.gold.offline) || (state.silver && state.silver.offline)
      || (state.markets && state.markets.offline);
    if(!offline) return '';
    var times = [];
    [state.fx, state.crypto, state.gold, state.silver, state.markets].forEach(function(s){
      if(s && s.cacheSavedAt) times.push(new Date(s.cacheSavedAt).getTime());
    });
    var oldest = times.length ? new Date(Math.min.apply(null, times)) : null;
    return '离线，显示上次缓存数据' + (oldest ? '（缓存于 ' + U.formatLocalTime(oldest) + '）' : '');
  }
  function updateRefreshStatus(){
    var el = $('refresh-status'); if(!el) return;
    var base = state.lastRefresh
      ? '最后刷新：'+U.formatLocalTime(state.lastRefresh)+(state.auto?' · 每 60 秒自动刷新':' · 自动刷新已暂停')
      : '尚未刷新';
    var note = offlineCacheNote();
    el.textContent = note ? base + ' · ' + note : base;
  }
  function renderAll(){
    renderConverter(); renderPrices(); renderHoldings(); renderAlertSummary(); renderAlertsFull(); renderRankings(); renderClock();
    if(state.view === 'detail'){ renderDetailHeader(); renderDetailHoldings(); renderDetailAlerts(); }
  }

  function startAuto(){ stopAuto(); if(state.auto) state.timer=setInterval(refreshAll, CFG.refreshIntervalMs); }
  function stopAuto(){ if(state.timer){ clearInterval(state.timer); state.timer=null; } }

  function populateHoldingSymbols(){
    var sel = $('holding-symbol'); if(!sel) return;
    var groups = {};
    state.catalog.forEach(function(e){
      (groups[e.assetClass] = groups[e.assetClass] || []).push(e);
    });
    sel.innerHTML = CFG.categories.map(function(c){
      var items = groups[c.id] || [];
      if(!items.length) return '';
      return '<optgroup label="'+esc(c.label)+'">' + items.map(function(e){
        return '<option value="'+esc(e.symbol)+'">'+esc((e.nameZh || e.nameEn || e.symbol) + ' (' + e.code + ')')+'</option>';
      }).join('') + '</optgroup>';
    }).join('');
  }

  async function init(){
    state.settings = loadSettings();
    // v3.5.3：注册 service worker（离线打开；file:// 与 jsdom 下无
    // serviceWorker，跳过；注册失败不影响使用）。sw.js 与 index.html 同目录，
    // 作用域为整个便携版；缓存名带版本号，更新后旧缓存失效。
    if('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')){
      try{ navigator.serviceWorker.register('sw.js').catch(function(){}); }catch(e){ /* 注册失败不影响使用 */ }
    }
    // 恢复上次打开的分类标签（持久化在设置里；非法值由 normalizeSettings 兜底为指数）
    state.activeCategory = getSettings().activeCategory || 'index';
    state.auto = !!state.settings.autoRefresh;
    var okCatalog = await loadCatalog();
    if(!okCatalog){
      var w = $('price-categories');
      if(w) w.innerHTML = '<p class="down small">产品目录加载失败（已用内置最小目录）。请检查网络后刷新。</p>';
    }
    // v3.5.1-fix2：进入先把缓存读进 state 并立即显示换算结果（标“离线缓存”），
    // 再由 refreshAll() 后台静默刷新；无缓存时仍显示“加载汇率中…”，不等取价。
    var cacheOnEntry = applyFxCache();
    rebuildConverterList();
    var cur=$('fx-from'), to=$('fx-to');
    cur.value=CFG.defaultFrom; to.value=CFG.defaultTo;
    renderConverterOptions('from'); renderConverterOptions('to');
    if(cacheOnEntry.fx || cacheOnEntry.crypto) renderConverter();
    updateRefreshStatus(); // 离线进入时立即标注“离线，显示上次缓存数据”，不等刷新
    // 断网/恢复联网：断网只改状态不报错，恢复联网立即重新刷新
    window.addEventListener('offline', function(){ updateRefreshStatus(); renderAll(); });
    window.addEventListener('online', function(){ refreshAll(); });
    ['fx-amount','fx-from','fx-to'].forEach(function(id){ $(id).addEventListener('input', renderConverter); $(id).addEventListener('change', renderConverter); });
    ['fx-from-search','fx-to-search'].forEach(function(id){
      var el = $(id); if(!el) return;
      el.addEventListener('input', function(){
        renderConverterOptions(id === 'fx-from-search' ? 'from' : 'to');
      });
    });
    // 离线缓存：退出/隐藏时再存一次当前汇率（v3.5）
    window.addEventListener('pagehide', saveFxCache);
    window.addEventListener('beforeunload', saveFxCache);
    document.querySelectorAll('.quick-fx').forEach(function(b){
      b.onclick = function(){ $('fx-to').value = b.getAttribute('data-to'); renderConverter(); };
    });
    $('refresh-btn').onclick=refreshAll;
    $('auto-toggle').onclick=function(){ state.auto=!state.auto; this.textContent=state.auto?'暂停自动刷新':'恢复自动刷新'; var s=getSettings(); s.autoRefresh=state.auto; saveSettings(); if(state.auto) startAuto(); else stopAuto(); refreshAll(); };
    $('auto-toggle').textContent = state.auto ? '暂停自动刷新' : '恢复自动刷新';
    $('notify-btn').onclick=function(){ if('Notification' in window) Notification.requestPermission(); else alert('当前浏览器不支持通知'); };
    // 搜索 / 收藏 / 排序 / 添加
    $('search-input').addEventListener('input', function(){ renderSearchResults(this.value); });
    $('fav-only-btn').onclick=function(){
      var s=getSettings(); s.favoritesOnly=!s.favoritesOnly; saveSettings();
      this.textContent = s.favoritesOnly ? '★ 只看收藏（开）' : '★ 只看收藏';
      this.setAttribute('aria-pressed', String(s.favoritesOnly));
      renderPrices();
    };
    if(getSettings().favoritesOnly){ $('fav-only-btn').textContent='★ 只看收藏（开）'; $('fav-only-btn').setAttribute('aria-pressed','true'); }
    $('add-product-btn').onclick=function(){
      $('search-input').focus();
      renderSearchResults($('search-input').value || ' ');
      var w=$('search-results');
      if(w && !$('search-input').value) w.innerHTML='<p class="muted small">输入代码、名称或拼音搜索目录，如 600519、贵州茅台、gzmt、0700、AAPL、BTC。</p>';
    };
    var sortSel=$('sort-select');
    sortSel.value=getSettings().productSort;
    sortSel.onchange=function(){ var s=getSettings(); s.productSort=this.value; saveSettings(); renderPrices(); };
    // 排行
    $('rank-gainers').onclick=function(){ state.rankTab='gainers'; renderRankings(); };
    $('rank-losers').onclick=function(){ state.rankTab='losers'; renderRankings(); };
    $('rank-filter').onchange=function(){ state.rankFilter=this.value; renderRankings(); };
    // 预警管理
    $('alerts-manage-btn').onclick=function(){
      var f=$('alerts-full');
      f.hidden = !f.hidden;
      this.textContent = f.hidden ? '管理全部预警' : '收起全部预警';
      if(!f.hidden) renderAlertsFull();
    };
    // 持仓添加（首页）
    populateHoldingSymbols();
    $('holding-add').onclick=function(){
      var sym2=$('holding-symbol').value, qty=parseFloat($('holding-qty').value), cost=parseFloat($('holding-cost').value);
      if(!sym2||Number.isNaN(qty)||Number.isNaN(cost)){ alert('请填写标的、数量与成本'); return; }
      var l=getHoldings(); l.push({id:Date.now(), symbol:sym2, qty:qty, cost:cost});
      saveHoldings(l); renderHoldings(); if(state.view === 'detail') renderDetailHoldings();
    };
    // 详情页
    $('detail-back').onclick=closeDetail;
    $('detail-indicator').onchange=function(){ state.detailIndicator=this.value; renderDetailChart(); };
    $('detail-fav').onclick=function(){
      var l=getWatchlist();
      var w=l.filter(function(x){ return x.symbol===state.detailSymbol; })[0];
      if(w){ w.favorite=!w.favorite; } else { l.push({symbol:state.detailSymbol, category:categoryOf(state.detailSymbol), favorite:true, order:l.length}); }
      saveWatchlist(l); renderDetailHeader(); renderPrices();
    };
    $('detail-watch').onclick=function(){
      var l=getWatchlist();
      if(!l.some(function(x){ return x.symbol===state.detailSymbol; })){
        l.push({symbol:state.detailSymbol, category:categoryOf(state.detailSymbol), favorite:false, order:l.length});
        saveWatchlist(l);
      }
      renderDetailHeader(); renderPrices();
    };
    $('detail-holding-add').onclick=function(){
      var qty=parseFloat($('detail-holding-qty').value), cost=parseFloat($('detail-holding-cost').value);
      if(Number.isNaN(qty)||Number.isNaN(cost)){ alert('请填写数量与成本'); return; }
      var l=getHoldings(); l.push({id:Date.now(), symbol:state.detailSymbol, qty:qty, cost:cost});
      saveHoldings(l); renderDetailHoldings(); renderHoldings();
    };
    $('detail-alert-add').onclick=function(){
      var target=parseFloat($('detail-alert-target').value), dir=$('detail-alert-dir').value;
      if(Number.isNaN(target)){ alert('请填写目标价'); return; }
      var l=getAlerts(); l.push({id:Date.now(), symbol:state.detailSymbol, target:target, direction:dir, status:'active', done:false});
      saveAlerts(l); renderDetailAlerts(); renderAlertSummary(); renderAlertsFull();
    };
    // 数据备份：导出 JSON / CSV，导入 JSON / CSV（合并去重，校验失败不覆盖原数据）
    $('export-json').onclick=function(){
      downloadBlob('gft-backup-'+dateStamp()+'.json', JSON.stringify(collectBackup(), null, 2), 'application/json');
      setBackupStatus('已导出 JSON 备份 gft-backup-'+dateStamp()+'.json（version 2）');
    };
    $('export-holdings-csv').onclick=function(){
      downloadBlob('gft-holdings-'+dateStamp()+'.csv', FC.holdingsToCSV(getHoldings()), 'text/csv');
      setBackupStatus('已导出持仓 CSV');
    };
    $('export-watchlist-csv').onclick=function(){
      downloadBlob('gft-watchlist-'+dateStamp()+'.csv', FC.watchlistToCSV(getWatchlist()), 'text/csv');
      setBackupStatus('已导出自选 CSV');
    };
    $('import-json').onchange=function(){
      var f=this.files && this.files[0]; if(!f) return;
      readFileAsText(f).then(function(text){
        var r=FC.parseBackup(text);
        if(!r.ok){ setBackupStatus('导入失败（原数据未动）：'+r.errors.join('；'), true); return; }
        applyMergedBackup(r.data, 'JSON 备份已恢复');
      }).catch(function(e){ setBackupStatus('导入失败（原数据未动）：'+e.message, true); });
      this.value='';
    };
    $('import-holdings-csv').onchange=function(){
      var f=this.files && this.files[0]; if(!f) return;
      readFileAsText(f).then(function(text){
        var r=FC.holdingsFromCSV(text);
        if(!r.ok){ setBackupStatus('持仓 CSV 导入失败（原数据未动）：'+r.errors.join('；'), true); return; }
        var cur={ watchlist:getWatchlist(), holdings:getHoldings(), alerts:getAlerts() };
        var m=FC.mergeBackup(cur, { watchlist:[], holdings:r.holdings, alerts:[] });
        saveHoldings(m.merged.holdings); renderHoldings(); if(state.view==='detail') renderDetailHoldings();
        setBackupStatus('持仓 CSV 已导入 '+m.imported.holdings+' 项，跳过重复 '+m.skipped.holdings+' 项（合并去重，原数据保留）。');
      }).catch(function(e){ setBackupStatus('导入失败（原数据未动）：'+e.message, true); });
      this.value='';
    };
    $('import-watchlist-csv').onchange=function(){
      var f=this.files && this.files[0]; if(!f) return;
      readFileAsText(f).then(function(text){
        var r=FC.watchlistFromCSV(text);
        if(!r.ok){ setBackupStatus('自选 CSV 导入失败（原数据未动）：'+r.errors.join('；'), true); return; }
        var cur={ watchlist:getWatchlist(), holdings:getHoldings(), alerts:getAlerts() };
        var m=FC.mergeBackup(cur, { watchlist:r.watchlist, holdings:[], alerts:[] });
        saveWatchlist(m.merged.watchlist); renderPrices();
        setBackupStatus('自选 CSV 已导入 '+m.imported.watchlist+' 项，跳过重复 '+m.skipped.watchlist+' 项（合并去重，原数据保留）。');
      }).catch(function(e){ setBackupStatus('导入失败（原数据未动）：'+e.message, true); });
      this.value='';
    };
    renderClock(); setInterval(renderClock, 1000);
    startAuto(); refreshAll();
  }
  document.addEventListener('DOMContentLoaded', init);
})();
