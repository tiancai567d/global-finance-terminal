/* converter.test.js — v3.5 兑换区测试（无真实浏览器）。
 * 用法：node tests/converter.test.js
 *   桩 fetch 模式（默认）：货币搜索 / 含加密换算 / 可选列表 / 离线缓存状态 /
 *   汇率补全链（Yahoo 成功 + Frankfurter/er-api 补全到全球全表）。
 *   实网模式：LIVE_CONVERTER=1 node tests/converter.test.js
 *   用真实 fetch 走一次 getFxRates：断言 ok 且汇率表覆盖 ≥150 种货币。
 * 全部用真实 finance-core.js + config.js + api.js，只桩掉网络层。 */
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
const catalog = require('../assets/shared/data/symbols.json');

// 兑换可选列表：法币全表 + 目录 12 种加密货币
function converterList() {
  const fiat = Object.keys(FC.CURRENCY_NAMES).map(function (c) { return FC.currencyMeta(c); });
  const crypto = catalog.filter(function (e) { return e.assetClass === 'crypto'; }).map(function (e) {
    return { code: e.code, zh: e.nameZh || null, en: e.nameEn || e.code, pinyin: e.pinyin || '', kind: 'crypto' };
  });
  return fiat.concat(crypto);
}
const LIST = converterList();
eq('货币表 166 种', Object.keys(FC.CURRENCY_NAMES).length, 166);
eq('兑换列表 166 法币 + 12 加密', LIST.length, 178);

function firstCode(q) {
  const r = FC.searchCurrencies(LIST, q);
  return r.length ? r[0].code : null;
}
eq('搜 meiyuan 找到美元', firstCode('meiyuan'), 'USD');
eq('搜 taizhu 找到泰铢', firstCode('taizhu'), 'THB');
eq('搜 bjtb 找到比特币', firstCode('bjtb'), 'BTC');
eq('搜 bitcoin 找到比特币', firstCode('bitcoin'), 'BTC');
eq('搜 linjite 找到林吉特', firstCode('linjite'), 'MYR');
eq('搜 ouyuan 找到欧元', firstCode('ouyuan'), 'EUR');
eq('搜 美元 找到美元', firstCode('美元'), 'USD');
eq('搜 USD 找到美元', firstCode('USD'), 'USD');
eq('搜 xintaibi 找到新台币', firstCode('xintaibi'), 'TWD');
ok('搜 bjtb 结果含比特币', FC.searchCurrencies(LIST, 'bjtb').some(function (x) { return x.code === 'BTC'; }));
eq('空搜索返回全部', FC.searchCurrencies(LIST, '').length, 178);
eq('搜无匹配返回空', FC.searchCurrencies(LIST, 'zzzzqq').length, 0);
eq('CLF 无中文名显示英文名 + 代码', FC.currencyDisplayName(FC.currencyMeta('CLF')), 'Chilean Unit of Account (CLF)');
eq('美元显示中文全名（缩写）', FC.currencyDisplayName(FC.currencyMeta('USD')), '美元（USD）');

// 含加密货币的换算（rates 为 USD 基准表，cryptoUsd 为美元价）
const RATES = { CNY: 6.65, EUR: 0.92, THB: 33.9, JPY: 150 };
const CRYPTO = { BTC: 60000, ETH: 3000 };
let r = FC.convertWithCrypto(100, 'USD', 'CNY', RATES, CRYPTO);
near('100 美元兑人民币', r.value, 665); near('汇率 1 美元 = 6.65 人民币', r.rate, 6.65);
r = FC.convertWithCrypto(1, 'BTC', 'CNY', RATES, CRYPTO);
near('1 比特币兑人民币', r.value, 399000); near('汇率 1 BTC = 399000 CNY', r.rate, 399000);
r = FC.convertWithCrypto(399000, 'CNY', 'BTC', RATES, CRYPTO);
near('399000 人民币兑比特币', r.value, 1);
r = FC.convertWithCrypto(1, 'BTC', 'ETH', RATES, CRYPTO);
near('1 比特币兑以太坊', r.value, 20);
r = FC.convertWithCrypto(100, 'EUR', 'THB', RATES, CRYPTO);
near('100 欧元兑泰铢', r.value, 100 * (33.9 / 0.92), 1e-6);
eq('同币种返回原金额', FC.convertWithCrypto(50, 'USD', 'USD', RATES, CRYPTO), { value: 50, rate: 1 });
eq('加密无价返回 null', FC.convertWithCrypto(1, 'BTC', 'CNY', RATES, {}), null);
eq('法币无价返回 null', FC.convertWithCrypto(1, 'USD', 'ZAR', RATES, CRYPTO), null);
eq('金额无效返回 null', FC.convertWithCrypto('abc', 'USD', 'CNY', RATES, CRYPTO), null);

// 可选列表：只含当下有价的货币，常用法币在前、法币在加密前
const avail = FC.listConverterCurrencies(RATES, [{ code: 'BTC', zh: '比特币', en: 'Bitcoin', pinyin: 'bi te bi', kind: 'crypto' }]);
eq('可选列表首位是美元', avail[0].code, 'USD');
ok('可选列表含人民币', avail.some(function (x) { return x.code === 'CNY'; }));
ok('可选列表含比特币', avail.some(function (x) { return x.code === 'BTC'; }));
ok('无价的南非兰特不在列表', !avail.some(function (x) { return x.code === 'ZAR'; }));
ok('法币排在加密前', avail.findIndex(function (x) { return x.code === 'BTC'; }) > avail.findIndex(function (x) { return x.code === 'CNY'; }));

// 离线缓存状态
const now = Date.now();
eq('刚缓存：可用且不旧', FC.offlineCacheStatus(now, now), { ageMs: 0, old: false, usable: true });
ok('8 天前缓存：标注缓存较旧', FC.offlineCacheStatus(now - 8 * 24 * 3600 * 1000, now).old === true);
ok('6 天前缓存：不算旧', FC.offlineCacheStatus(now - 6 * 24 * 3600 * 1000, now).old === false);
eq('无缓存时间：不可用', FC.offlineCacheStatus(null, now), { ageMs: null, old: false, usable: false });

// ---- api.js 补全链（vm + 桩 fetch）----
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

const YAHOO_PRICES = {
  'USDCNY=X': 6.65, 'USDTHB=X': 33.9, 'USDHKD=X': 7.8, 'USDJPY=X': 150.0,
  'USDSGD=X': 1.35, 'USDCAD=X': 1.43, 'USDKRW=X': 1400,
  'EURUSD=X': 1.09, 'GBPUSD=X': 1.27, 'AUDUSD=X': 0.65,
  'USDMYR=X': 4.12, 'USDIDR=X': 16000, 'USDPHP=X': 58, 'USDINR=X': 88
};
const FRANK_RATES = { CNY: 6.66, THB: 33.8, HKD: 7.79, JPY: 149.5, SGD: 1.34, CAD: 1.42, KRW: 1390, EUR: 0.917, GBP: 0.787, AUD: 1.53, CHF: 0.88, SEK: 10.5, NOK: 10.9, NZD: 1.68, ZAR: 17.5, MXN: 17.2, BRL: 5.4, INR: 88.5, RUB: 78, TRY: 41, PLN: 3.9, CZK: 21, HUF: 340, ILS: 3.3, PHP: 57.5, IDR: 15900, MYR: 4.11 };
const ERAPI_RATES = {};
Object.keys(FC.CURRENCY_NAMES).forEach(function (c, i) { ERAPI_RATES[c] = 1 + i * 0.01; });
ERAPI_RATES.USD = 1;

function yahooJson(sym) {
  return { chart: { result: [{ meta: { regularMarketPrice: YAHOO_PRICES[sym], regularMarketTime: 1764000000, chartPreviousClose: YAHOO_PRICES[sym] * 0.99, currency: 'USD', symbol: sym } }], error: null } };
}

function stubFetch(mode) {
  return async function (url) {
    if (url.indexOf('query1.finance.yahoo.com') >= 0) {
      if (mode === 'yahoo-fail' || mode === 'all-fail') throw new Error('Yahoo 429');
      const m = url.match(/chart\/([^?]+)/);
      const sym = m ? decodeURIComponent(m[1]) : '';
      if (YAHOO_PRICES[sym] === undefined) throw new Error('Yahoo 无此对');
      return yahooJson(sym);
    }
    if (url.indexOf('frankfurter') >= 0) {
      if (mode === 'all-fail') throw new Error('Frankfurter 挂了');
      return { amount: 1, base: 'USD', date: '2026-11-24', rates: FRANK_RATES };
    }
    if (url.indexOf('er-api') >= 0) {
      if (mode === 'all-fail') throw new Error('er-api 挂了');
      return { result: 'success', rates: ERAPI_RATES, time_last_update_utc: 'Mon, 24 Nov 2026 00:02:31 +0000' };
    }
    throw new Error('未知 URL ' + url);
  };
}

async function runStub() {
  // Yahoo 成功：日内价 + 补全到全球全表
  let api = makeApi(stubFetch('yahoo-ok'));
  let res = await api.getFxRates('USD');
  ok('Yahoo 成功 ok', res.ok === true, res);
  eq('Yahoo 成功 kind intraday', res.kind, 'intraday');
  ok('补全后汇率表覆盖 ≥150 种', Object.keys(res.rates).length >= 150, Object.keys(res.rates).length);
  ok('补全含南非兰特 ZAR', typeof res.rates.ZAR === 'number', res.rates.ZAR);
  ok('补全含越南盾 VND', typeof res.rates.VND === 'number', res.rates.VND);
  ok('补全含阿联酋迪拉姆 AED', typeof res.rates.AED === 'number', res.rates.AED);
  ok('补全来源含 er-api', (res.filledFrom || '').indexOf('er-api') >= 0, res.filledFrom);
  ok('补全清单含 ZAR', (res.filledCurrencies || []).indexOf('ZAR') >= 0);
  near('Yahoo 主源 USD/CNY 仍为日内价', res.rates.CNY, 6.65);

  // Yahoo 失败：Frankfurter 主源 + er-api 补全
  api = makeApi(stubFetch('yahoo-fail'));
  res = await api.getFxRates('USD');
  ok('Yahoo 失败仍 ok', res.ok === true, res);
  eq('回落 kind fx', res.kind, 'fx');
  ok('回落仍补全到全球全表', Object.keys(res.rates).length >= 150, Object.keys(res.rates).length);
  ok('回落补全含 ZAR', typeof res.rates.ZAR === 'number', res.rates.ZAR);

  // 三路全失败：ok:false，不编造
  api = makeApi(stubFetch('all-fail'));
  res = await api.getFxRates('USD');
  eq('三路全失败 ok:false', res.ok, false);

  console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
}

async function runLive() {
  const fetch = globalThis.fetch;
  const api = makeApi(async function (url, ms) {
    const ctrl = new AbortController();
    const t = setTimeout(function () { ctrl.abort(); }, ms || 8000);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    } finally { clearTimeout(t); }
  });
  const res = await api.getFxRates('USD');
  ok('实网 getFxRates ok', res.ok === true, res && res.error);
  ok('实网汇率表覆盖 ≥150 种', res.ok && Object.keys(res.rates).length >= 150, res.ok ? Object.keys(res.rates).length : null);
  ok('实网 USD/CNY 为数字', res.ok && typeof res.rates.CNY === 'number', res.ok ? res.rates.CNY : null);
  ok('实网 USD/THB 为数字', res.ok && typeof res.rates.THB === 'number', res.ok ? res.rates.THB : null);
  console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
}

if (process.env.LIVE_CONVERTER === '1') { runLive().catch(function (e) { console.log('FAIL 实网异常 ' + e.message); process.exit(1); }); }
else { runStub().catch(function (e) { console.log('FAIL 异常 ' + e.message); process.exit(1); }); }
