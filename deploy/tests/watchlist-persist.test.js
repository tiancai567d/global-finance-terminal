/* watchlist-persist.test.js — v3.5-fix 自选持久化回归测试（无真实浏览器）。
 * 用法：node tests/watchlist-persist.test.js
 * 背景：用户反馈“每次更新后实时价格里已添加的内容都会消失”。
 * 复现根因（jsdom 端到端，真实 app.js，见 CHECK.md §29）：
 *  A. 当前选中分类只存在内存里，重载后回到“指数”，其它分类已加产品看似消失；
 *  B. 分类为空且不在当前目录里的产品，7 个标签都匹配不上，被静默丢弃；
 *  C. 存储 JSON 损坏时 store.get 吞掉解析错误返回 null，getWatchlist 误判为
 *     “从未存过”而写入种子默认，覆盖用户数据；
 *  D. localStorage 不可用时 set 静默失败，每次加载都重新种子。
 * 本文件用真实 finance-core.js + utils.js（vm 加载）回归上述逻辑：
 *  添加→模拟更新（同一存储重读）→读回仍在；旧版键迁移；目录外产品不丢失；
 *  损坏存储不被种子覆盖；localStorage 不可用时内存兜底。
 * app.js 的真实端到端复现见 /tmp/gft-repro/repro.js（jsdom，更新后重跑验证）。 */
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

const FC = require('../assets/shared/js/finance-core.js');
const catalog = require('../assets/shared/data/symbols.json');
const catalogBySymbol = {};
catalog.forEach(function (e) { catalogBySymbol[e.symbol] = e; });
const DEFAULTS = [
  { symbol: 'SPX', category: 'index', favorite: false, order: 0 },
  { symbol: 'bitcoin', category: 'crypto', favorite: false, order: 0 },
  { symbol: 'USD/CNY', category: 'fx', favorite: false, order: 0 }
];

/* ---- 内存 localStorage 桩（可模拟损坏 JSON / 整体不可用） ---- */
function makeStorage(mode) {
  const map = {};
  return {
    map: map,
    getItem: function (k) {
      if (mode === 'broken') throw new Error('localStorage 不可用');
      return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null;
    },
    setItem: function (k, v) {
      if (mode === 'broken') throw new Error('localStorage 不可用');
      map[k] = String(v);
    }
  };
}
function loadStore(mode) {
  const storage = makeStorage(mode);
  const sandbox = { window: {}, localStorage: storage };
  sandbox.window.localStorage = storage;
  vm.createContext(sandbox);
  // utils.js 用 window.SharedUtils 挂载，内部引用裸 localStorage：两者都指向同一桩
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/shared/js/utils.js'), 'utf8'), sandbox, { filename: 'utils.js' });
  return { store: sandbox.window.SharedUtils.store, storage: storage };
}

/* 与 app.js getWatchlist 完全相同的调用方式（真实 FC.loadWatchlist + 真实 store） */
function getWatchlist(store, key) {
  const r = FC.loadWatchlist(store.get(key, null), store.has(key), DEFAULTS);
  if (r.seed) store.set(key, r.list);
  return r.list;
}
const KEY = 'gft.watchlist.v1';

(function run() {
  /* 1. 种子只写一次：空存储 → 种子默认；第二次读回不再种子 */
  let store = loadStore('ok').store;
  let r1 = FC.loadWatchlist(store.get(KEY, null), store.has(KEY), DEFAULTS);
  eq('空存储返回种子默认且 seed=true', [r1.seed, r1.list.length], [true, 3]);
  store.set(KEY, r1.list);
  let r2 = FC.loadWatchlist(store.get(KEY, null), store.has(KEY), DEFAULTS);
  eq('已有存储不再种子', [r2.seed, r2.list.length], [false, 3]);

  /* 2. 添加→模拟更新（同一存储重读）→读回仍在 */
  let list = getWatchlist(store, KEY);
  list.push({ symbol: 'TSLA', category: 'us-stock', favorite: false, order: list.length });
  list.push({ symbol: '300750.SZ', category: 'cn-stock', favorite: false, order: list.length });
  store.set(KEY, list);
  let after = getWatchlist(store, KEY); // 模拟一次“更新”后的重新加载
  eq('更新后自选数', after.length, 5);
  ok('更新后 TSLA 还在', after.some(function (w) { return w.symbol === 'TSLA'; }));
  ok('更新后 300750.SZ 还在', after.some(function (w) { return w.symbol === '300750.SZ'; }));

  /* 3. 损坏存储不被种子覆盖 */
  let storeBad = loadStore('ok');
  const storeBadMap = storeBad.storage.map;
  storeBad = storeBad.store;
  storeBadMap[KEY] = '{"corrupt';
  let rb = FC.loadWatchlist(storeBad.get(KEY, null), storeBad.has(KEY), DEFAULTS);
  eq('损坏存储不种子、读回空', [rb.seed, rb.list.length], [false, 0]);
  eq('损坏原值未被改写', storeBadMap[KEY], '{"corrupt');
  let rb2 = getWatchlist(storeBad, KEY);
  eq('getWatchlist 损坏时不写回', storeBadMap[KEY], '{"corrupt');
  eq('getWatchlist 损坏时读回空', rb2.length, 0);

  /* 4. 旧版 v1 字符串自选迁移：分类带过来，未知的不丢 */
  let v1 = FC.loadWatchlist(['bitcoin', 'AAPL', '600519.SS', 'SOME-OLD'], true, DEFAULTS);
  eq('v1 字符串全部保留', v1.list.length, 4);
  eq('v1 bitcoin 分类为 crypto', v1.list[0].category, 'crypto');
  let groupsV1 = FC.groupWatchlistByCategory(v1.list, catalogBySymbol);
  eq('v1 AAPL 分组到美股（目录补分类）', (groupsV1['us-stock'] || []).map(function (w) { return w.symbol; }), ['AAPL']);
  eq('v1 600519.SS 分组到中国股票', (groupsV1['cn-stock'] || []).map(function (w) { return w.symbol; }), ['600519.SS']);
  eq('v1 未知符号进 other 不丢', (groupsV1.other || []).map(function (w) { return w.symbol; }), ['SOME-OLD']);

  /* 5. 目录外产品：分类为空且不在目录里 → other 桶保留显示 */
  let off = [{ symbol: 'OLD-CODE-XYZ', category: '', favorite: false, order: 99 }];
  eq('目录外产品有效分类为 other', FC.effectiveWatchlistCategory(off[0], null), 'other');
  let groupsOff = FC.groupWatchlistByCategory(off, catalogBySymbol);
  eq('目录外产品在 other 分组里', (groupsOff.other || []).length, 1);
  eq('目录外产品不丢符号', groupsOff.other[0].symbol, 'OLD-CODE-XYZ');
  ok('其它 7 分类分组里没有目录外产品',
    ['index', 'fx', 'us-stock', 'cn-stock', 'hk-stock', 'crypto', 'metal']
      .every(function (c) { return !(groupsOff[c] || []).some(function (w) { return w.symbol === 'OLD-CODE-XYZ'; }); }));

  /* 6. 已存分类优先于目录：目录改了也不丢分类 */
  let moved = [{ symbol: 'TSLA', category: 'us-stock', favorite: false, order: 0 }];
  eq('已存分类优先', FC.effectiveWatchlistCategory(moved[0], { assetClass: 'crypto' }), 'us-stock');

  /* 7. 当前选中分类持久化：normalizeSettings 保留合法值、非法兜底指数 */
  eq('settings 保留合法 activeCategory', FC.normalizeSettings({ activeCategory: 'crypto' }).activeCategory, 'crypto');
  eq('settings 保留 other', FC.normalizeSettings({ activeCategory: 'other' }).activeCategory, 'other');
  eq('settings 非法 activeCategory 兜底指数', FC.normalizeSettings({ activeCategory: 'nope' }).activeCategory, 'index');
  eq('settings 缺失 activeCategory 默认指数', FC.normalizeSettings({}).activeCategory, 'index');

  /* 8. localStorage 不可用：内存兜底，本次会话内写入可读、has() 为真 */
  let storeBroken = loadStore('broken').store;
  eq('不可用时 has() 先为假', storeBroken.has(KEY), false);
  ok('不可用时 set 仍成功（内存兜底）', storeBroken.set(KEY, DEFAULTS));
  eq('不可用时 has() 为真', storeBroken.has(KEY), true);
  eq('不可用时 get 读回内存值', storeBroken.get(KEY, null).length, 3);
  let lb = getWatchlist(storeBroken, KEY);
  eq('不可用时 getWatchlist 不重复种子', lb.length, 3);

  console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
})();
