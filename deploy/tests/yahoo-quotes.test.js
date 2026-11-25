/* yahoo-quotes.test.js — v3.4 排行榜 Yahoo 日内价测试（无真实浏览器）。
 * 用法：node tests/yahoo-quotes.test.js
 *   桩 fetch 模式（默认）：Yahoo chart 桩数据，断言价格/涨跌幅计算、
 *   失败标的省略、不编造。
 *   实网模式：LIVE_YAHOO=1 node tests/yahoo-quotes.test.js
 *   用真实 fetch 走一次 getYahooQuotes（config.yahooQuotes 的全部标的）：
 *   断言 AAPL、600519.SS、0700.HK、SPX、SSE、GEM 等取到价且有涨跌幅，
 *   取到率不低于 40/53（Yahoo 偶发限流允许部分失败，失败的标的不进榜）。
 * 全部用真实 api.js + config.js + finance-core.js，只桩掉/替换网络层。 */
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
  // vm 沙箱里没有 setTimeout：api.js 的重试延时依赖它，测试时注入 Node 的（真实浏览器自带）
  const sandbox = { window: {}, console: console, setTimeout: setTimeout };
  sandbox.window.FinanceCore = FC;
  sandbox.window.SharedUtils = {
    fetchJSON: async function (url, ms) { return fetchImpl(url, ms); }
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(DIR, '..', 'assets/js/config.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(DIR, '..', 'assets/js/api.js'), 'utf8'), sandbox);
  return { api: sandbox.window.GFT_API, cfg: sandbox.window.GFT_CONFIG };
}

function buildJobs(cfg) {
  const jobs = [], seen = {};
  Object.keys(cfg.yahooQuotes.indexTickers).forEach(function (sym) {
    if (!seen[sym]) { seen[sym] = 1; jobs.push({ symbol: sym, ticker: cfg.yahooQuotes.indexTickers[sym] }); }
  });
  cfg.yahooQuotes.rankStocks.forEach(function (sym) {
    if (!seen[sym]) { seen[sym] = 1; jobs.push({ symbol: sym, ticker: sym }); }
  });
  return jobs;
}

function chartJson(price, prevClose) {
  return { chart: { result: [{ meta: { regularMarketPrice: price, regularMarketTime: 1764000000, chartPreviousClose: prevClose, currency: 'USD', symbol: 'X' } }], error: null } };
}

async function runStubbed() {
  const { api } = makeApi(async function (url) {
    const m = url.match(/chart\/([^?]+)/);
    const sym = m ? decodeURIComponent(m[1]) : '';
    if (sym === 'BAD') throw new Error('HTTP 404');
    if (sym === 'NOPREV') return chartJson(100, null);
    return chartJson(110, 100);
  });
  const r = await api.getYahooQuotes([
    { symbol: 'AAPL', ticker: 'AAPL' },
    { symbol: 'SPX', ticker: '%5EGSPC' },
    { symbol: 'BAD', ticker: 'BAD' },
    { symbol: 'NOPREV', ticker: 'NOPREV' }
  ]);
  eq('桩 quotes ok', r.ok, true);
  eq('桩 quotes source', r.source, 'Yahoo Finance');
  eq('桩 quotes total', r.total, 4);
  eq('桩 quotes fetched 2（失败与无上一收盘省略）', r.fetched, 2);
  near('桩 quotes AAPL 价', r.data.AAPL.price, 110);
  near('桩 quotes AAPL 涨跌 +10%', r.data.AAPL.change, 10);
  near('桩 quotes SPX 涨跌 +10%', r.data.SPX.change, 10);
  eq('桩 quotes BAD 省略', r.data.BAD, undefined);
  eq('桩 quotes 无上一收盘省略', r.data.NOPREV, undefined);
}

async function runLive() {
  const { api, cfg } = makeApi(async function (url) {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  });
  const jobs = buildJobs(cfg);
  eq('实网 jobs 总数 53（17 指数 + 36 精选股）', jobs.length, 53);
  const r = await api.getYahooQuotes(jobs);
  eq('实网 quotes ok', r.ok, true);
  ok('实网取到率 >= 40/53', r.fetched >= 40, { fetched: r.fetched, total: r.total });
  // 注意：data 的键是目录 symbol（深证成指是 SZI，Yahoo 代码 399001.SZ 只是 ticker）
  ['AAPL', '600519.SS', '0700.HK', 'SPX', 'SSE', 'GEM', 'SZI', 'NDX', 'DXY', 'USOIL'].forEach(function (sym) {
    const q = r.data[sym];
    ok('实网 ' + sym + ' 有价且有涨跌', !!q && Number.isFinite(q.price) && Number.isFinite(q.change), q);
    if (q) console.log('  ' + sym + ' = ' + q.price + ' (' + q.change.toFixed(2) + '%)');
  });
  ok('实网 HSTECH 不在 jobs（无可靠 Yahoo 代码，不编造）', !jobs.some(function (j) { return j.symbol === 'HSTECH'; }), null);
  ok('实网 A50 不在 jobs（无可靠 Yahoo 代码，不编造）', !jobs.some(function (j) { return j.symbol === 'A50'; }), null);
}

(async function () {
  if (process.env.LIVE_YAHOO === '1') await runLive();
  else await runStubbed();
  console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
})();
