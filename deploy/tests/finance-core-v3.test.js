/* finance-core-v3.test.js — v3 单元测试（无依赖，无网络）。
 * 用法：node tests/finance-core-v3.test.js
 * 覆盖：目录搜索（各市场 ≥2 组）、排序、v1→v2 迁移、符号映射、
 * 预警状态统一、合并去重导入（含重复导入 imported=0 回归项）。
 * 全部用 finance-core.js 的纯函数，不碰 DOM / fetch / localStorage。 */
'use strict';
const FC = require('../assets/shared/js/finance-core.js');
const CATALOG = require('../assets/shared/data/symbols.json');

let pass = 0, fail = 0;
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ' => ' + JSON.stringify(actual) + (ok ? '' : ' (期望 ' + JSON.stringify(expected) + ')'));
  ok ? pass++ : fail++;
}
function has(name, arr, sym) {
  const ok = Array.isArray(arr) && arr.some(function (x) { return (x.symbol || x) === sym; });
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ' => ' + (ok ? '含 ' + sym : '不含 ' + sym + '，实际 ' + JSON.stringify((arr || []).slice(0, 5).map(function (x) { return x.symbol || x; }))));
  ok ? pass++ : fail++;
}

// 0. 目录规模（v3.4：258 条；v3.5.2：+SpaceX SPCX、Anthropic ANT、SK海力士 SKHY、Bending Spoons BSP → 262 条）
eq('目录总数 262', CATALOG.length, 262);
eq('目录指数 17+创业板指+恒生科技=19', CATALOG.filter(function (x) { return x.assetClass === 'index'; }).length, 19);
eq('目录外汇 15', CATALOG.filter(function (x) { return x.assetClass === 'fx'; }).length, 15);
eq('目录美股 64', CATALOG.filter(function (x) { return x.assetClass === 'us-stock'; }).length, 64);
eq('目录A股 100', CATALOG.filter(function (x) { return x.assetClass === 'cn-stock'; }).length, 100);
eq('目录港股 50', CATALOG.filter(function (x) { return x.assetClass === 'hk-stock'; }).length, 50);
eq('目录加密 12', CATALOG.filter(function (x) { return x.assetClass === 'crypto'; }).length, 12);
eq('目录贵金属 2', CATALOG.filter(function (x) { return x.assetClass === 'metal'; }).length, 2);
eq('目录中文名都有拼音', CATALOG.filter(function (x) { return x.nameZh && !x.nameZh.match(/^[\x00-\x7F]*$/) && !x.pinyin; }).length, 0);
eq('目录无价格字段', CATALOG.some(function (x) { return 'price' in x; }), false);
eq('目录 symbol 唯一', new Set(CATALOG.map(function (x) { return x.symbol; })).size, 262);

// 1. 搜索：中国股票（代码 / 中文名 / 拼音全拼 / 拼音首字母 / 交易所）
has('搜索CN 代码 600519', FC.searchCatalog(CATALOG, '600519'), '600519.SS');
has('搜索CN 中文名 贵州茅台', FC.searchCatalog(CATALOG, '贵州茅台'), '600519.SS');
has('搜索CN 拼音全拼 guizhoumaotai', FC.searchCatalog(CATALOG, 'guizhoumaotai'), '600519.SS');
has('搜索CN 拼音首字母 gzmt', FC.searchCatalog(CATALOG, 'gzmt'), '600519.SS');
has('搜索CN 交易所 上交所', FC.searchCatalog(CATALOG, '上交所'), '600519.SS');
has('搜索CN 宁德时代 ningdeshidai', FC.searchCatalog(CATALOG, 'ningdeshidai'), '300750.SZ');
has('搜索CN 比亚迪 byd', FC.searchCatalog(CATALOG, 'byd'), '002594.SZ');

// 2. 搜索：香港股票（代码 0700.HK 或 0700 / 中文名 / 英文名）
has('搜索HK 代码 0700.HK', FC.searchCatalog(CATALOG, '0700.HK'), '0700.HK');
has('搜索HK 代码 0700', FC.searchCatalog(CATALOG, '0700'), '0700.HK');
has('搜索HK 中文名 腾讯控股', FC.searchCatalog(CATALOG, '腾讯控股'), '0700.HK');
has('搜索HK 英文名 Tencent', FC.searchCatalog(CATALOG, 'Tencent'), '0700.HK');
has('搜索HK 英文名 Alibaba', FC.searchCatalog(CATALOG, 'Alibaba'), '9988.HK');

// 3. 搜索：美股（代码 / 公司英文名 / 中文别名）
has('搜索US 代码 AAPL', FC.searchCatalog(CATALOG, 'AAPL'), 'AAPL');
has('搜索US 英文名 Apple', FC.searchCatalog(CATALOG, 'Apple'), 'AAPL');
has('搜索US 中文别名 苹果', FC.searchCatalog(CATALOG, '苹果'), 'AAPL');
has('搜索US 代码 NVDA', FC.searchCatalog(CATALOG, 'NVDA'), 'NVDA');
has('搜索US SpaceX spacex', FC.searchCatalog(CATALOG, 'spacex'), 'SPCX');
has('搜索US SpaceX 代码 SPCX', FC.searchCatalog(CATALOG, 'SPCX'), 'SPCX');
has('搜索US SpaceX 中文名 太空探索', FC.searchCatalog(CATALOG, '太空探索'), 'SPCX');
has('搜索US SpaceX 拼音 tai kong', FC.searchCatalog(CATALOG, 'tai kong'), 'SPCX');
has('搜索US Anthropic ant', FC.searchCatalog(CATALOG, 'ant'), 'ANT');
has('搜索US SK海力士 代码 SKHY', FC.searchCatalog(CATALOG, 'SKHY'), 'SKHY');
has('搜索US SK海力士 拼音 hailishi', FC.searchCatalog(CATALOG, 'hailishi'), 'SKHY');
has('搜索US Bending Spoons 代码 BSP', FC.searchCatalog(CATALOG, 'BSP'), 'BSP');
has('搜索US Bending Spoons 英文 bending', FC.searchCatalog(CATALOG, 'bending'), 'BSP');

// 4. 搜索：其余分类 + 边界
has('搜索指数 标普500', FC.searchCatalog(CATALOG, '标普500'), 'SPX');
has('搜索外汇 USD/CNY', FC.searchCatalog(CATALOG, 'USD/CNY'), 'USD/CNY');
has('搜索加密 BTC', FC.searchCatalog(CATALOG, 'BTC'), 'bitcoin');
has('搜索贵金属 黄金', FC.searchCatalog(CATALOG, '黄金'), 'gold');
eq('搜索无结果为空数组', FC.searchCatalog(CATALOG, '不存在的股票xyz'), []);
eq('搜索空 query 返回全部', FC.searchCatalog(CATALOG, '').length, 262);

// 5. 排序
const rows = [
  { symbol: 'a', nameZh: '乙', price: 10, change: 1 },
  { symbol: 'b', nameZh: '甲', price: 30, change: -2 },
  { symbol: 'c', nameZh: '丙', price: null, change: null }
];
eq('排序 change 降序', FC.sortProducts(rows, 'change').map(function (r) { return r.symbol; }), ['a', 'b', 'c']);
eq('排序 price 降序缺失最后', FC.sortProducts(rows, 'price').map(function (r) { return r.symbol; }), ['b', 'a', 'c']);
// 中文名按拼音序：丙(bing) < 甲(jia) < 乙(yi)
eq('排序 name 升序', FC.sortProducts(rows, 'name').map(function (r) { return r.symbol; }), ['c', 'b', 'a']);
eq('排序不改原数组', rows[0].symbol, 'a');

// 6. v1 → v2 迁移
const v1 = {
  version: 1, exportedAt: '2026-11-24T00:00:00.000Z', app: 'global-finance-terminal',
  watchlist: ['bitcoin', 'gold', 'fx-usd-cny'],
  holdings: [{ id: 1, symbol: 'BTC-USD', qty: 1, cost: 65000 }],
  alerts: [
    { id: 2, symbol: 'BTC-USD', target: 70000, direction: 'above', done: false },
    { id: 3, symbol: 'BTC-USD', target: 50000, direction: 'below', done: true },
    { id: 4, symbol: 'ETH-USD', target: 2000, direction: 'above', active: false }
  ],
  settings: { baseCurrency: 'USD', autoRefresh: true }
};
const mig = FC.migrateBackupV1toV2(v1);
eq('迁移 v1 ok', mig.ok, true);
eq('迁移 version 2', mig.data.version, 2);
eq('迁移自选为对象', mig.data.watchlist.map(function (w) { return w.symbol; }), ['bitcoin', 'gold', 'USD/CNY']);
eq('迁移自选分类', mig.data.watchlist.map(function (w) { return w.category; }), ['crypto', 'metal', 'fx']);
eq('迁移持仓符号映射', mig.data.holdings[0].symbol, 'bitcoin');
eq('迁移持仓数量成本不变', [mig.data.holdings[0].qty, mig.data.holdings[0].cost], [1, 65000]);
eq('迁移预警 done=false→active', mig.data.alerts[0].status, 'active');
eq('迁移预警 done=true→triggered', mig.data.alerts[1].status, 'triggered');
eq('迁移预警 active=false→paused', mig.data.alerts[2].status, 'paused');
eq('迁移设置补默认值', mig.data.settings.productSort, 'change');
eq('迁移坏备份拒绝', FC.migrateBackupV1toV2({ version: 2 }).ok, false);
eq('parseBackup 接受 v1', FC.parseBackup(JSON.stringify(v1)).ok, true);
eq('parseBackup v1 自选对象化', FC.parseBackup(JSON.stringify(v1)).data.watchlist[0].symbol, 'bitcoin');

// 7. 符号映射
eq('映射 BTC-USD→bitcoin', FC.normalizeSymbol('BTC-USD'), 'bitcoin');
eq('映射 ETH-USD→ethereum', FC.normalizeSymbol('ETH-USD'), 'ethereum');
eq('映射 SOLUSD→solana', FC.normalizeSymbol('SOLUSD'), 'solana');
eq('映射 XRP-USD→ripple', FC.normalizeSymbol('XRP-USD'), 'ripple');
eq('映射 XAUUSD→gold', FC.normalizeSymbol('XAUUSD'), 'gold');
eq('映射 USDCNY→USD/CNY', FC.normalizeSymbol('USDCNY'), 'USD/CNY');
eq('映射 bitcoin→BTC-USD', FC.normalizeSymbol('bitcoin', 'space'), 'BTC-USD');
eq('映射 gold→XAUUSD', FC.normalizeSymbol('gold', 'space'), 'XAUUSD');
eq('映射未在表里原样保留', FC.normalizeSymbol('600519.SS'), '600519.SS');
eq('映射未知原样保留', FC.normalizeSymbol('XYZ123'), 'XYZ123');

// 8. 预警状态统一
eq('状态 done=true→triggered', FC.alertStatusFromLegacy({ done: true }), 'triggered');
eq('状态 active=false→paused', FC.alertStatusFromLegacy({ active: false }), 'paused');
eq('状态 status=paused 保留', FC.alertStatusFromLegacy({ status: 'paused' }), 'paused');
eq('状态 无字段→active', FC.alertStatusFromLegacy({}), 'active');
eq('状态 done=false+active=true→active', FC.alertStatusFromLegacy({ done: false, active: true }), 'active');

// 9. 合并去重导入（回归项：重复导入同一份备份 imported 应为 0）
const empty = { watchlist: [], holdings: [], alerts: [] };
const incoming = {
  watchlist: [{ symbol: 'bitcoin', category: 'crypto', favorite: false, order: 0 }],
  holdings: [{ id: 1, symbol: 'bitcoin', qty: 1, cost: 65000 }],
  alerts: [{ id: 2, symbol: 'bitcoin', target: 70000, direction: 'above', status: 'active', done: false }]
};
const first = FC.mergeBackup(empty, incoming);
eq('首次导入自选 1', first.imported.watchlist, 1);
eq('首次导入持仓 1', first.imported.holdings, 1);
eq('首次导入预警 1', first.imported.alerts, 1);
const second = FC.mergeBackup(first.merged, incoming);
eq('重复导入自选 0（回归）', second.imported.watchlist, 0);
eq('重复导入持仓 0（回归）', second.imported.holdings, 0);
eq('重复导入预警 0（回归）', second.imported.alerts, 0);
eq('重复导入跳过自选 1', second.skipped.watchlist, 1);
eq('重复导入后自选仍 1 条', second.merged.watchlist.length, 1);
const third = FC.mergeBackup(first.merged, {
  watchlist: [{ symbol: 'gold', category: 'metal', favorite: false, order: 1 }],
  holdings: [{ id: 9, symbol: 'bitcoin', qty: 0.5, cost: 60000 }],
  alerts: []
});
eq('新增不同持仓可导入', third.imported.holdings, 1);
eq('新增自选可导入', third.imported.watchlist, 1);
eq('合并后持仓 2 条', third.merged.holdings.length, 2);

// 10. v3.1：Yahoo chart 解析（纯函数）
function yahooJson(price, time, prevClose) {
  return { chart: { result: [{ meta: { regularMarketPrice: price, regularMarketTime: time, chartPreviousClose: prevClose, currency: 'CNY', symbol: 'USDCNY=X' } }], error: null } };
}
var y1 = FC.parseYahooChart(yahooJson(6.6647, 1764000000, 6.65));
eq('Yahoo 解析价格', y1 && y1.price, 6.6647);
eq('Yahoo 解析时间', y1 && y1.time.toISOString(), new Date(1764000000 * 1000).toISOString());
eq('Yahoo 解析 prevClose', y1 && y1.prevClose, 6.65);
eq('Yahoo 空结果 null', FC.parseYahooChart({ chart: { result: [], error: null } }), null);
eq('Yahoo 无 meta null', FC.parseYahooChart({ chart: { result: [{}], error: null } }), null);
eq('Yahoo 价格非数字 null', FC.parseYahooChart(yahooJson('bad', 1764000000, 6.65)), null);
eq('Yahoo 无时间 null', FC.parseYahooChart({ chart: { result: [{ meta: { regularMarketPrice: 6.66, chartPreviousClose: 6.65 } }], error: null } }), null);
eq('Yahoo 无 prevClose 可解析', (FC.parseYahooChart({ chart: { result: [{ meta: { regularMarketPrice: 6.66, regularMarketTime: 1764000000 } }], error: null } }) || {}).prevClose, null);

// 11. v3.1：Yahoo 拼 USD 基准汇率表（纯函数）
function yahooResults() {
  var t = new Date(1764000000 * 1000);
  return {
    'USD/CNY': { price: 6.6647, time: t, prevClose: 6.65 },
    'USD/THB': { price: 34.0, time: t, prevClose: null },
    'USD/HKD': { price: 7.8, time: t, prevClose: 7.8 },
    'EUR/USD': { price: 1.09, time: t, prevClose: 1.08 },
    'GBP/USD': { price: 1.27, time: t, prevClose: 1.26 },
    'USD/JPY': { price: 150.0, time: t, prevClose: 149.0 },
    'USD/SGD': { price: 1.35, time: t, prevClose: null },
    'AUD/USD': { price: 0.65, time: t, prevClose: null },
    'USD/CAD': { price: 1.43, time: t, prevClose: null },
    'USD/KRW': { price: 1400, time: t, prevClose: null },
    'USD/MYR': { price: 4.12, time: t, prevClose: 4.1 },
    'USD/IDR': { price: 16000, time: t, prevClose: null },
    'USD/PHP': { price: 58, time: t, prevClose: null },
    'USD/INR': { price: 88, time: t, prevClose: null }
  };
}
var yr = FC.yahooRatesFromResults(yahooResults());
eq('Yahoo 拼表 CNY', yr && yr.rates.CNY, 6.6647);
eq('Yahoo 拼表 THB', yr && yr.rates.THB, 34.0);
eq('Yahoo 拼表 EUR 取倒数', yr && Math.round(yr.rates.EUR * 10000) / 10000, Math.round((1 / 1.09) * 10000) / 10000);
eq('Yahoo 拼表 GBP 取倒数', yr && Math.round(yr.rates.GBP * 10000) / 10000, Math.round((1 / 1.27) * 10000) / 10000);
eq('Yahoo 拼表 JPY', yr && yr.rates.JPY, 150.0);
eq('Yahoo 拼表 KRW', yr && yr.rates.KRW, 1400);
eq('Yahoo 拼表 sourceUpdatedAt', yr && yr.sourceUpdatedAt.toISOString(), new Date(1764000000 * 1000).toISOString());
eq('Yahoo 拼表 CNY 涨跌', yr && Math.round(yr.pairChanges['USD/CNY'] * 10000) / 10000, Math.round(((6.6647 - 6.65) / 6.65 * 100) * 10000) / 10000);
eq('Yahoo 拼表无 prevClose 涨跌 null', yr && yr.pairChanges['USD/THB'], null);
eq('Yahoo 拼表 covered 14 对', yr && yr.covered.length, 14);
eq('Yahoo 拼表 MYR', yr && yr.rates.MYR, 4.12);
eq('Yahoo 拼表 missing 0 对', yr && yr.missing.length, 0);
var yrMissingCore = yahooResults(); delete yrMissingCore['USD/CNY'];
eq('Yahoo 缺核心对返回 null', FC.yahooRatesFromResults(yrMissingCore), null);
var yrMissingOpt = yahooResults(); delete yrMissingOpt['USD/KRW'];
var yr2 = FC.yahooRatesFromResults(yrMissingOpt);
eq('Yahoo 缺可选对仍成功', yr2 !== null, true);
eq('Yahoo 缺可选对 missing 含 KRW', yr2 && yr2.missing, ['USD/KRW']);
eq('Yahoo 缺可选对 CNY 仍在', yr2 && yr2.rates.CNY, 6.6647);
eq('Yahoo 空输入 null', FC.yahooRatesFromResults(null), null);

// 12. v3.1：intraday 新鲜度（按源更新时间算，36 小时过期）
eq('intraday 现在=刷新后更新', FC.freshnessLabel('intraday', new Date()), '刷新后更新');
eq('intraday 1 小时前=刷新后更新', FC.freshnessLabel('intraday', new Date(Date.now() - 60 * 60 * 1000)), '刷新后更新');
eq('intraday 40 小时前=过期', FC.freshnessLabel('intraday', new Date(Date.now() - 40 * 60 * 60 * 1000)), '过期');
eq('intraday 周末容忍 30 小时前=刷新后更新', FC.freshnessLabel('intraday', new Date(Date.now() - 30 * 60 * 60 * 1000)), '刷新后更新');
eq('intraday 无时间=过期', FC.freshnessLabel('intraday', null), '过期');
eq('intraday 阈值 36 小时', FC.staleThresholdMs('intraday'), 36 * 60 * 60 * 1000);
eq('fx 仍为日更', FC.freshnessLabel('fx', new Date()), '日更');

// 13. v3.2：排行榜只显示中文名（不显示英文代码/缩写）
eq('中文名 比特币', FC.chineseDisplayName('Bitcoin', '比特币'), '比特币');
eq('中文名 以太坊', FC.chineseDisplayName('Ethereum', '以太坊'), '以太坊');
eq('中文名 索拉纳', FC.chineseDisplayName('Solana', '索拉纳'), '索拉纳');
eq('中文名 贵州茅台', FC.chineseDisplayName('Kweichow Moutai', '贵州茅台'), '贵州茅台');
eq('中文名 腾讯控股', FC.chineseDisplayName('Tencent Holdings', '腾讯控股'), '腾讯控股');
eq('中文名 阿里巴巴去末尾代码', FC.chineseDisplayName('阿里巴巴 BABA', null), '阿里巴巴');
eq('中文名 布伦特原油去括号', FC.chineseDisplayName('布伦特原油 ETF (BNO)', '布伦特原油 ETF (BNO)'), '布伦特原油');
eq('中文名 美元指数去括号ETF', FC.chineseDisplayName('美元指数ETF (UUP)', null), '美元指数');
eq('中文名 无中文名不编造', FC.chineseDisplayName('Dogecoin', null), 'Dogecoin');
eq('中文名 德国DAX 不变', FC.chineseDisplayName('德国DAX', '德国DAX'), '德国DAX');
eq('中文名 万科A 不变', FC.chineseDisplayName('万科A', '万科A'), '万科A');
eq('中文名 空名为空', FC.chineseDisplayName(null, null), '');

// 14. v3.4：全分类拼音模糊搜索（代码/中文名/拼音/英文名/交易所，查询去空格、支持部分输入）
// 抽查（任务指定）：pingguo→苹果、tengxun→腾讯、maotai→贵州茅台、bitcoin→比特币、0700→腾讯控股
has('搜索拼音 pingguo→苹果', FC.searchCatalog(CATALOG, 'pingguo'), 'AAPL');
has('搜索拼音 tengxun→腾讯控股', FC.searchCatalog(CATALOG, 'tengxun'), '0700.HK');
has('搜索拼音 maotai→贵州茅台', FC.searchCatalog(CATALOG, 'maotai'), '600519.SS');
has('搜索英文 bitcoin→比特币', FC.searchCatalog(CATALOG, 'bitcoin'), 'bitcoin');
has('搜索代码 0700→腾讯控股', FC.searchCatalog(CATALOG, '0700'), '0700.HK');
has('搜索拼音首字母 pg→苹果', FC.searchCatalog(CATALOG, 'pg'), 'AAPL');
has('搜索拼音首字母 tx→腾讯控股', FC.searchCatalog(CATALOG, 'tx'), '0700.HK');
has('搜索拼音带空格 ping guo→苹果', FC.searchCatalog(CATALOG, 'ping guo'), 'AAPL');
has('搜索部分输入 mao→贵州茅台', FC.searchCatalog(CATALOG, 'mao'), '600519.SS');
has('搜索部分输入 ta→贵州茅台', FC.searchCatalog(CATALOG, 'ta'), '600519.SS');
has('搜索部分输入 ta→特斯拉', FC.searchCatalog(CATALOG, 'ta'), 'TSLA');
has('搜索拼音 tesila→特斯拉', FC.searchCatalog(CATALOG, 'tesila'), 'TSLA');
has('搜索拼音 bitebi→比特币', FC.searchCatalog(CATALOG, 'bitebi'), 'bitcoin');
has('搜索拼音 huangjin→黄金', FC.searchCatalog(CATALOG, 'huangjin'), 'gold');
has('搜索拼音 meiyuan→美元指数', FC.searchCatalog(CATALOG, 'meiyuan'), 'DXY');
has('搜索新A股 隆基绿能', FC.searchCatalog(CATALOG, '隆基绿能'), '601012.SS');
has('搜索新美股 palantir→帕兰蒂尔', FC.searchCatalog(CATALOG, 'palantir'), 'PLTR');
has('搜索新港股 李宁', FC.searchCatalog(CATALOG, '李宁'), '2331.HK');
has('搜索新加密 cardano→艾达币', FC.searchCatalog(CATALOG, 'cardano'), 'cardano');
has('搜索新外汇 USD/MYR', FC.searchCatalog(CATALOG, 'USD/MYR'), 'USD/MYR');
has('搜索新指数 创业板指', FC.searchCatalog(CATALOG, '创业板指'), 'GEM');
eq('搜索最多返回 50 条', FC.searchCatalog(CATALOG, 'a').length <= 50, true);

// 15. v3.4：Yahoo 涨跌幅与排行榜过滤（纯函数）
eq('涨跌幅 (354.07-349.08)/349.08', Math.round(FC.quoteChangePct(354.07, 349.08) * 10000) / 10000, Math.round(((354.07 - 349.08) / 349.08 * 100) * 10000) / 10000);
eq('涨跌幅 无上一收盘为 null', FC.quoteChangePct(100, null), null);
eq('涨跌幅 上一收盘 0 为 null', FC.quoteChangePct(100, 0), null);
eq('涨跌幅 无价格为 null', FC.quoteChangePct(null, 100), null);
var rankSample = [
  { symbol: 'A', name: '甲', price: 10, change: 5, category: 'us-stock' },
  { symbol: 'B', name: '乙', price: 20, change: -3, category: 'us-stock' },
  { symbol: 'C', name: '丙', price: 30, change: 2, category: 'crypto' },
  { symbol: 'D', name: '丁', price: null, change: 9, category: 'crypto' },
  { symbol: 'E', name: '戊', price: 40, change: null, category: 'crypto' },
  { symbol: 'F', name: '己', price: 50, change: 0, category: 'index' }
];
eq('排行榜涨幅榜只收>0且按涨跌排', FC.rankTop(rankSample, 'gainers').map(function (x) { return x.symbol; }), ['A', 'C']);
eq('排行榜跌幅榜只收<0', FC.rankTop(rankSample, 'losers').map(function (x) { return x.symbol; }), ['B']);
eq('排行榜无价/无涨跌/零涨跌不留空行', FC.rankTop(rankSample, 'gainers').length, 2);
eq('排行榜 limit 生效', FC.rankTop(rankSample, 'gainers', 1).map(function (x) { return x.symbol; }), ['A']);
eq('排行榜空输入为空', FC.rankTop([], 'gainers'), []);
eq('新加密符号映射 cardano', FC.normalizeSymbol('cardano', 'space'), 'ADA-USD');
eq('新加密符号映射 litecoin', FC.normalizeSymbol('litecoin', 'space'), 'LTC-USD');

// 16. v3.5.1：黄金人民币价（元/克）= 美元价 ÷ 31.1034768 × USD/CNY
eq('黄金 3650 美元/盎司 × 6.6449 ≈ 780 元/克', Math.round(FC.goldCnyPerGram(3650, 6.6449)), 780);
eq('黄金换算 精确值 779.78', Math.round(FC.goldCnyPerGram(3650, 6.6449) * 100) / 100, 779.78);
eq('黄金换算 1 金衡盎司 = 31.1034768 克', FC.TROY_OUNCE_GRAMS, 31.1034768);
eq('黄金换算 汇率缺失为 null', FC.goldCnyPerGram(3650, null), null);
eq('黄金换算 金价缺失为 null', FC.goldCnyPerGram(null, 6.6449), null);
eq('黄金换算 金价 0 为 null', FC.goldCnyPerGram(0, 6.6449), null);
eq('黄金换算 汇率 0 为 null', FC.goldCnyPerGram(3650, 0), null);
eq('黄金换算 负金价为 null', FC.goldCnyPerGram(-100, 6.6449), null);
eq('黄金换算 负汇率为 null', FC.goldCnyPerGram(3650, -1), null);

console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
