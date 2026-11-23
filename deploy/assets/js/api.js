/* api.js — 数据接口层：每个来源一个函数，带超时与失败处理。
   失败时返回 { ok:false, error }，绝不返回编造的价格。 */
(function(){
  'use strict';
  var CFG = window.GFT_CONFIG;
  var U = window.SharedUtils;
  var TIMEOUT = CFG.fetchTimeoutMs || 8000;

  // 汇率：Frankfurter 主，er-api 备用。返回 { ok, source, fetchedAt, sourceUpdatedAt, updatedAt, base, rates }
  // fetchedAt = 本次请求时间；sourceUpdatedAt = 接口给出的更新时间
  async function getFxRates(base){
    base = base || 'USD';
    try{
      var j = await U.fetchJSON(CFG.fx.primary + '?base=' + encodeURIComponent(base), TIMEOUT);
      if(!j || !j.rates) throw new Error('Frankfurter 返回为空');
      var now1 = new Date();
      return { ok:true, source:'Frankfurter / ECB', fetchedAt:now1, sourceUpdatedAt:j.date ? new Date(j.date+'T00:00:00') : now1, updatedAt:j.date ? new Date(j.date+'T00:00:00') : now1, base:j.base||base, rates:j.rates };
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
        var now2 = new Date();
        return { ok:true, source:'open.er-api.com (备用)', fetchedAt:now2, sourceUpdatedAt:f.time_last_update_utc ? new Date(f.time_last_update_utc) : now2, updatedAt:f.time_last_update_utc ? new Date(f.time_last_update_utc) : now2, base:base, rates:rates };
      }catch(e2){
        return { ok:false, error:'汇率接口不可用：'+e1.message+'；备用：'+e2.message };
      }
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

  window.GFT_API = { getFxRates:getFxRates, getCryptoPrices:getCryptoPrices, getCryptoMarkets:getCryptoMarkets, getMetalPrice:getMetalPrice };
})();
