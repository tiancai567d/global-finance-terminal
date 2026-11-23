/* app.js — 业务逻辑：行情 / 换算 / 自选 / 持仓 / 预警 / 排行 / 市场时钟 / 刷新 */
(function(){
  'use strict';
  var CFG = window.GFT_CONFIG, U = window.SharedUtils, API = window.GFT_API, CH = window.GFT_CHARTS, FC = window.FinanceCore;
  var state = { fx:null, crypto:null, gold:null, silver:null, markets:null, auto:true, timer:null, lastRefresh:null };
  var $ = function(id){ return document.getElementById(id); };
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  // 来源 + 更新时间 + 状态（实时/近实时/日更/过期）三项齐全；过期不把旧价当现价
  function setSource(id, source, updatedAt, ok, err, kind, fetchedAt){
    var el=$(id); if(!el) return;
    if(!ok){ el.textContent='来源：'+source+' · 不可用 — '+err; return; }
    var label = kind ? FC.freshnessLabel(kind, fetchedAt) : '';
    el.textContent = '来源：'+source+' · 更新：'+U.formatLocalTime(updatedAt)+(label?' · 状态：'+label:'')+(label==='过期'?' · 数据过期，请刷新':'');
  }
  function isResultStale(kind, res){
    if(!res || !res.ok) return false;
    var max = CFG.freshness && CFG.freshness[kind] ? CFG.freshness[kind].maxAgeMs : null;
    return FC.isStale(res.fetchedAt, max);
  }
  function freshnessOf(kind, res){
    if(!res || !res.ok) return '';
    return FC.freshnessLabel(kind, res.fetchedAt);
  }
  function staleNoteFor(id){
    if(state.crypto && (id==='bitcoin'||id==='ethereum'||id==='solana'||id==='binancecoin'||id==='ripple'||id==='dogecoin') && isResultStale('crypto', state.crypto)) return '数据过期，请刷新';
    if(id==='gold' && isResultStale('metal', state.gold)) return '数据过期，请刷新';
    if(id==='silver' && isResultStale('metal', state.silver)) return '数据过期，请刷新';
    if(id==='fx-usd-cny' && isResultStale('fx', state.fx)) return '数据过期，请刷新';
    return '';
  }
  function priceOf(id){
    // 统一取价：crypto / metal / fx；TradingView 专属标的无直连价，返回 null（显示不可用）
    // 过期数据返回 null，不把过期价当现价用
    if(state.crypto && state.crypto.ok && state.crypto.data[id] && !isResultStale('crypto', state.crypto)) return state.crypto.data[id].usd;
    if(id==='gold' && state.gold && state.gold.ok && !isResultStale('metal', state.gold)) return state.gold.price;
    if(id==='silver' && state.silver && state.silver.ok && !isResultStale('metal', state.silver)) return state.silver.price;
    if(id==='fx-usd-cny' && state.fx && state.fx.ok && state.fx.rates.CNY && !isResultStale('fx', state.fx)) return state.fx.rates.CNY;
    return null;
  }
  function changeOf(id){
    if(state.crypto && state.crypto.ok && state.crypto.data[id]) return state.crypto.data[id].usd_24h_change;
    return null;
  }
  var LABELS = { bitcoin:'BTC', ethereum:'ETH', solana:'SOL', binancecoin:'BNB', ripple:'XRP', dogecoin:'DOGE', gold:'黄金 XAU', silver:'白银 XAG', 'fx-usd-cny':'USD/CNY' };

  function renderFeatured(){
    var wrap=$('featured'); if(!wrap) return;
    var cards=[];
    var fxStale = isResultStale('fx', state.fx), goldStale = isResultStale('metal', state.gold);
    var cryptoSrc = state.crypto && state.crypto.ok ? state.crypto.source : 'CoinGecko';
    var cryptoNote = state.crypto && state.crypto.fallback ? '备用 Binance，无 24h 涨跌' : '';
    // 汇率
    cards.push(card('USD / CNY', fxStale ? null : (state.fx && state.fx.ok ? U.formatNumber(state.fx.rates.CNY,4) : null), null, 'Frankfurter / ECB', fxStale ? '数据过期，请刷新' : (state.fx && !state.fx.ok ? state.fx.error : ''), freshnessOf('fx', state.fx), state.fx && state.fx.ok ? state.fx.sourceUpdatedAt : null));
    cards.push(card('黄金 XAU', goldStale ? null : (state.gold && state.gold.ok ? U.formatNumber(state.gold.price,2)+' USD/oz' : null), null, 'gold-api.com', goldStale ? '数据过期，请刷新' : (state.gold && !state.gold.ok ? state.gold.error : ''), freshnessOf('metal', state.gold), state.gold && state.gold.ok ? state.gold.sourceUpdatedAt : null));
    cards.push(card('BTC', priceOf('bitcoin')!=null?U.formatNumber(priceOf('bitcoin'),2)+' USD':null, changeOf('bitcoin'), cryptoSrc, staleNoteFor('bitcoin') || cryptoNote || (state.crypto && !state.crypto.ok ? state.crypto.error : ''), freshnessOf('crypto', state.crypto), state.crypto && state.crypto.ok ? state.crypto.sourceUpdatedAt : null));
    cards.push(card('ETH', priceOf('ethereum')!=null?U.formatNumber(priceOf('ethereum'),2)+' USD':null, changeOf('ethereum'), cryptoSrc, staleNoteFor('ethereum') || cryptoNote || (state.crypto && !state.crypto.ok ? state.crypto.error : ''), freshnessOf('crypto', state.crypto), state.crypto && state.crypto.ok ? state.crypto.sourceUpdatedAt : null));
    cards.push(card('标普 500','见下方 TradingView 概览',null,'TradingView', '', '实时/延迟以 TradingView 为准', null));
    cards.push(card('纳斯达克 100','见下方 TradingView 概览',null,'TradingView', '', '实时/延迟以 TradingView 为准', null));
    cards.push(card('美元指数 DXY','见下方 TradingView 概览',null,'TradingView', '', '实时/延迟以 TradingView 为准', null));
    wrap.innerHTML=cards.join('');
    function card(label, value, change, source, err, freshness, updatedAt){
      var ch = change==null?'':('<span class="'+(change>=0?'up':'down')+'">'+U.formatPct(change)+' (24h)</span>');
      var val = value==null ? '<span class="down">不可用</span>' : esc(value);
      var note = err ? '<div class="small muted">'+esc(err)+'</div>' : '';
      var meta = '<div class="small muted">来源：'+esc(source)+(freshness?' · 状态：'+esc(freshness):'')+(updatedAt?' · 更新：'+esc(U.formatLocalTime(updatedAt)):'')+'</div>';
      return '<div class="card quote"><div class="small muted">'+esc(label)+'</div><div class="price">'+val+'</div><div class="small">'+ch+'</div>'+meta+note+'</div>';
    }
  }

  function renderConverter(){
    var from=$('fx-from').value, to=$('fx-to').value, amt=parseFloat($('fx-amount').value);
    var out=$('fx-result');
    if(!state.fx || !state.fx.ok){ out.textContent='汇率不可用：'+(state.fx?state.fx.error:'尚未加载'); return; }
    if(Number.isNaN(amt)){ out.textContent='请输入金额'; return; }
    if(isResultStale('fx', state.fx)){ out.textContent='汇率数据过期，请刷新'; return; }
    // 换算走共享核心 FinanceCore.convertCurrency（Space 版共用同一逻辑）
    var rate = FC.convertCurrency(1, from, to, state.fx.rates);
    if(rate==null){ out.textContent='该货币对暂无汇率'; return; }
    out.innerHTML = U.formatNumber(amt,2)+' '+esc(from)+' = <strong>'+U.formatNumber(amt*rate,2)+' '+esc(to)+'</strong><br><span class="small muted">1 '+esc(from)+' = '+U.formatNumber(rate,4)+' '+esc(to)+' · 来源：'+esc(state.fx.source)+' · 状态：'+esc(FC.freshnessLabel('fx', state.fx.fetchedAt))+'</span>';
  }

  function getList(key, fallback){ return U.store.get(CFG.storageKeys[key], fallback); }
  function renderWatchlist(){
    var list=getList('watchlist', ['bitcoin','ethereum','gold','fx-usd-cny']);
    var wrap=$('watchlist'); if(!wrap) return;
    wrap.innerHTML=list.map(function(id){
      var p=priceOf(id), c=changeOf(id);
      return '<div class="row"><span>'+esc(LABELS[id]||id)+'</span><span>'+(p==null?'<span class="down">不可用</span>':U.formatNumber(p,2)+' USD')+'</span><span class="'+(c!=null&&c>=0?'up':'down')+'">'+U.formatPct(c)+'</span><button class="btn danger" data-del="'+esc(id)+'">删除</button></div>';
    }).join('') || '<p class="muted">自选为空。</p>';
    wrap.querySelectorAll('[data-del]').forEach(function(b){ b.onclick=function(){ var l=getList('watchlist',[]).filter(function(x){return x!==b.getAttribute('data-del');}); U.store.set(CFG.storageKeys.watchlist,l); renderWatchlist(); }; });
  }

  function renderHoldings(){
    var list=getList('holdings', []);
    var wrap=$('holdings'); if(!wrap) return;
    if(!list.length){ wrap.innerHTML='<p class="muted">暂无持仓。添加数量与成本后自动计算价值 / 盈亏 / 收益率。</p>'; return; }
    wrap.innerHTML=list.map(function(h){
      var p=priceOf(h.symbol);
      var stale = staleNoteFor(h.symbol);
      if(p==null) return '<div class="row"><span>'+esc(LABELS[h.symbol]||h.symbol)+'</span><span class="down">'+esc(stale || '价格不可用，无法估值')+'</span><button class="btn danger" data-hdel="'+h.id+'">删除</button></div>';
      // 持仓计算走共享核心 FinanceCore.calcHolding
      var r=FC.calcHolding(h.qty, h.cost, p);
      return '<div class="row"><span>'+esc(LABELS[h.symbol]||h.symbol)+' × '+esc(h.qty)+'</span><span>现值 '+U.formatNumber(r.value,2)+' USD</span><span class="'+(r.pnl>=0?'up':'down')+'">盈亏 '+U.formatNumber(r.pnl,2)+'（'+U.formatPct(r.returnPct)+'）</span><button class="btn danger" data-hdel="'+h.id+'">删除</button></div>';
    }).join('');
    wrap.querySelectorAll('[data-hdel]').forEach(function(b){ b.onclick=function(){ var l=getList('holdings',[]).filter(function(x){return String(x.id)!==b.getAttribute('data-hdel');}); U.store.set(CFG.storageKeys.holdings,l); renderHoldings(); }; });
  }

  function renderAlerts(){
    var list=getList('alerts', []);
    var wrap=$('alerts'); if(!wrap) return;
    wrap.innerHTML=list.map(function(a){
      var p=priceOf(a.symbol);
      var status = p==null ? '价格不可用' : ('当前 '+U.formatNumber(p,2)+' USD · '+(a.done?'已触发':'未触发'));
      return '<div class="row"><span>'+esc(LABELS[a.symbol]||a.symbol)+' '+(a.direction==='above'?'≥':'≤')+' '+U.formatNumber(a.target,2)+'</span><span>'+esc(status)+'</span><button class="btn danger" data-adel="'+a.id+'">删除</button></div>';
    }).join('') || '<p class="muted">暂无预警。页面打开时才会检查；关闭页面后不监控。</p>';
    wrap.querySelectorAll('[data-adel]').forEach(function(b){ b.onclick=function(){ var l=getList('alerts',[]).filter(function(x){return String(x.id)!==b.getAttribute('data-adel');}); U.store.set(CFG.storageKeys.alerts,l); renderAlerts(); }; });
  }

  function checkAlerts(){
    var list=getList('alerts', []), changed=false;
    list.forEach(function(a){
      if(a.done) return;
      var p=priceOf(a.symbol); if(p==null) return;
      var hit = FC.checkAlert(p, a.target, a.direction);
      if(hit){ a.done=true; changed=true; notify('价格预警：'+(LABELS[a.symbol]||a.symbol)+' 已'+(a.direction==='above'?'≥':'≤')+' '+a.target+'，当前 '+U.formatNumber(p,2)+' USD'); }
    });
    if(changed){ U.store.set(CFG.storageKeys.alerts,list); renderAlerts(); }
  }
  function notify(msg){
    var banner=$('alert-banner'); if(banner){ banner.textContent='🔔 '+msg; banner.hidden=false; }
    if('Notification' in window && Notification.permission==='granted'){ try{ new Notification('Global Finance Terminal', {body:msg}); }catch(e){} }
  }

  // ---- 数据备份：JSON / CSV 导出与恢复（规范见 shared/specs/finance-terminal-v1.md） ----
  function dateStamp(){ var d=new Date(); return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0'); }
  function downloadBlob(filename, content, mime){
    var blob=new Blob([content], {type:mime||'application/octet-stream'});
    var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=filename;
    document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function getSettings(){ return { baseCurrency:'USD', autoRefresh:state.auto }; }
  function collectBackup(){ return FC.buildBackup({ watchlist:getList('watchlist',[]), holdings:getList('holdings',[]), alerts:getList('alerts',[]), settings:getSettings() }); }
  function setBackupStatus(msg, isErr){
    var el=$('backup-status'); if(!el) return;
    el.textContent=msg; el.style.color=isErr?'#ff6b6b':'';
  }
  function applyBackup(data){
    U.store.set(CFG.storageKeys.watchlist, data.watchlist);
    U.store.set(CFG.storageKeys.holdings, data.holdings);
    U.store.set(CFG.storageKeys.alerts, data.alerts);
    if(data.settings && typeof data.settings.autoRefresh==='boolean'){
      state.auto=data.settings.autoRefresh;
      var t=$('auto-toggle'); if(t) t.textContent=state.auto?'暂停自动刷新':'恢复自动刷新';
      if(state.auto) startAuto(); else stopAuto();
    }
    renderWatchlist(); renderHoldings(); renderAlerts(); renderConverter();
  }
  function readFileAsText(file){
    return new Promise(function(resolve, reject){
      var r=new FileReader(); r.onload=function(){ resolve(r.result); }; r.onerror=function(){ reject(new Error('读取文件失败')); }; r.readAsText(file);
    });
  }

  function renderRankings(){
    var wrap=$('rankings'); if(!wrap) return;
    if(!state.markets || !state.markets.ok){ wrap.innerHTML='<p class="down">排行不可用：'+esc(state.markets?state.markets.error:'尚未加载')+'</p>'; return; }
    var d=state.markets.data.slice();
    var byChange=d.slice().sort(function(a,b){return (b.price_change_percentage_24h||0)-(a.price_change_percentage_24h||0);});
    var byVol=d.slice().sort(function(a,b){return (b.total_volume||0)-(a.total_volume||0);});
    function rows(arr, key){ return arr.slice(0,5).map(function(c){ return '<div class="row"><span>'+esc(c.symbol.toUpperCase())+' / '+esc(c.name)+'</span><span>'+U.formatNumber(c.current_price,2)+' USD</span><span>'+(key==='vol'? '成交量 '+U.formatNumber(c.total_volume,0) : U.formatPct(c.price_change_percentage_24h))+'</span></div>'; }).join(''); }
    wrap.innerHTML='<h3>涨幅榜（24h，仅真实数据）</h3>'+rows(byChange)+'<h3>跌幅榜（24h）</h3>'+rows(byChange.slice().reverse())+'<h3>成交量榜（24h）</h3>'+rows(byVol,'vol')+'<p class="small muted">来源：CoinGecko · 更新：'+U.formatLocalTime(state.markets.updatedAt)+' · 状态：'+FC.freshnessLabel('crypto', state.markets.fetchedAt)+(isResultStale('crypto', state.markets)?' · 数据过期，请刷新':'')+'</p>';
  }

  function renderClock(){
    var wrap=$('market-clock'); if(!wrap) return;
    var now=new Date();
    wrap.innerHTML=CFG.markets.map(function(m){
      var local = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:m.tz}).format(now);
      var day = Number(new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:m.tz}).format(now)==='Sun'?0: new Date(new Intl.DateTimeFormat('en-US',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:m.tz}).format(now)).getDay());
      // 用该时区当地小时/分钟粗算开闭市
      var parts=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:m.tz}).formatToParts(now);
      var hh=Number(parts.find(function(p){return p.type==='hour';}).value), mm=Number(parts.find(function(p){return p.type==='minute';}).value);
      var mins=hh*60+mm;
      function toMin(s){ var a=s.split(':'); return Number(a[0])*60+Number(a[1]); }
      var isWeekday=m.days.indexOf(day)>=0;
      var open=isWeekday && mins>=toMin(m.open) && mins<toMin(m.close);
      return '<div class="row"><span>'+esc(m.name)+'</span><span>'+local+'</span><span class="'+(open?'up':'muted')+'">'+(open?'● 开市':'○ 闭市')+'</span><span class="small muted">'+esc(m.open)+'–'+esc(m.close)+'</span></div>';
    }).join('')+'<p class="small muted">粗算规则：按常规交易时段与周一至周五判断，未计入午休、节假日与夏令时调整。</p>';
  }

  async function refreshAll(){
    $('refresh-status').textContent='刷新中…';
    var fxP=API.getFxRates('USD'), cP=API.getCryptoPrices(), gP=API.getMetalPrice('gold'), sP=API.getMetalPrice('silver'), mP=API.getCryptoMarkets();
    var fx=await fxP, c=await cP, g=await gP, s=await sP, m=await mP;
    state.fx=fx; state.crypto=c; state.gold=g; state.silver=s; state.markets=m; state.lastRefresh=new Date();
    setSource('fx-source', fx.ok?fx.source:'Frankfurter / ECB 或备用', fx.updatedAt, fx.ok, fx.error, 'fx', fx.fetchedAt);
    setSource('crypto-source', c.ok?c.source:'CoinGecko', c.updatedAt, c.ok, c.error, 'crypto', c.fetchedAt);
    setSource('metal-source','gold-api.com', g.updatedAt, g.ok, g.error, 'metal', g.fetchedAt);
    renderFeatured(); renderConverter(); renderWatchlist(); renderHoldings(); renderAlerts(); renderRankings(); renderClock(); checkAlerts();
    $('refresh-status').textContent='最后刷新：'+U.formatLocalTime(state.lastRefresh)+(state.auto?' · 每 60 秒自动刷新':' · 自动刷新已暂停');
  }

  function startAuto(){ stopAuto(); if(state.auto) state.timer=setInterval(refreshAll, CFG.refreshIntervalMs); }
  function stopAuto(){ if(state.timer){ clearInterval(state.timer); state.timer=null; } }

  function init(){
    var cur=$('fx-from'), to=$('fx-to');
    CFG.currencies.forEach(function(c){ cur.add(new Option(c,c)); to.add(new Option(c,c)); });
    cur.value=CFG.defaultFrom; to.value=CFG.defaultTo;
    ['fx-amount','fx-from','fx-to'].forEach(function(id){ $(id).addEventListener('input', renderConverter); $(id).addEventListener('change', renderConverter); });
    $('refresh-btn').onclick=refreshAll;
    $('auto-toggle').onclick=function(){ state.auto=!state.auto; this.textContent=state.auto?'暂停自动刷新':'恢复自动刷新'; if(state.auto) startAuto(); else stopAuto(); refreshAll(); };
    $('notify-btn').onclick=function(){ if('Notification' in window) Notification.requestPermission(); else alert('当前浏览器不支持通知'); };
    var sym=$('chart-symbol');
    CFG.tradingView.chartOptions.forEach(function(o){ sym.add(new Option(o.label,o.value)); });
    sym.value=CFG.tradingView.chartDefault;
    sym.onchange=function(){ CH.renderChart($('tv-chart'), sym.value); };
    $('watch-add').onclick=function(){
      var v=$('watch-symbol').value; if(!v) return;
      var l=getList('watchlist',[]); if(l.indexOf(v)<0) l.push(v);
      U.store.set(CFG.storageKeys.watchlist,l); renderWatchlist();
    };
    $('holding-add').onclick=function(){
      var sym2=$('holding-symbol').value, qty=parseFloat($('holding-qty').value), cost=parseFloat($('holding-cost').value);
      if(!sym2||Number.isNaN(qty)||Number.isNaN(cost)){ alert('请填写标的、数量与成本'); return; }
      var l=getList('holdings',[]); l.push({id:Date.now(), symbol:sym2, qty:qty, cost:cost});
      U.store.set(CFG.storageKeys.holdings,l); renderHoldings();
    };
    $('alert-add').onclick=function(){
      var sym3=$('alert-symbol').value, target=parseFloat($('alert-target').value), dir=$('alert-dir').value;
      if(!sym3||Number.isNaN(target)){ alert('请填写标的与目标价'); return; }
      var l=getList('alerts',[]); l.push({id:Date.now(), symbol:sym3, target:target, direction:dir, done:false});
      U.store.set(CFG.storageKeys.alerts,l); renderAlerts();
    };
    // 数据备份：导出 JSON / CSV，导入 JSON / CSV（校验失败不覆盖原数据）
    $('export-json').onclick=function(){
      downloadBlob('gft-backup-'+dateStamp()+'.json', JSON.stringify(collectBackup(), null, 2), 'application/json');
      setBackupStatus('已导出 JSON 备份 gft-backup-'+dateStamp()+'.json');
    };
    $('export-holdings-csv').onclick=function(){
      downloadBlob('gft-holdings-'+dateStamp()+'.csv', FC.holdingsToCSV(getList('holdings',[])), 'text/csv');
      setBackupStatus('已导出持仓 CSV');
    };
    $('export-watchlist-csv').onclick=function(){
      downloadBlob('gft-watchlist-'+dateStamp()+'.csv', FC.watchlistToCSV(getList('watchlist',[])), 'text/csv');
      setBackupStatus('已导出自选 CSV');
    };
    $('import-json').onchange=function(){
      var f=this.files && this.files[0]; if(!f) return;
      readFileAsText(f).then(function(text){
        var r=FC.parseBackup(text);
        if(!r.ok){ setBackupStatus('导入失败（原数据未动）：'+r.errors.join('；'), true); return; }
        applyBackup(r.data); setBackupStatus('JSON 备份已恢复：自选 '+r.data.watchlist.length+' 项，持仓 '+r.data.holdings.length+' 项，预警 '+r.data.alerts.length+' 项。');
      }).catch(function(e){ setBackupStatus('导入失败（原数据未动）：'+e.message, true); });
      this.value='';
    };
    $('import-holdings-csv').onchange=function(){
      var f=this.files && this.files[0]; if(!f) return;
      readFileAsText(f).then(function(text){
        var r=FC.holdingsFromCSV(text);
        if(!r.ok){ setBackupStatus('持仓 CSV 导入失败（原数据未动）：'+r.errors.join('；'), true); return; }
        U.store.set(CFG.storageKeys.holdings, r.holdings); renderHoldings(); setBackupStatus('持仓 CSV 已恢复，共 '+r.holdings.length+' 项（已替换原持仓）。');
      }).catch(function(e){ setBackupStatus('导入失败（原数据未动）：'+e.message, true); });
      this.value='';
    };
    $('import-watchlist-csv').onchange=function(){
      var f=this.files && this.files[0]; if(!f) return;
      readFileAsText(f).then(function(text){
        var r=FC.watchlistFromCSV(text);
        if(!r.ok){ setBackupStatus('自选 CSV 导入失败（原数据未动）：'+r.errors.join('；'), true); return; }
        U.store.set(CFG.storageKeys.watchlist, r.watchlist); renderWatchlist(); setBackupStatus('自选 CSV 已恢复，共 '+r.watchlist.length+' 项（已替换原自选）。');
      }).catch(function(e){ setBackupStatus('导入失败（原数据未动）：'+e.message, true); });
      this.value='';
    };
    CH.renderTickerTape($('tv-tape')); CH.renderChart($('tv-chart'), CFG.tradingView.chartDefault); CH.renderOverview($('tv-overview'));
    renderClock(); setInterval(renderClock, 1000);
    startAuto(); refreshAll();
  }
  document.addEventListener('DOMContentLoaded', init);
})();
