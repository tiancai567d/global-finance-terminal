/* api.js — 数据接口层：每个来源一个函数，带超时与失败处理。
   失败时返回 { ok:false, error }，绝不返回编造的价格。 */
(function(){
  'use strict';
  var CFG = window.GFT_CONFIG;
  var U = window.SharedUtils;
  var FC = window.FinanceCore;
  var TIMEOUT = CFG.fetchTimeoutMs || 8000;

  // 汇率（v3.1）：Yahoo Finance 日内价为主源（每次刷新重新请求，成功时
  // 状态为“刷新后更新”）；Yahoo 失败回落 Frankfurter（日更），再失败回落
  // er-api（日更）。回落时 kind 仍为 'fx'、状态标“日更（备用）”，绝不把
  // 日更价伪装成刷新后更新。返回 { ok, kind, source, fallback, fetchedAt,
  // sourceUpdatedAt, updatedAt, base, rates, pairChanges, filledFrom, filledCurrencies }
  // kind: 'intraday'（Yahoo 成功）| 'fx'（日更备用）；fetchedAt = 本次请求时间；
  // sourceUpdatedAt = 接口给出的更新时间（Yahoo 为 regularMarketTime 最大值）。
  function rebaseRates(rates, base){
    if(base === 'USD' || !rates) return rates;
    if(!rates[base]) throw new Error('无 '+base+' 汇率');
    var b = rates[base], out = {};
    Object.keys(rates).forEach(function(k){ out[k]=rates[k]/b; });
    return out;
  }

  // Yahoo 日内价：并行取全部货币对，单个失败不影响其他对；核心对缺一不可
  // （由 FinanceCore.yahooRatesFromResults 判定），缺则整体返回 null 走备用。
  async function getYahooFxRates(){
    var yahoo = (CFG.fx && CFG.fx.yahoo) || {};
    var pairs = yahoo.pairs || {};
    var baseUrl = yahoo.baseUrl || 'https://query1.finance.yahoo.com/v8/finance/chart';
    var keys = Object.keys(pairs);
    if(!keys.length) return null;
    var results = {};
    await Promise.all(keys.map(function(pair){
      var url = baseUrl + '/' + encodeURIComponent(pairs[pair]) + '?range=1d&interval=1m';
      return U.fetchJSON(url, TIMEOUT).then(function(j){
        results[pair] = FC.parseYahooChart(j);
      }).catch(function(){ results[pair] = null; });
    }));
    return FC.yahooRatesFromResults(results);
  }

  // Yahoo 日内价（v3.4 排行榜用）：指数与精选股票。输入 [{symbol, ticker}]，
  // symbol 为目录 symbol，ticker 为 Yahoo 代码（如 AAPL、600519.SS、^GSPC）。
  // 并发上限 CFG.yahooQuotes.concurrency，单个失败不影响其他；取不到的标的
  // 直接省略，不进榜、不编造。返回 { ok, source, fetchedAt, fetched, total, data }，
  // data[symbol] = { price, change, time }（change 由现价与上一收盘价算出）。
  async function getYahooQuotes(jobs){
    var list = Array.isArray(jobs) ? jobs : [];
    var baseUrl = (CFG.yahooQuotes && CFG.yahooQuotes.baseUrl) || 'https://query1.finance.yahoo.com/v8/finance/chart';
    var conc = (CFG.yahooQuotes && CFG.yahooQuotes.concurrency) || 6;
    var data = {};
    async function fetchOne(job){
      var j = await U.fetchJSON(baseUrl + '/' + encodeURIComponent(job.ticker) + '?range=1d&interval=1m', TIMEOUT);
      var p = FC.parseYahooChart(j);
      if(!p) return false;
      var ch = FC.quoteChangePct(p.price, p.prevClose);
      if(ch === null) return false;
      data[job.symbol] = { price:p.price, change:ch, time:p.time };
      return true;
    }
    async function runBatch(items){
      var failed = [];
      var idx = 0;
      async function worker(){
        while(idx < items.length){
          var job = items[idx++];
          if(!job || !job.ticker) continue;
          try{
            var done = await fetchOne(job);
            if(!done) failed.push(job);
          }catch(e){ failed.push(job); }
        }
      }
      var workers = [];
      for(var w = 0; w < Math.min(conc, items.length); w++) workers.push(worker());
      await Promise.all(workers);
      return failed;
    }
    var failed = await runBatch(list);
    // Yahoo 批量请求偶发 429：失败的标的隔 3 秒重试，最多两轮；仍失败则省略
    // （不进榜、不编造）。重试间隔拉长是因实测 1.2 秒仍在限流窗口内。
    for(var round = 0; round < 2 && failed.length; round++){
      await new Promise(function (res) {
        if (typeof setTimeout === 'function') setTimeout(res, 3000);
        else res();
      });
      failed = await runBatch(failed);
    }
    return { ok:true, source:'Yahoo Finance', fetchedAt:new Date(), fetched:Object.keys(data).length, total:list.length, data:data };
  }

  // Frankfurter 全表（取 USD 基准，失败抛错由调用方接住）
  // asOf 取 rates 日期当天约 16:00 CET（ECB 参考价发布时间），而不是 00:00：
  // 00:00 会把刚取回的日更价多算约 16 小时年龄，导致每天下午/周末即判过期。
  async function fetchFrankfurterRates(){
    var j = await U.fetchJSON(CFG.fx.primary + '?base=USD', TIMEOUT);
    if(!j || !j.rates) throw new Error('Frankfurter 返回为空');
    return { rates:j.rates, sourceUpdatedAt:j.date ? new Date(j.date+'T16:00:00+01:00') : new Date() };
  }

  // er-api 全表（约 166 种货币，USD 基准，失败抛错由调用方接住）
  async function fetchErApiRates(){
    var f = await U.fetchJSON(CFG.fx.fallback, TIMEOUT);
    if(!f || f.result!=='success' || !f.rates) throw new Error('er-api 返回为空');
    return { rates:f.rates, sourceUpdatedAt:f.time_last_update_utc ? new Date(f.time_last_update_utc) : new Date() };
  }

  // v3.5：补全缺失货币（全球货币兑换用）。先 Frankfurter（约 30 种），
  // 再 er-api（全表约 166 种），把 rates 里还没有的货币逐个补上；
  // 两个源都失败时返回已补的部分（不抛错，不影响主源成功）。
  // 返回 { added:[代码], sources:[来源名] }，均为 USD 基准。
  async function fillMissingRates(rates, skipFrankfurter){
    var added = [], sources = [];
    var known = Object.keys(FC.CURRENCY_NAMES || {});
    function missing(){
      return known.filter(function(c){ return c !== 'USD' && rates[c] === undefined; });
    }
    if(!skipFrankfurter){
      try{
        var fr = await fetchFrankfurterRates();
        var got = false;
        missing().forEach(function(c){
          if(fr.rates[c] !== undefined){ rates[c] = fr.rates[c]; added.push(c); got = true; }
        });
        if(got) sources.push('Frankfurter / ECB');
      }catch(eFr){ /* 补全失败：跳过该源 */ }
    }
    if(missing().length){
      try{
        var er = await fetchErApiRates();
        var got2 = false;
        missing().forEach(function(c){
          if(er.rates[c] !== undefined){ rates[c] = er.rates[c]; added.push(c); got2 = true; }
        });
        if(got2) sources.push('open.er-api.com');
      }catch(eEr){ /* 补全失败：其余货币暂无汇率 */ }
    }
    return { added: added, sources: sources };
  }

  async function getFxRates(base){
    base = base || 'USD';
    var yahooErr = null, frankErr = null;
    // 1) Yahoo 日内主源；其余货币用 Frankfurter → er-api 补全到全球全表
    try{
      var y = await getYahooFxRates();
      if(y){
        var rates = {};
        Object.keys(y.rates).forEach(function(k){ rates[k] = y.rates[k]; });
        var fill = await fillMissingRates(rates);
        try{ rates = rebaseRates(rates, base); }catch(eRb){ throw new Error('Yahoo 汇率缺少基准货币 '+base); }
        var nowY = new Date();
        return { ok:true, kind:'intraday', source:'Yahoo Finance', fallback:false, fetchedAt:nowY,
          sourceUpdatedAt:y.sourceUpdatedAt, updatedAt:y.sourceUpdatedAt, base:base, rates:rates,
          pairChanges:y.pairChanges, filledFrom: fill.added.length ? fill.sources.join('、') : null,
          filledCurrencies: fill.added };
      }
      yahooErr = new Error('Yahoo 日内价核心货币对未取全');
    }catch(eY){ yahooErr = eY; }
    // 2) Frankfurter 全表（日更备用）；其余货币再用 er-api 补全
    try{
      var fr = await fetchFrankfurterRates();
      var rates2 = {};
      Object.keys(fr.rates).forEach(function(k){ rates2[k] = fr.rates[k]; });
      var fill2 = await fillMissingRates(rates2, true); // Frankfurter 已取过，只补 er-api
      var now1 = new Date();
      return { ok:true, kind:'fx', source:'Frankfurter / ECB', fallback:true, fetchedAt:now1,
        sourceUpdatedAt:fr.sourceUpdatedAt, updatedAt:fr.sourceUpdatedAt, base:base,
        rates:rebaseRates(rates2, base), pairChanges:{},
        filledFrom: fill2.added.length ? fill2.sources.join('、') : null, filledCurrencies: fill2.added };
    }catch(e1){ frankErr = e1; }
    // 3) er-api 全表（日更备用，约 166 种）
    try{
      var er = await fetchErApiRates();
      var now2 = new Date();
      return { ok:true, kind:'fx', source:'open.er-api.com (备用)', fallback:true, fetchedAt:now2,
        sourceUpdatedAt:er.sourceUpdatedAt, updatedAt:er.sourceUpdatedAt, base:base,
        rates:rebaseRates(er.rates, base), pairChanges:{}, filledFrom:null, filledCurrencies:[] };
    }catch(e2){
      return { ok:false, error:'汇率接口不可用：Yahoo：'+(yahooErr ? yahooErr.message : '未取全')+'；Frankfurter：'+(frankErr ? frankErr.message : '未知')+'；备用：'+e2.message };
    }
  }

  // 加密货币价格 + 24h 涨跌；CoinGecko 失败时用 Binance 公开价备用（无 24h 涨跌）
  async function getCryptoPrices(){
    try{
      var ids = CFG.crypto.ids.join(',');
      var url = CFG.crypto.priceUrl + '?ids=' + encodeURIComponent(ids) + '&vs_currencies=usd&include_24hr_change=true';
      var j = await U.fetchJSON(url, TIMEOUT);
      if(!j || !j.bitcoin) throw new Error('CoinGecko 返回为空');
      return { ok:true, source:'CoinGecko', fetchedAt:new Date(), sourceUpdatedAt:new Date(), updatedAt:new Date(), data:j };
    }catch(e1){
      // 备用：Binance 公开价，仅 BTC/ETH/SOL/BNB/XRP/DOGE，无 24h 涨跌
      try{
        var map = (CFG.crypto.fallbackBinance && CFG.crypto.fallbackBinance.map) || {};
        var baseUrl = (CFG.crypto.fallbackBinance && CFG.crypto.fallbackBinance.baseUrl) || 'https://api.binance.com/api/v3/ticker/price';
        var results = await Promise.all(CFG.crypto.ids.map(function(id){
          var sym = map[id];
          if(!sym) return Promise.resolve(null);
          return U.fetchJSON(baseUrl + '?symbol=' + encodeURIComponent(sym), TIMEOUT).then(function(r){
            if(!r || typeof r.price !== 'string') return null;
            var o = {}; o[id] = { usd: Number(r.price) };
            return o;
          }).catch(function(){ return null; });
        }));
        var data = {};
        results.forEach(function(o){ if(o) Object.keys(o).forEach(function(k){ data[k]=o[k]; }); });
        if(!Object.keys(data).length) throw new Error('Binance 备用也无价格');
        return { ok:true, source:'Binance (备用)', fallback:true, fetchedAt:new Date(), sourceUpdatedAt:new Date(), updatedAt:new Date(), data:data, note:'备用价无 24h 涨跌' };
      }catch(e2){
        return { ok:false, error:'CoinGecko 不可用：'+e1.message+'；Binance 备用也不可用：'+e2.message+'（可能限流，请稍后刷新）' };
      }
    }
  }

  // 加密货币市场排行（按市值/成交量），无备用
  async function getCryptoMarkets(){
    try{
      var url = CFG.crypto.marketsUrl + '?vs_currency=usd&ids=' + encodeURIComponent(CFG.crypto.ids.join(',')) + '&order=market_cap_desc&per_page=20&page=1&price_change_percentage=24h';
      var j = await U.fetchJSON(url, TIMEOUT);
      if(!Array.isArray(j) || !j.length) throw new Error('CoinGecko markets 返回为空');
      return { ok:true, source:'CoinGecko', fetchedAt:new Date(), sourceUpdatedAt:new Date(), updatedAt:new Date(), data:j };
    }catch(e){
      return { ok:false, error:'CoinGecko 排行不可用：'+e.message };
    }
  }

  // 贵金属：gold-api，失败即不可用，无备用
  async function getMetalPrice(kind){
    var url = kind==='silver' ? CFG.metals.silverUrl : CFG.metals.goldUrl;
    try{
      var j = await U.fetchJSON(url, TIMEOUT);
      if(!j || typeof j.price!=='number') throw new Error('gold-api 返回为空');
      var now = new Date();
      return { ok:true, source:'gold-api.com', fetchedAt:now, sourceUpdatedAt:j.timestamp ? new Date(j.timestamp*1000) : now, updatedAt:j.timestamp ? new Date(j.timestamp*1000) : now, price:j.price, currency:j.currency||'USD' };
    }catch(e){
      return { ok:false, error:'金价接口不可用：'+e.message+'（限流或网络问题，未用模拟价代替）' };
    }
  }

  window.GFT_API = { getFxRates:getFxRates, getCryptoPrices:getCryptoPrices, getCryptoMarkets:getCryptoMarkets, getMetalPrice:getMetalPrice, getYahooQuotes:getYahooQuotes };
})();
