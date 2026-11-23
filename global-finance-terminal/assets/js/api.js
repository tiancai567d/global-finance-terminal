/* api.js — 数据接口层：每个来源一个函数，带超时与失败处理。
   失败时返回 { ok:false, error }，绝不返回编造的价格。 */
(function(){
  'use strict';
  var CFG = window.GFT_CONFIG;
  var U = window.SharedUtils;
  var TIMEOUT = CFG.fetchTimeoutMs || 8000;

  // 汇率：Frankfurter 主，er-api 备用。返回 { ok, source, updatedAt, base, rates }
  async function getFxRates(base){
    base = base || 'USD';
    try{
      var j = await U.fetchJSON(CFG.fx.primary + '?base=' + encodeURIComponent(base), TIMEOUT);
      if(!j || !j.rates) throw new Error('Frankfurter 返回为空');
      return { ok:true, source:'Frankfurter / ECB', updatedAt:j.date ? new Date(j.date+'T00:00:00') : new Date(), base:j.base||base, rates:j.rates };
    }catch(e1){
      try{
        var f = await U.fetchJSON(CFG.fx.fallback, TIMEOUT);
        if(!f || f.result!=='success' || !f.rates) throw new Error('备用汇率接口返回为空');
        // 备用接口基准固定 USD；如需其他基准，按 USD 交叉换算
        var rates = f.rates;
        if(base!=='USD'){
          if(!rates[base]) throw new Error('备用接口无 '+base+' 汇率');
          var b = rates[base], out = {};
          Object.keys(rates).forEach(function(k){ out[k]=rates[k]/b; });
          rates = out;
        }
        return { ok:true, source:'open.er-api.com (备用)', updatedAt:f.time_last_update_utc ? new Date(f.time_last_update_utc) : new Date(), base:base, rates:rates };
      }catch(e2){
        return { ok:false, error:'汇率接口不可用：'+e1.message+'；备用：'+e2.message };
      }
    }
  }

  // 加密货币价格 + 24h 涨跌
  async function getCryptoPrices(){
    try{
      var ids = CFG.crypto.ids.join(',');
      var url = CFG.crypto.priceUrl + '?ids=' + encodeURIComponent(ids) + '&vs_currencies=usd&include_24hr_change=true';
      var j = await U.fetchJSON(url, TIMEOUT);
      if(!j || !j.bitcoin) throw new Error('CoinGecko 返回为空');
      return { ok:true, source:'CoinGecko', updatedAt:new Date(), data:j };
    }catch(e){
      return { ok:false, error:'CoinGecko 不可用：'+e.message+'（可能限流，请稍后刷新）' };
    }
  }

  // 加密货币市场排行（按市值/成交量）
  async function getCryptoMarkets(){
    try{
      var url = CFG.crypto.marketsUrl + '?vs_currency=usd&ids=' + encodeURIComponent(CFG.crypto.ids.join(',')) + '&order=market_cap_desc&per_page=20&page=1&price_change_percentage=24h';
      var j = await U.fetchJSON(url, TIMEOUT);
      if(!Array.isArray(j) || !j.length) throw new Error('CoinGecko markets 返回为空');
      return { ok:true, source:'CoinGecko', updatedAt:new Date(), data:j };
    }catch(e){
      return { ok:false, error:'CoinGecko 排行不可用：'+e.message };
    }
  }

  // 贵金属：gold-api，失败即不可用
  async function getMetalPrice(kind){
    var url = kind==='silver' ? CFG.metals.silverUrl : CFG.metals.goldUrl;
    try{
      var j = await U.fetchJSON(url, TIMEOUT);
      if(!j || typeof j.price!=='number') throw new Error('gold-api 返回为空');
      return { ok:true, source:'gold-api.com', updatedAt:j.timestamp ? new Date(j.timestamp*1000) : new Date(), price:j.price, currency:j.currency||'USD' };
    }catch(e){
      return { ok:false, error:'金价接口不可用：'+e.message+'（限流或网络问题，未用模拟价代替）' };
    }
  }

  window.GFT_API = { getFxRates:getFxRates, getCryptoPrices:getCryptoPrices, getCryptoMarkets:getCryptoMarkets, getMetalPrice:getMetalPrice };
})();
