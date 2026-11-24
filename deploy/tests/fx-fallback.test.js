/* fx-fallback.test.js — v3.1 汇率回落链测试（无真实浏览器）。
 * 用法：node tests/fx-fallback.test.js
 *   桩 fetch 模式（默认）：Yahoo 成功 / 部分成功 / 全失败三条路径，
 *   断言 kind / source / fallback 标注正确。
 *   实网模式：LIVE_FX=1 node tests/fx-fallback.test.js
 *   用真实 fetch 走一次 getFxRates：本机 Yahoo 预期失败（429），
 *   应回落到 Frankfurter（日更备用）并正确标注；不断言具体来源，
 *   只断言 ok / 汇率数值 / kind 与 fallback 的一致性。
 * 全部用真实 api.js + config.js + finance-core.js，只桩掉网络层。 */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
let pass = 0, fail = 0;
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ' => ' + JSON.stringify(actual) + (ok ? '' : ' (期望 ' + JSON.stringify(expected) + ')'));
  ok ? pass++ : fail++;
}
function ok(name, cond, extra) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + (cond ? '' : '（' + JSON.stringify(extra) + '）'));
  cond ? pass++ : fail++;
}
function near(name, actual, expected, eps) {
  const good = typeof actual === 'number' && Math.abs(actual - expected) <= (eps || 1e-9);
  console.log((good ? 'PASS' : 'FAIL') + ' ' + name + ' => ' + actual + (good ? '' : ' (期望约 ' + expected + ')'));
  good ? pass++ : fail++;
}

const FC = require('../assets/shared/js/finance-core.js');

function makeApi(fetchImpl) {
  const sandbox = { window: {}, console: console };
  sandbox.window.FinanceCore = FC;
  sandbox.window.SharedUtils = {
    fetchJSON: async function (url, ms) { return fetchImpl(url, ms); }
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(DIR, '..', 'assets/js/config.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(DIR, '..', 'assets/js/api.js'), 'utf8'), sandbox);
  return sandbox.window.GFT_API;
}

// 桩数据：Yahoo 各货币对价格；Frankfurter 全表；er-api 全表
const YAHOO_PRICES = {
  'USDCNY=X': 6.6647, 'USDTHB=X': 34.0, 'USDHKD=X': 7.8, 'USDJPY=X': 150.0,
  'USDSGD=X': 1.35, 'USDCAD=X': 1.43, 'USDKRW=X': 1400,
  'EURUSD=X': 1.09, 'GBPUSD=X': 1.27, 'AUDUSD=X': 0.65
};
const FRANK_RATES = { CNY: 6.66, THB: 33.9, HKD: 7.79, JPY: 149.5, SGD: 1.34, CAD: 1.42, KRW: 1390, EUR: 0.917, GBP: 0.787, AUD: 1.53 };
const ERAPI_RATES = { CNY: 6.65, THB: 33.8, HKD: 7.78, JPY: 149.0, SGD: 1.33, CAD: 1.41, KRW: 1380, EUR: 0.916, GBP: 0.786, AUD: 1.52 };

function yahooJson(sym) {
  return { chart: { result: [{ meta: { regularMarketPrice: YAHOO_PRICES[sym], regularMarketTime: 1764000000, chartPreviousClose: YAHOO_PRICES[sym] * 0.99, currency: 'USD', symbol: sym } }], error: null } };
}

function stubFetch(mode) {
  // mode: 'yahoo-ok' | 'yahoo-partial-krw' | 'yahoo-fail' | 'all-fail'
  return async function (url) {
    if (url.indexOf('query1.finance.yahoo.com') >= 0) {
      if (mode === 'yahoo-fail' || mode === 'all-fail') throw new Error('HTTP 429');
      const m = url.match(/chart\/([^?]+)/);
      const sym = m ? decodeURIComponent(m[1]) : '';
      if (mode === 'yahoo-partial-krw' && sym === 'USDKRW=X') throw new Error('HTTP 429');
      if (!(sym in YAHOO_PRICES)) throw new Error('HTTP 404');
      return yahooJson(sym);
    }
    if (url.indexOf('api.frankfurter.dev') >= 0) {
      if (mode === 'all-fail') throw new Error('HTTP 500');
      return { base: 'USD', date: '2026-11-24', rates: FRANK_RATES };
    }
    if (url.indexOf('open.er-api.com') >= 0) {
      if (mode === 'all-fail') throw new Error('HTTP 500');
      return { result: 'success', time_last_update_utc: 'Mon, 24 Nov 2026 00:02:00 +0000', rates: ERAPI_RATES };
    }
    throw new Error('未知 URL ' + url);
  };
}

async function runStubbed() {
  // 1) Yahoo 全成功 → intraday，不回落
  var api1 = makeApi(stubFetch('yahoo-ok'));
  var r1 = await api1.getFxRates('USD');
  eq('Yahoo 全成功 ok', r1.ok, true);
  eq('Yahoo 全成功 kind', r1.kind, 'intraday');
  eq('Yahoo 全成功 source', r1.source, 'Yahoo Finance');
  eq('Yahoo 全成功 fallback=false', r1.fallback, false);
  near('Yahoo 全成功 CNY', r1.rates.CNY, 6.6647);
  near('Yahoo 全成功 EUR 取倒数', r1.rates.EUR, 1 / 1.09);
  near('Yahoo 全成功 THB', r1.rates.THB, 34.0);
  eq('Yahoo 全成功无补全', r1.filledCurrencies, []);
  eq('Yahoo 全成功 sourceUpdatedAt', r1.sourceUpdatedAt.toISOString(), new Date(1764000000 * 1000).toISOString());
  ok('Yahoo 全成功 CNY 有涨跌', typeof r1.pairChanges['USD/CNY'] === 'number', r1.pairChanges);

  // 2) Yahoo 部分成功（KRW 失败）→ 仍 intraday，KRW 用 Frankfurter 补全并注明
  var api2 = makeApi(stubFetch('yahoo-partial-krw'));
  var r2 = await api2.getFxRates('USD');
  eq('Yahoo 部分成功 ok', r2.ok, true);
  eq('Yahoo 部分成功 kind', r2.kind, 'intraday');
  eq('Yahoo 部分成功 source', r2.source, 'Yahoo Finance');
  near('Yahoo 部分成功 CNY 仍为 Yahoo 价', r2.rates.CNY, 6.6647);
  near('Yahoo 部分成功 KRW 用 Frankfurter 补全', r2.rates.KRW, 1390);
  eq('Yahoo 部分成功 filledFrom', r2.filledFrom, 'Frankfurter / ECB');
  eq('Yahoo 部分成功 filledCurrencies', r2.filledCurrencies, ['KRW']);

  // 3) Yahoo 全失败 → Frankfurter，日更（备用）
  var api3 = makeApi(stubFetch('yahoo-fail'));
  var r3 = await api3.getFxRates('USD');
  eq('Yahoo 失败回落 ok', r3.ok, true);
  eq('Yahoo 失败回落 kind', r3.kind, 'fx');
  eq('Yahoo 失败回落 source', r3.source, 'Frankfurter / ECB');
  eq('Yahoo 失败回落 fallback=true', r3.fallback, true);
  near('Yahoo 失败回落 CNY 为 Frankfurter 价', r3.rates.CNY, 6.66);
  eq('Yahoo 失败回落无 pairChanges', r3.pairChanges, {});

  // 4) 三路全失败 → ok:false，不编造
  var api4 = makeApi(stubFetch('all-fail'));
  var r4 = await api4.getFxRates('USD');
  eq('三路全失败 ok=false', r4.ok, false);
  ok('三路全失败有报错信息', typeof r4.error === 'string' && r4.error.length > 0, r4.error);
}

async function runLive() {
  // 实网：用真实 fetch；Yahoo 在本机预期失败（429），应回落并正确标注。
  async function realFetchJSON(url, ms) {
    const ctrl = new AbortController();
    const t = setTimeout(function () { ctrl.abort(); }, ms || 8000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally { clearTimeout(t); }
  }
  const api = makeApi(realFetchJSON);
  const r = await api.getFxRates('USD');
  console.log('LIVE getFxRates => kind=' + r.kind + ' source=' + (r.source || '') + ' ok=' + r.ok +
    ' CNY=' + (r.rates && r.rates.CNY) + ' updatedAt=' + (r.sourceUpdatedAt || ''));
  ok('实网 ok', r.ok === true, r);
  ok('实网 CNY 为数字', r.rates && typeof r.rates.CNY === 'number' && r.rates.CNY > 0, r.rates);
  if (r.kind === 'intraday') {
    eq('实网 intraday 时 source 为 Yahoo', r.source, 'Yahoo Finance');
    eq('实网 intraday 时 fallback=false', r.fallback, false);
  } else {
    eq('实网回落时 kind=fx', r.kind, 'fx');
    eq('实网回落时 fallback=true', r.fallback, true);
    ok('实网回落时来源为日更源', r.source === 'Frankfurter / ECB' || r.source.indexOf('er-api') >= 0, r.source);
  }
}

(async function () {
  await runStubbed();
  if (process.env.LIVE_FX === '1') await runLive();
  console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error('测试异常', e); process.exit(1); });
