/* converter-entry.test.js — v3.5.1-fix2 兑换区入口回归测试（无真实浏览器）。
 * 用法：node tests/converter-entry.test.js
 * 背景：用户反馈“每次进入兑换区都显示数据已过期要重新刷新，刷新前什么都不显示”。
 * 根因（见 CHECK.md §31）：
 *  A. 入口不读缓存：init 只调 refreshAll()，缓存 gft.fx-cache.v1 只在网络失败后
 *     才回落使用；刷新完成前兑换区只有“加载汇率中…”，无数字。
 *  B. Frankfurter asOf 取 rates 日期 00:00（比 ECB 实际发布时间 16:00 CET 早约
 *     16 小时）：刚取回的日更价每天下午/周末即被判过期（36h 阈值）。
 *  C. 默认到账货币 CNY 在选项生成前设 value 不生效，永远落到列表首项 USD。
 * Part 1（vm + 真实 finance-core.js / api.js）：Frankfurter asOf、过期判定矩阵。
 * Part 2（jsdom + 真实 app.js）：进入即显缓存、默认 USD→CNY、40h 缓存提示过期、
 *   8 天缓存提示较旧、无缓存时仍显示加载中、点手动刷新后更新为新价。
 * jsdom 未安装时 Part 2 跳过并明示（安装：npm install jsdom --prefix /tmp/gft-conv-repro）。 */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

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

const DIR = __dirname;
const FC = require('../assets/shared/js/finance-core.js');
const catalog = require('../assets/shared/data/symbols.json');

const realNow = Date.now;
function mockNow(ms) { Date.now = function () { return ms; }; }
function restoreNow() { Date.now = realNow; }

/* ---- Part 1：Frankfurter asOf 与过期判定（vm + 桩 fetch）---- */
function makeApi(fetchImpl) {
  const sandbox = { window: {}, console: console };
  sandbox.window.FinanceCore = FC;
  sandbox.window.SharedUtils = { fetchJSON: async function (url, ms) { return fetchImpl(url, ms); } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(DIR, '..', 'assets/js/config.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(DIR, '..', 'assets/js/api.js'), 'utf8'), sandbox);
  return sandbox.window.GFT_API;
}

async function part1() {
  console.log('--- Part 1：Frankfurter asOf 与过期判定 ---');
  // 周日 2026-11-29 10:00 CST（= 02:00 UTC）：Frankfurter 最新日期为上周五 2026-11-27
  const SUNDAY_10_CST = Date.parse('2026-11-29T02:00:00Z');
  const api = makeApi(async function (url) {
    if (url.indexOf('yahoo') >= 0) throw new Error('Yahoo 429');
    if (url.indexOf('frankfurter') >= 0) return { amount: 1, base: 'USD', date: '2026-11-27', rates: { CNY: 6.6544, THB: 33.9 } };
    if (url.indexOf('er-api') >= 0) return { result: 'success', rates: { CNY: 6.65 }, time_last_update_utc: 'Sat, 28 Nov 2026 00:02:31 +0000' };
    throw new Error('未知 URL ' + url);
  });
  const res = await api.getFxRates('USD');
  eq('Frankfurter 回落 kind fx', res.kind, 'fx');
  eq('Frankfurter asOf 取当天 16:00 CET（= 15:00 UTC）', new Date(res.sourceUpdatedAt).toISOString(), '2026-11-27T15:00:00.000Z');
  mockNow(SUNDAY_10_CST);
  try {
    ok('周五日更价在周日上午未判过期（距发布约 35h）', FC.isStale(res.sourceUpdatedAt, FC.STALE_THRESHOLDS_MS.fx) === false);
    ok('旧 asOf（周五 00:00）同样本会被判过期', FC.isStale(new Date('2026-11-27T00:00:00Z'), FC.STALE_THRESHOLDS_MS.fx) === true);
    eq('freshnessLabel 日更价为日更', FC.freshnessLabel('fx', res.sourceUpdatedAt), '日更');
    // 缓存年龄矩阵（以 mocked now 为准）
    eq('1 小时前缓存不过期', FC.isStale(new Date(SUNDAY_10_CST - 1 * 3600 * 1000), FC.STALE_THRESHOLDS_MS.fx), false);
    eq('10 小时前缓存不过期', FC.isStale(new Date(SUNDAY_10_CST - 10 * 3600 * 1000), FC.STALE_THRESHOLDS_MS.fx), false);
    eq('40 小时前缓存过期', FC.isStale(new Date(SUNDAY_10_CST - 40 * 3600 * 1000), FC.STALE_THRESHOLDS_MS.fx), true);
    ok('8 天前缓存提示较旧', FC.offlineCacheStatus(SUNDAY_10_CST - 8 * 24 * 3600 * 1000, SUNDAY_10_CST).old === true);
    ok('6 天前缓存不算旧', FC.offlineCacheStatus(SUNDAY_10_CST - 6 * 24 * 3600 * 1000, SUNDAY_10_CST).old === false);
  } finally { restoreNow(); }
}

/* ---- Part 2：jsdom 端到端（真实 app.js）---- */
function loadJsdom() {
  const candidates = ['jsdom', '/tmp/gft-conv-repro/node_modules/jsdom', path.join(DIR, '..', 'node_modules', 'jsdom')];
  for (let i = 0; i < candidates.length; i++) {
    try { return require(candidates[i]).JSDOM; } catch (e) { /* 试下一个 */ }
  }
  return null;
}
function inlineHtml() {
  let html = fs.readFileSync(path.join(DIR, '..', 'index.html'), 'utf8');
  const files = {
    'assets/shared/js/utils.js': path.join(DIR, '../assets/shared/js/utils.js'),
    'assets/shared/js/finance-core.js': path.join(DIR, '../assets/shared/js/finance-core.js'),
    'assets/js/config.js': path.join(DIR, '..', 'assets/js/config.js'),
    'assets/js/api.js': path.join(DIR, '..', 'assets/js/api.js'),
    'assets/js/charts.js': path.join(DIR, '..', 'assets/js/charts.js'),
    'assets/js/app.js': path.join(DIR, '..', 'assets/js/app.js')
  };
  Object.keys(files).forEach(function (src) {
    html = html.replace('<script src="' + src + '"></script>', '<script>\n' + fs.readFileSync(files[src], 'utf8') + '\n</script>');
  });
  return html;
}
function seedCache(win, opts) {
  const now = Date.now();
  const cache = {
    fx: {
      rates: { CNY: 6.6544, THB: 33.9, HKD: 7.83, JPY: 159.5, EUR: 0.914, GBP: 0.763, USD: 1 },
      kind: 'fx', source: 'Frankfurter / ECB',
      sourceUpdatedAt: new Date(now - (opts.sourceAgeH || 10) * 3600 * 1000).toISOString(),
      pairChanges: {}, savedAt: now - (opts.savedAgeH || 1) * 3600 * 1000
    },
    crypto: { data: { bitcoin: { usd: 59000, usd_24h_change: 1.2 } }, source: 'CoinGecko', savedAt: now - (opts.savedAgeH || 1) * 3600 * 1000 }
  };
  win.localStorage.setItem('gft.fx-cache.v1', JSON.stringify(cache));
}
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function part2(JSDOM) {
  console.log('--- Part 2：jsdom 端到端（真实 app.js）---');
  const html = inlineHtml();

  function buildDom(fetchImpl, seedOpts) {
    return new JSDOM(html, {
      url: 'http://localhost:8000/global-finance-terminal/index.html',
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      beforeParse: function (win) {
        win.fetch = fetchImpl;
        if (seedOpts) seedCache(win, seedOpts);
      }
    });
  }
  function catalogFetch(url) {
    if (String(url).indexOf('symbols.json') >= 0) return { ok: true, json: async function () { return catalog; } };
    return null;
  }
  // 网络很慢后失败：取价 1.2s 后才报错，复现“刷新完成前”的窗口
  function slowFailFetch(url) {
    const hit = catalogFetch(url);
    if (hit) return hit;
    return sleep(1200).then(function () { throw new Error('network down'); });
  }

  // 1. 有 1 小时前缓存（源 10 小时前，未过期）：进入 300ms 即显示缓存换算，默认 USD→CNY
  let dom = buildDom(slowFailFetch, { savedAgeH: 1, sourceAgeH: 10 });
  let win = dom.window;
  await sleep(300);
  let t = win.document.getElementById('fx-result').textContent;
  ok('进入 300ms 即显示缓存换算 665.44', t.indexOf('665.44') >= 0, t);
  ok('进入即标离线缓存汇率', t.indexOf('离线缓存汇率') >= 0, t);
  ok('未过期缓存不提示过期', t.indexOf('数据已过期') < 0, t);
  eq('默认从货币 USD', win.document.getElementById('fx-from').value, 'USD');
  eq('默认到货币 CNY（不是列表首项 USD）', win.document.getElementById('fx-to').value, 'CNY');
  await sleep(2500); // 等 refreshAll 走完失败→缓存回落
  t = win.document.getElementById('fx-result').textContent;
  ok('网络失败后仍显示缓存数字', t.indexOf('665.44') >= 0, t);
  win.close();

  // 2. 缓存源 40 小时前（真过期）：进入仍显示数字，但提示重新刷新
  dom = buildDom(slowFailFetch, { savedAgeH: 1, sourceAgeH: 40 });
  win = dom.window;
  await sleep(300);
  t = win.document.getElementById('fx-result').textContent;
  ok('40h 缓存进入仍显示数字', t.indexOf('665.44') >= 0, t);
  ok('40h 缓存提示数据已过期请手动刷新', t.indexOf('数据已过期，请点手动刷新') >= 0, t);
  win.close();

  // 3. 缓存 8 天前：提示缓存较旧（8 天前）
  dom = buildDom(slowFailFetch, { savedAgeH: 8 * 24, sourceAgeH: 8 * 24 });
  win = dom.window;
  await sleep(300);
  t = win.document.getElementById('fx-result').textContent;
  ok('8 天缓存提示缓存较旧（8 天前）', t.indexOf('缓存较旧（8 天前）') >= 0, t);
  ok('8 天缓存仍显示数字', t.indexOf('665.44') >= 0, t);
  win.close();

  // 4. 无缓存：进入仍显示加载中，不提前报“暂无缓存汇率”
  dom = buildDom(slowFailFetch, null);
  win = dom.window;
  await sleep(300);
  t = win.document.getElementById('fx-result').textContent;
  eq('无缓存时进入显示加载汇率中', t, '加载汇率中…');
  win.close();

  // 5. 点手动刷新：网络成功 → 更新为新价并标刷新后更新，不再是离线缓存
  const okFetch = async function (url) {
    const hit = catalogFetch(url);
    if (hit) return hit;
    const u = String(url);
    const nowSec = Math.floor(Date.now() / 1000);
    if (u.indexOf('query1.finance.yahoo.com') >= 0) {
      // 取价故意慢 600ms：300ms 快照时后台刷新尚未完成，应仍显示旧缓存
      await sleep(600);
      const price = decodeURIComponent(u).indexOf('USDCNY=X') >= 0 ? 6.60 : 100;
      return { ok: true, json: async function () { return { chart: { result: [{ meta: { regularMarketPrice: price, regularMarketTime: nowSec, chartPreviousClose: price * 0.99, currency: 'USD', symbol: 'X' } }], error: null } }; } };
    }
    if (u.indexOf('frankfurter') >= 0) return { ok: true, json: async function () { return { amount: 1, base: 'USD', date: new Date().toISOString().slice(0, 10), rates: { CNY: 6.61, THB: 33.8, ZAR: 17.5 } }; } };
    if (u.indexOf('er-api') >= 0) return { ok: true, json: async function () { return { result: 'success', rates: { CNY: 6.61 }, time_last_update_utc: new Date().toUTCString() }; } };
    if (u.indexOf('api.coingecko.com/api/v3/simple/price') >= 0) {
      const data = {};
      ['bitcoin', 'ethereum', 'solana', 'binancecoin', 'ripple', 'dogecoin', 'cardano', 'chainlink', 'avalanche', 'polkadot', 'litecoin', 'tron'].forEach(function (id) { data[id] = { usd: 60000, usd_24h_change: 2 }; });
      return { ok: true, json: async function () { return data; } };
    }
    if (u.indexOf('api.coingecko.com/api/v3/coins/markets') >= 0) {
      return { ok: true, json: async function () { return [{ id: 'bitcoin', name: 'Bitcoin', current_price: 60000, price_change_percentage_24h: 2 }]; } };
    }
    if (u.indexOf('api.gold-api.com') >= 0) return { ok: true, json: async function () { return { price: 3650, currency: 'USD', timestamp: nowSec }; } };
    throw new Error('未知 URL ' + u);
  };
  dom = buildDom(okFetch, { savedAgeH: 1, sourceAgeH: 10 });
  win = dom.window;
  await sleep(300);
  t = win.document.getElementById('fx-result').textContent;
  ok('刷新前先显示旧缓存 665.44', t.indexOf('665.44') >= 0, t);
  win.document.getElementById('refresh-btn').click();
  await sleep(1500);
  t = win.document.getElementById('fx-result').textContent;
  ok('点手动刷新后更新为新价 660.00', t.indexOf('660.00') >= 0, t);
  ok('刷新后状态为刷新后更新', t.indexOf('刷新后更新') >= 0, t);
  ok('刷新后不再是离线缓存', t.indexOf('离线缓存') < 0, t);
  win.close();
}

(async function () {
  await part1();
  const JSDOM = loadJsdom();
  if (!JSDOM) {
    console.log('SKIP Part 2：未找到 jsdom（安装：npm install jsdom --prefix /tmp/gft-conv-repro），只跑了 Part 1');
  } else {
    await part2(JSDOM);
  }
  console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL 异常 ' + (e && e.stack || e)); process.exit(1); });
