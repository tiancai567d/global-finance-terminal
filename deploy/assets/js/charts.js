/* charts.js — TradingView 免费 embed widget 封装。
   美股/指数/原油无免费免 Key 直连 API，故用 TradingView 官方 widget 展示；
   行情由 TradingView 提供，页面不伪造、不缓存假价。 */
(function(){
  'use strict';
  var CFG = window.GFT_CONFIG;

  function loadScriptOnce(src){
    if(document.querySelector('script[src="'+src+'"]')) return Promise.resolve();
    return new Promise(function(resolve, reject){
      var s=document.createElement('script'); s.src=src; s.async=true;
      s.onload=resolve; s.onerror=function(){reject(new Error('TradingView 脚本加载失败'));};
      document.head.appendChild(s);
    });
  }

  // 顶部滚动行情条
  async function renderTickerTape(el){
    if(!el) return;
    try{
      await loadScriptOnce('https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js');
      el.innerHTML='<div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div><script type="text/javascript" src="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js" async>{"symbols":'+JSON.stringify(CFG.tradingView.tape)+' ,"colorTheme":"dark","isTransparent":true,"displayMode":"adaptive","locale":"zh_CN"}</'+'script></div>';
    }catch(e){ el.innerHTML='<p class="muted small">TradingView 行情条加载失败：'+e.message+'。请检查网络后刷新。</p>'; }
  }

  // 高级 K 线图：默认只显示价格走势（成交量由 TradingView 图表自带），
  // MA 默认关闭，RSI / MACD 藏在“指标”下拉里（v3 极简原则）。
  // opts: { interval: '15'|'60'|'D'|'W'|'M', studies: [] }
  async function renderChart(el, symbol, opts){
    if(!el) return;
    symbol = symbol || CFG.tradingView.chartDefault;
    opts = opts || {};
    var interval = opts.interval || 'D';
    var studies = Array.isArray(opts.studies) ? opts.studies : [];
    try{
      await loadScriptOnce('https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js');
      el.innerHTML='<div class="tradingview-widget-container" style="height:420px"><div class="tradingview-widget-container__widget" style="height:100%"></div><script type="text/javascript" src="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js" async>{"symbol":"'+symbol+'","interval":"'+interval+'","timezone":"Asia/Shanghai","theme":"dark","style":"1","locale":"zh_CN","allow_symbol_change":true,"support_host":"https://www.tradingview.com","studies":'+JSON.stringify(studies)+',"width":"100%","height":420}</'+'script></div>';
    }catch(e){ el.innerHTML='<p class="muted small">TradingView 图表加载失败：'+e.message+'</p>'; }
  }

  // 标的概览（S&P / Nasdaq / DXY / 黄金 / 原油）
  async function renderOverview(el){
    if(!el) return;
    try{
      await loadScriptOnce('https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js');
      el.innerHTML='<div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div><script type="text/javascript" src="https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js" async>{"symbols":'+JSON.stringify(CFG.tradingView.overview.map(function(s){return [s];}))+' ,"chartOnly":false,"width":"100%","height":420,"locale":"zh_CN","colorTheme":"dark","autosize":false,"showVolume":true,"showMA":true,"hideDateRanges":false,"hideMarketStatus":false,"hideSymbolLogo":false,"scalePosition":"right","scaleMode":"Normal","fontFamily":"-apple-system, BlinkMacSystemFont, Trebuchet MS, Roboto, Ubuntu, sans-serif","fontSize":"10","noTimeScale":false,"valuesTracking":"1","changeMode":"price-and-percent","chartType":"area","maLineColor":"#2962FF","maLineWidth":1,"maLength":9,"lineWidth":2,"lineType":0,"dateRanges":["1d|1","1m|30","3m|60","12m|1D","60m|1W","all|1M"]}</'+'script></div>';
    }catch(e){ el.innerHTML='<p class="muted small">TradingView 概览加载失败：'+e.message+'</p>'; }
  }

  window.GFT_CHARTS = { renderTickerTape:renderTickerTape, renderChart:renderChart, renderOverview:renderOverview };
})();
