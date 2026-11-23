/* Shared utils.js — 格式化 / 超时请求 / localStorage 封装（无业务数据、无假价格） */
(function(){
  'use strict';
  function formatNumber(v, decimals){
    if(v===null||v===undefined||v===''||Number.isNaN(Number(v))) return '--';
    return Number(v).toLocaleString('en-US',{minimumFractionDigits:decimals==null?2:decimals,maximumFractionDigits:decimals==null?2:decimals});
  }
  function formatPct(v){
    if(v===null||v===undefined||Number.isNaN(Number(v))) return '--';
    var n=Number(v); return (n>=0?'+':'')+n.toFixed(2)+'%';
  }
  function formatLocalTime(d){
    var t=d instanceof Date?d:new Date(d);
    if(Number.isNaN(t.getTime())) return '--';
    return t.toLocaleString('zh-CN',{hour12:false});
  }
  function formatClock(d, timeZone){
    try{ return new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,timeZone:timeZone}).format(d); }
    catch(e){ return '--'; }
  }
  async function fetchWithTimeout(url, ms, options){
    ms=ms||8000;
    var ctrl=new AbortController();
    var timer=setTimeout(function(){ctrl.abort();}, ms);
    try{
      var res=await fetch(url, Object.assign({}, options||{}, {signal:ctrl.signal}));
      if(!res.ok) throw new Error('HTTP '+res.status);
      return res;
    } finally { clearTimeout(timer); }
  }
  async function fetchJSON(url, ms){
    var res=await fetchWithTimeout(url, ms);
    return res.json();
  }
  var store={
    get:function(key, fallback){
      try{ var raw=localStorage.getItem(key); return raw===null?fallback:JSON.parse(raw); }
      catch(e){ return fallback; }
    },
    set:function(key, value){
      try{ localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch(e){ return false; }
    }
  };
  window.SharedUtils={formatNumber:formatNumber,formatPct:formatPct,formatLocalTime:formatLocalTime,formatClock:formatClock,fetchWithTimeout:fetchWithTimeout,fetchJSON:fetchJSON,store:store};
})();
