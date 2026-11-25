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
  // localStorage 封装：localStorage 不可用（隐私模式/file 协议等）时用内存兜底，
  // 保证本次会话内写入可读；has() 区分“键不存在”与“键存在但解析失败”，
  // 调用方据此决定是否写入种子默认（损坏的已存数据绝不能被种子覆盖）。
  var memStore={};
  var store={
    get:function(key, fallback){
      var raw=null;
      try{ raw=localStorage.getItem(key); }catch(e){ raw=null; }
      if(raw===null && Object.prototype.hasOwnProperty.call(memStore, key)) raw=memStore[key];
      if(raw===null) return fallback;
      try{ return JSON.parse(raw); }catch(e){ return fallback; }
    },
    set:function(key, value){
      var raw;
      try{ raw=JSON.stringify(value); }catch(e){ return false; }
      memStore[key]=raw;
      try{ localStorage.setItem(key, raw); }catch(e){ /* 内存兜底已存，本次会话可用 */ }
      return true;
    },
    has:function(key){
      try{ if(localStorage.getItem(key)!==null) return true; }catch(e){ /* 查内存兜底 */ }
      return Object.prototype.hasOwnProperty.call(memStore, key);
    }
  };
  window.SharedUtils={formatNumber:formatNumber,formatPct:formatPct,formatLocalTime:formatLocalTime,formatClock:formatClock,fetchWithTimeout:fetchWithTimeout,fetchJSON:fetchJSON,store:store};
})();
