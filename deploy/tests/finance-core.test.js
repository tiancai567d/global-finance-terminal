/* finance-core.test.js — Node 单元测试（无依赖，无网络）。
 * 用法：node tests/finance-core.test.js
 * 覆盖：换算 / 持仓 / 预警 / 新鲜度 / 备份 JSON 往返 / CSV 往返。
 * 全部用 finance-core.js 的纯函数，不碰 DOM / fetch / localStorage。 */
'use strict';
const FC = require('../assets/shared/js/finance-core.js');

let pass = 0, fail = 0;
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ' => ' + JSON.stringify(actual) + (ok ? '' : ' (期望 ' + JSON.stringify(expected) + ')'));
  ok ? pass++ : fail++;
}
function near(name, actual, expected, eps) {
  const ok = typeof actual === 'number' && Math.abs(actual - expected) < (eps || 1e-6);
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ' => ' + actual + (ok ? '' : ' (期望约 ' + expected + ')'));
  ok ? pass++ : fail++;
}

// 1. 换算（rates 以 USD 为基准：1 USD = 7 CNY = 0.9 EUR = 35 THB）
eq('convert 100 USD->CNY', FC.convertCurrency(100, 'USD', 'CNY', { CNY: 7, EUR: 0.9, THB: 35 }), 700);
near('convert 100 EUR->THB', FC.convertCurrency(100, 'EUR', 'THB', { CNY: 7, EUR: 0.9, THB: 35 }), 100 / 0.9 * 35);
eq('convert 100 USD->USD', FC.convertCurrency(100, 'USD', 'USD', { CNY: 7 }), 100);
eq('convert 未知货币返回 null', FC.convertCurrency(100, 'USD', 'XXX', { CNY: 7 }), null);
eq('convert 金额无效返回 null', FC.convertCurrency('abc', 'USD', 'CNY', { CNY: 7 }), null);

// 2. 持仓
eq('calcHolding 盈利', FC.calcHolding(0.5, 60000, 80000), { value: 40000, costTotal: 30000, pnl: 10000, returnPct: 33.33333333333333 });
eq('calcHolding 亏损', FC.calcHolding(2, 100, 80), { value: 160, costTotal: 200, pnl: -40, returnPct: -20 });
eq('calcHolding 零成本 returnPct null', FC.calcHolding(1, 0, 50), { value: 50, costTotal: 0, pnl: 50, returnPct: null });
eq('calcHolding 无价不估算', FC.calcHolding(1, 100, null), { value: null, costTotal: 100, pnl: null, returnPct: null });

// 3. 预警
eq('checkAlert 上穿触发', FC.checkAlert(100, 100, 'above'), true);
eq('checkAlert 上穿未触发', FC.checkAlert(99, 100, 'above'), false);
eq('checkAlert 下穿触发', FC.checkAlert(50, 50, 'below'), true);
eq('checkAlert 下穿未触发', FC.checkAlert(51, 50, 'below'), false);
eq('checkAlert 无价不触发', FC.checkAlert(null, 100, 'above'), false);

// 4. 新鲜度
const now = new Date();
eq('freshness fx 现在=日更', FC.freshnessLabel('fx', now), '日更');
eq('freshness fx 40小时前=过期', FC.freshnessLabel('fx', new Date(now - 40 * 3600 * 1000)), '过期');
eq('freshness crypto 现在=近实时', FC.freshnessLabel('crypto', now), '近实时');
eq('freshness crypto 6分钟前=过期', FC.freshnessLabel('crypto', new Date(now - 6 * 60 * 1000)), '过期');
eq('freshness metal 11分钟前=过期', FC.freshnessLabel('metal', new Date(now - 11 * 60 * 1000)), '过期');
eq('freshness tv=以 TradingView 为准', FC.freshnessLabel('tv', now), '实时/延迟以 TradingView 为准');
eq('isStale crypto 6分钟前', FC.isStale(new Date(now - 6 * 60 * 1000), 5 * 60 * 1000), true);
eq('isStale crypto 现在', FC.isStale(now, 5 * 60 * 1000), false);

// 5. 备份 JSON 往返
// v2（2026-11-24）：备份默认 version 2，自选为对象数组，预警带 status。
// v1 备份仍可导入（见 finance-core-v3.test.js 的迁移测试）。
const backup = FC.buildBackup({
  watchlist: ['bitcoin', 'gold'],
  holdings: [{ id: 1, symbol: 'bitcoin', qty: 0.5, cost: 60000 }],
  alerts: [{ id: 2, symbol: 'bitcoin', target: 100000, direction: 'above', done: false }],
  settings: { baseCurrency: 'USD', autoRefresh: true }
});
eq('buildBackup version 2', backup.version, 2);
const parsed = FC.parseBackup(JSON.stringify(backup));
eq('parseBackup 往返 ok', parsed.ok, true);
eq('parseBackup 往返自选', parsed.data.watchlist.map(function (w) { return w.symbol; }), ['bitcoin', 'gold']);
eq('parseBackup 往返持仓', parsed.data.holdings, [{ id: 1, symbol: 'bitcoin', qty: 0.5, cost: 60000 }]);
eq('parseBackup 往返预警状态', parsed.data.alerts[0].status, 'active');
eq('parseBackup 坏 JSON 拒绝', FC.parseBackup('{不是json').ok, false);
eq('parseBackup 错 version 拒绝', FC.parseBackup(JSON.stringify({ ...backup, version: 3 })).ok, false);
eq('parseBackup 错 app 拒绝', FC.parseBackup(JSON.stringify({ ...backup, app: 'other' })).ok, false);

// 6. CSV 往返
const csvH = FC.holdingsToCSV([{ symbol: 'bitcoin', qty: 0.5, cost: 60000 }, { symbol: 'ethereum', qty: 2, cost: 3000 }]);
const backH = FC.holdingsFromCSV(csvH);
eq('holdings CSV 往返 ok', backH.ok, true);
eq('holdings CSV 往返数量', backH.holdings.map(h => [h.symbol, h.qty, h.cost]), [['bitcoin', 0.5, 60000], ['ethereum', 2, 3000]]);
eq('holdings CSV 坏表头拒绝', FC.holdingsFromCSV('a,b,c\nbitcoin,1,2').ok, false);
const csvW = FC.watchlistToCSV(['bitcoin', 'gold']);
eq('watchlist CSV 往返 symbols', FC.watchlistFromCSV(csvW).watchlist.map(function (w) { return w.symbol; }), ['bitcoin', 'gold']);
eq('watchlist CSV 往返 ok', FC.watchlistFromCSV(csvW).ok, true);
eq('watchlist CSV 坏表头拒绝', FC.watchlistFromCSV('x\nbitcoin').ok, false);

console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
