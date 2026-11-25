/* finance-core.js — Global Finance Terminal 共享核心逻辑（v2 规范）
 * v3 新增：目录搜索、排序、v1→v2 迁移、符号映射、预警状态统一、合并去重导入。
 * 旧核心函数（convertCurrency / calcHolding / checkAlert / 新鲜度）语义不变。
 *
 * 定位：Space 版与独立网站版共用的唯一核心逻辑来源。
 * 纯函数，无 DOM、无 fetch、无 localStorage、无 Muse 依赖。
 * 浏览器直接 <script> 引入（window.FinanceCore），Node 可 require()。
 * 汇率 rates 约定：Frankfurter 风格，以 USD 为基准的汇率表，
 * rates['USD'] 可省略（隐含为 1），其余 rates[c] = 1 USD 可兑换的 c 货币数。
 * 任何函数都不返回编造的价格：取不到价时返回 null / ok:false。
 */
(function (root) {
  'use strict';

  var APP_NAME = 'global-finance-terminal';
  var BACKUP_VERSION = 2; // v2：自选为对象数组、预警带 status、设置含分类/排序字段

  var CATEGORIES = ['index', 'fx', 'us-stock', 'cn-stock', 'hk-stock', 'crypto', 'metal'];

  var DEFAULT_SETTINGS = {
    baseCurrency: 'USD',
    autoRefresh: true,
    collapsedCategories: ['us-stock', 'cn-stock', 'hk-stock'],
    categoryOrder: ['index', 'fx', 'us-stock', 'cn-stock', 'hk-stock', 'crypto', 'metal'],
    productSort: 'change',
    favoritesOnly: false
  };

  // 符号命名空间映射表（规范 v2 §6）：便携版 symbol ↔ Space 版 symbol。
  // 未在表里的符号原样保留，调用方标注“未映射”。
  var SYMBOL_MAP_PORTABLE_TO_SPACE = {
    'bitcoin': 'BTC-USD', 'ethereum': 'ETH-USD', 'solana': 'SOLUSD',
    'binancecoin': 'BNB-USD', 'ripple': 'XRP-USD', 'dogecoin': 'DOGE-USD',
    'cardano': 'ADA-USD', 'chainlink': 'LINK-USD', 'avalanche': 'AVAX-USD',
    'polkadot': 'DOT-USD', 'litecoin': 'LTC-USD', 'tron': 'TRX-USD',
    'gold': 'XAUUSD', 'silver': 'XAGUSD',
    'fx-usd-cny': 'USDCNY', 'USD/CNY': 'USDCNY', 'USD/THB': 'USDTHB', 'USD/HKD': 'USDHKD'
  };
  var SYMBOL_MAP_SPACE_TO_PORTABLE = {};
  Object.keys(SYMBOL_MAP_PORTABLE_TO_SPACE).forEach(function (k) {
    var v = SYMBOL_MAP_PORTABLE_TO_SPACE[k];
    if (!SYMBOL_MAP_SPACE_TO_PORTABLE[v]) SYMBOL_MAP_SPACE_TO_PORTABLE[v] = k;
  });
  // v2 目录形式优先：'fx-usd-cny' 与 'USD/CNY' 都对应 Space 的 USDCNY，
  // 反向转换必须得到 v2 形式 'USD/CNY'，而不是旧 id 'fx-usd-cny'。
  SYMBOL_MAP_SPACE_TO_PORTABLE['USDCNY'] = 'USD/CNY';
  SYMBOL_MAP_SPACE_TO_PORTABLE['USDTHB'] = 'USD/THB';
  SYMBOL_MAP_SPACE_TO_PORTABLE['USDHKD'] = 'USD/HKD';
  // 旧便携版外汇 id → v2 目录 symbol
  var LEGACY_FX_IDS = { 'fx-usd-cny': 'USD/CNY' };

  // v1 自选字符串 → 分类（迁移用；按归一化后的 symbol 查表，未知填 ''，渲染时从目录补）
  var V1_WATCHLIST_CATEGORY = {
    'bitcoin': 'crypto', 'ethereum': 'crypto', 'solana': 'crypto',
    'binancecoin': 'crypto', 'ripple': 'crypto', 'dogecoin': 'crypto',
    'cardano': 'crypto', 'chainlink': 'crypto', 'avalanche': 'crypto',
    'polkadot': 'crypto', 'litecoin': 'crypto', 'tron': 'crypto',
    'gold': 'metal', 'silver': 'metal', 'fx-usd-cny': 'fx',
    'USD/CNY': 'fx', 'USD/THB': 'fx', 'USD/HKD': 'fx'
  };

  var STALE_THRESHOLDS_MS = {
    fx: 36 * 60 * 60 * 1000,      // Frankfurter / ECB：日更，36 小时过期
    intraday: 36 * 60 * 60 * 1000, // Yahoo Finance 日内价：刷新后更新，按源更新时间算，36 小时过期（周末容忍）
    crypto: 5 * 60 * 1000,        // CoinGecko / Binance：近实时，5 分钟过期
    metal: 10 * 60 * 1000,        // gold-api：近实时，10 分钟过期
    tv: null                      // TradingView：实时/延迟以 TradingView 为准
  };

  // Yahoo Finance 日内汇率必须覆盖的核心货币对（USD 基准表缺一不可）。
  // USDxxx=X 的价格即“1 美元兑 xxx”；EURUSD=X、GBPUSD=X、AUDUSD=X 的价格是
  // “1 单位外币兑美元”，进 USD 基准表时取倒数。
  var YAHOO_CORE_PAIRS = ['USD/CNY', 'USD/THB', 'USD/HKD', 'EUR/USD', 'GBP/USD', 'USD/JPY'];
  var YAHOO_OPTIONAL_PAIRS = ['USD/SGD', 'AUD/USD', 'USD/CAD', 'USD/KRW',
    'USD/MYR', 'USD/IDR', 'USD/PHP', 'USD/INR'];

  function isFiniteNumber(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function toNumber(v) {
    var n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  /* 1. 汇率换算：amount * (rateTo / rateFrom)，rates 以 USD 为基准。
     返回 number；货币未知/金额无效时返回 null（不编造）。 */
  function convertCurrency(amount, from, to, rates) {
    var amt = toNumber(amount);
    if (amt === null) return null;
    if (!from || !to) return null;
    if (from === to) return amt;
    if (!rates || typeof rates !== 'object') return null;
    var rFrom = from === 'USD' ? 1 : toNumber(rates[from]);
    var rTo = to === 'USD' ? 1 : toNumber(rates[to]);
    if (rFrom === null || rTo === null || rFrom === 0) return null;
    return amt * (rTo / rFrom);
  }

  /* 2. 持仓计算。price 为 null 时 value/pnl/returnPct 均为 null（不估算）。
     costTotal 为 0 时 returnPct 为 null（避免除零）。 */
  function calcHolding(qty, cost, price) {
    var q = toNumber(qty);
    var c = toNumber(cost);
    var p = price === null || price === undefined ? null : toNumber(price);
    if (q === null || c === null) {
      return { value: null, costTotal: null, pnl: null, returnPct: null };
    }
    var costTotal = q * c;
    if (p === null) {
      return { value: null, costTotal: costTotal, pnl: null, returnPct: null };
    }
    var value = q * p;
    var pnl = value - costTotal;
    var returnPct = costTotal === 0 ? null : (pnl / costTotal) * 100;
    return { value: value, costTotal: costTotal, pnl: pnl, returnPct: returnPct };
  }

  /* 3. 预警判定：above 触发于 price >= target；below 触发于 price <= target。
     价格/目标无效时返回 false（不误触发）。 */
  function checkAlert(price, target, direction) {
    var p = toNumber(price);
    var t = toNumber(target);
    if (p === null || t === null) return false;
    if (direction === 'above') return p >= t;
    if (direction === 'below') return p <= t;
    return false;
  }

  /* 4. 数据新鲜度 */
  function dataAgeMs(fetchedAt) {
    if (fetchedAt === null || fetchedAt === undefined) return null;
    var t = new Date(fetchedAt).getTime();
    if (Number.isNaN(t)) return null;
    return Date.now() - t;
  }

  function isStale(fetchedAt, maxAgeMs) {
    if (maxAgeMs === null || maxAgeMs === undefined) return false;
    var age = dataAgeMs(fetchedAt);
    if (age === null) return true;
    return age > maxAgeMs;
  }

  /* kind: 'fx' | 'intraday' | 'crypto' | 'metal' | 'tv'。
     传入的应是源更新时间（sourceUpdatedAt），不是抓取时间：过期按源数据
     本身的新旧算，日更价抓回来也不会因为“刚抓”就冒充新鲜。
     返回：'日更' | '刷新后更新' | '近实时' | '实时/延迟以 TradingView 为准' | '过期' | '未知' */
  function freshnessLabel(kind, fetchedAt) {
    if (kind === 'tv') return '实时/延迟以 TradingView 为准';
    if (kind === 'intraday') {
      return isStale(fetchedAt, STALE_THRESHOLDS_MS.intraday) ? '过期' : '刷新后更新';
    }
    if (kind === 'fx') {
      return isStale(fetchedAt, STALE_THRESHOLDS_MS.fx) ? '过期' : '日更';
    }
    if (kind === 'crypto') {
      return isStale(fetchedAt, STALE_THRESHOLDS_MS.crypto) ? '过期' : '近实时';
    }
    if (kind === 'metal') {
      return isStale(fetchedAt, STALE_THRESHOLDS_MS.metal) ? '过期' : '近实时';
    }
    return fetchedAt ? '近实时' : '未知';
  }

  function staleThresholdMs(kind) {
    return STALE_THRESHOLDS_MS[kind] === undefined ? null : STALE_THRESHOLDS_MS[kind];
  }

  /* 4.1 Yahoo Finance chart API 解析（纯函数，可测）。
     输入：query1.finance.yahoo.com/v8/finance/chart/{PAIR}=X 的 JSON。
     输出：{ price, time, prevClose }；价格或更新时间无效时返回 null
     （该货币对视为失败，走备用链，不编造价格）。
     price = meta.regularMarketPrice；time = regularMarketTime（unix 秒）；
     prevClose = meta.chartPreviousClose（无则为 null，用于算当日涨跌）。 */
  function parseYahooChart(json) {
    if (!json || typeof json !== 'object') return null;
    var chart = json.chart;
    if (!chart || !Array.isArray(chart.result) || !chart.result.length) return null;
    var meta = chart.result[0].meta;
    if (!meta || typeof meta !== 'object') return null;
    var price = toNumber(meta.regularMarketPrice);
    if (price === null || price <= 0) return null;
    var t = toNumber(meta.regularMarketTime);
    if (t === null) return null;
    var time = new Date(t * 1000);
    if (Number.isNaN(time.getTime())) return null;
    var prevClose = toNumber(meta.chartPreviousClose);
    return { price: price, time: time, prevClose: prevClose };
  }

  /* 4.2 由 Yahoo 各货币对解析结果拼 USD 基准汇率表（纯函数，可测）。
     输入：results，键为货币对（如 'USD/CNY'、'EUR/USD'），值为
     parseYahooChart 的返回值或 null（该对失败）。
     核心对（YAHOO_CORE_PAIRS）缺一不可：缺任何一个返回 null（整体走
     Frankfurter 备用，不拿半张表冒充日内价）。
     可选对缺失不影响成功，列入 missing，由调用方用 Frankfurter 补全。
     返回：{ rates, sourceUpdatedAt, pairChanges, covered, missing }；
     rates 以 USD 为基准（rates['USD'] 隐含为 1）；
     pairChanges 为各货币对当日涨跌幅（%，无 prevClose 时为 null）；
     sourceUpdatedAt 为各对更新时间的最大值。 */
  function yahooRatesFromResults(results) {
    if (!results || typeof results !== 'object') return null;
    var rates = {};
    var pairChanges = {};
    var covered = [];
    var missing = [];
    var maxTime = null;
    function usdRateFor(pair, parsed) {
      // USDxxx=X：价格即 1 美元兑 xxx；EURUSD/GBPUSD/AUDUSD=X：价格是 1 外币兑美元，取倒数
      if (pair.indexOf('USD/') === 0) return parsed.price;
      var cur = pair.slice(0, 3);
      if (cur === 'EUR' || cur === 'GBP' || cur === 'AUD') return 1 / parsed.price;
      return null;
    }
    function currencyFor(pair) {
      if (pair.indexOf('USD/') === 0) return pair.slice(4, 7);
      return pair.slice(0, 3);
    }
    var allPairs = YAHOO_CORE_PAIRS.concat(YAHOO_OPTIONAL_PAIRS);
    for (var i = 0; i < allPairs.length; i++) {
      var pair = allPairs[i];
      var parsed = results[pair];
      if (!parsed || typeof parsed.price !== 'number' || !(parsed.time instanceof Date) || Number.isNaN(parsed.time.getTime())) {
        if (YAHOO_CORE_PAIRS.indexOf(pair) >= 0) return null;
        missing.push(pair);
        continue;
      }
      var rate = usdRateFor(pair, parsed);
      if (rate === null || !Number.isFinite(rate) || rate <= 0) {
        if (YAHOO_CORE_PAIRS.indexOf(pair) >= 0) return null;
        missing.push(pair);
        continue;
      }
      rates[currencyFor(pair)] = rate;
      pairChanges[pair] = (parsed.prevClose !== null && parsed.prevClose > 0)
        ? ((parsed.price - parsed.prevClose) / parsed.prevClose) * 100 : null;
      covered.push(pair);
      if (maxTime === null || parsed.time.getTime() > maxTime.getTime()) maxTime = parsed.time;
    }
    if (maxTime === null) return null;
    return { rates: rates, sourceUpdatedAt: maxTime, pairChanges: pairChanges, covered: covered, missing: missing };
  }

  /* 5. 备份：JSON 结构校验与构造（规范见 shared/specs/finance-terminal-v2.md）
     v2：watchlist 为对象数组 [{symbol, category, favorite, order}]，
     alerts 带 status（active/paused/triggered），settings 含分类/排序字段。
     parseBackup 同时接受 v1 与 v2（v1 先经 migrateBackupV1toV2 迁移）。 */
  function normalizeWatchlistEntry(entry, index) {
    if (typeof entry === 'string') {
      var sym = normalizeSymbol(entry, 'portable');
      return { symbol: sym, category: V1_WATCHLIST_CATEGORY[sym] || V1_WATCHLIST_CATEGORY[entry] || '', favorite: false, order: index || 0 };
    }
    if (!entry || typeof entry !== 'object' || typeof entry.symbol !== 'string' || !entry.symbol) return null;
    var sym2 = normalizeSymbol(entry.symbol, 'portable');
    return {
      symbol: sym2,
      category: (typeof entry.category === 'string' && entry.category) ? entry.category : (V1_WATCHLIST_CATEGORY[sym2] || ''),
      favorite: !!entry.favorite,
      order: isFiniteNumber(entry.order) ? entry.order : (index || 0)
    };
  }

  function normalizeAlertEntry(a) {
    if (!a || typeof a !== 'object') return null;
    var status = alertStatusFromLegacy(a);
    return {
      id: a.id, symbol: normalizeSymbol(a.symbol, 'portable'),
      target: a.target, direction: a.direction,
      status: status, done: status === 'triggered'
    };
  }

  function normalizeSettings(s) {
    var d = DEFAULT_SETTINGS;
    var out = {
      baseCurrency: (s && s.baseCurrency) || d.baseCurrency,
      autoRefresh: s && typeof s.autoRefresh === 'boolean' ? s.autoRefresh : d.autoRefresh,
      collapsedCategories: Array.isArray(s && s.collapsedCategories) ? s.collapsedCategories.slice() : d.collapsedCategories.slice(),
      categoryOrder: Array.isArray(s && s.categoryOrder) ? s.categoryOrder.slice() : d.categoryOrder.slice(),
      productSort: (s && (s.productSort === 'name' || s.productSort === 'price' || s.productSort === 'change')) ? s.productSort : d.productSort,
      favoritesOnly: !!(s && s.favoritesOnly)
    };
    return out;
  }

  function validateBackup(json) {
    var errors = [];
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      return { ok: false, errors: ['备份不是一个 JSON 对象'] };
    }
    if (json.version !== BACKUP_VERSION) errors.push('version 必须为 2，实际为 ' + String(json.version));
    if (json.app !== APP_NAME) errors.push("app 必须为 '" + APP_NAME + "'，实际为 " + String(json.app));
    if (!Array.isArray(json.watchlist)) errors.push('watchlist 必须为数组');
    else json.watchlist.forEach(function (w, i) {
      if (typeof w !== 'string' && (!w || typeof w !== 'object' || typeof w.symbol !== 'string' || !w.symbol)) {
        errors.push('watchlist[' + i + '] 必须为字符串或含 symbol 的对象');
      }
    });
    if (!Array.isArray(json.holdings)) errors.push('holdings 必须为数组');
    else json.holdings.forEach(function (h, i) {
      if (!h || typeof h !== 'object') { errors.push('holdings[' + i + '] 不是对象'); return; }
      if (typeof h.symbol !== 'string' || !h.symbol) errors.push('holdings[' + i + '].symbol 无效');
      if (!isFiniteNumber(h.qty)) errors.push('holdings[' + i + '].qty 必须为数字');
      if (!isFiniteNumber(h.cost)) errors.push('holdings[' + i + '].cost 必须为数字');
    });
    if (!Array.isArray(json.alerts)) errors.push('alerts 必须为数组');
    else json.alerts.forEach(function (a, i) {
      if (!a || typeof a !== 'object') { errors.push('alerts[' + i + '] 不是对象'); return; }
      if (typeof a.symbol !== 'string' || !a.symbol) errors.push('alerts[' + i + '].symbol 无效');
      if (!isFiniteNumber(a.target)) errors.push('alerts[' + i + '].target 必须为数字');
      if (a.direction !== 'above' && a.direction !== 'below') errors.push('alerts[' + i + '].direction 必须为 above 或 below');
    });
    if (json.settings !== undefined && (typeof json.settings !== 'object' || json.settings === null)) {
      errors.push('settings 必须为对象');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function buildBackup(input) {
    var d = input || {};
    var watchlist = (Array.isArray(d.watchlist) ? d.watchlist : []).map(function (w, i) { return normalizeWatchlistEntry(w, i); }).filter(function (w) { return !!w; });
    return {
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      app: APP_NAME,
      watchlist: watchlist,
      holdings: Array.isArray(d.holdings) ? d.holdings.map(function (h) {
        return { id: h.id, symbol: normalizeSymbol(h.symbol, 'portable'), qty: h.qty, cost: h.cost };
      }) : [],
      alerts: Array.isArray(d.alerts) ? d.alerts.map(function (a) { return normalizeAlertEntry(a); }).filter(function (a) { return !!a; }) : [],
      settings: normalizeSettings(d.settings)
    };
  }

  /* 解析备份文本/对象。v1 先迁移到 v2 再校验；v2 直接校验。
     失败返回 {ok:false, errors}，不抛错、不覆盖原数据。 */
  function parseBackup(text) {
    var json = null;
    try {
      json = typeof text === 'string' ? JSON.parse(text) : text;
    } catch (e) {
      return { ok: false, errors: ['JSON 解析失败：' + e.message] };
    }
    if (json && typeof json === 'object' && json.version === 1) {
      var m = migrateBackupV1toV2(json);
      if (!m.ok) return { ok: false, errors: m.errors };
      json = m.data;
    }
    var v = validateBackup(json);
    if (!v.ok) return { ok: false, errors: v.errors };
    return {
      ok: true,
      data: {
        watchlist: json.watchlist.map(function (w, i) { return normalizeWatchlistEntry(w, i); }).filter(function (w) { return !!w; }),
        holdings: json.holdings.map(function (h) { return { id: h.id, symbol: normalizeSymbol(h.symbol, 'portable'), qty: h.qty, cost: h.cost }; }),
        alerts: json.alerts.map(function (a) { return normalizeAlertEntry(a); }).filter(function (a) { return !!a; }),
        settings: normalizeSettings(json.settings)
      }
    };
  }

  /* v1 → v2 迁移（规范 v2 §5）。输入应为 version 1 的备份对象。 */
  function migrateBackupV1toV2(json) {
    if (!json || typeof json !== 'object' || Array.isArray(json) || json.version !== 1) {
      return { ok: false, errors: ['不是 version 1 的备份，无法迁移'] };
    }
    if (json.app !== APP_NAME) return { ok: false, errors: ["app 必须为 '" + APP_NAME + "'"] };
    if (!Array.isArray(json.watchlist) || !Array.isArray(json.holdings) || !Array.isArray(json.alerts)) {
      return { ok: false, errors: ['v1 备份缺少 watchlist / holdings / alerts 数组'] };
    }
    var bad = [];
    json.holdings.forEach(function (h, i) {
      if (!h || typeof h.symbol !== 'string' || !isFiniteNumber(h.qty) || !isFiniteNumber(h.cost)) bad.push('holdings[' + i + '] 无效');
    });
    json.alerts.forEach(function (a, i) {
      if (!a || typeof a.symbol !== 'string' || !isFiniteNumber(a.target) || (a.direction !== 'above' && a.direction !== 'below')) bad.push('alerts[' + i + '] 无效');
    });
    if (bad.length) return { ok: false, errors: bad };
    return {
      ok: true,
      data: {
        version: 2,
        exportedAt: json.exportedAt || new Date().toISOString(),
        app: APP_NAME,
        watchlist: json.watchlist.map(function (w, i) { return normalizeWatchlistEntry(w, i); }).filter(function (w) { return !!w; }),
        holdings: json.holdings.map(function (h) { return { id: h.id, symbol: normalizeSymbol(h.symbol, 'portable'), qty: h.qty, cost: h.cost }; }),
        alerts: json.alerts.map(function (a) { return normalizeAlertEntry(a); }).filter(function (a) { return !!a; }),
        settings: normalizeSettings(json.settings)
      }
    };
  }

  /* 预警状态统一：旧 done / active 布尔 → active / paused / triggered（规范 v2 §4） */
  function alertStatusFromLegacy(a) {
    if (!a || typeof a !== 'object') return 'active';
    if (a.done === true) return 'triggered';
    if (typeof a.status === 'string' && (a.status === 'active' || a.status === 'paused' || a.status === 'triggered')) return a.status;
    if (a.active === false) return 'paused';
    return 'active';
  }

  /* 符号命名空间转换（规范 v2 §6）。表中没有的返回原值（调用方标注“未映射”）。 */
  function normalizeSymbol(symbol, target) {
    if (typeof symbol !== 'string' || !symbol) return symbol;
    if (target === 'space') {
      if (SYMBOL_MAP_PORTABLE_TO_SPACE[symbol]) return SYMBOL_MAP_PORTABLE_TO_SPACE[symbol];
      return symbol;
    }
    // target 'portable'（默认）：Space 形式 → 便携版形式；旧外汇 id → v2 目录 symbol
    if (SYMBOL_MAP_SPACE_TO_PORTABLE[symbol]) return SYMBOL_MAP_SPACE_TO_PORTABLE[symbol];
    if (LEGACY_FX_IDS[symbol]) return LEGACY_FX_IDS[symbol];
    return symbol;
  }

  /* 合并去重导入：current 为现有数据，incoming 为解析后的备份数据。
     自选按 symbol、持仓按 symbol+qty+cost、预警按 symbol+target+direction 去重。 */
  function mergeBackup(current, incoming) {
    var cur = current || { watchlist: [], holdings: [], alerts: [] };
    var inc = incoming || { watchlist: [], holdings: [], alerts: [] };
    var merged = {
      watchlist: (cur.watchlist || []).slice(),
      holdings: (cur.holdings || []).slice(),
      alerts: (cur.alerts || []).slice()
    };
    var imported = { watchlist: 0, holdings: 0, alerts: 0 };
    var skipped = { watchlist: 0, holdings: 0, alerts: 0 };
    (inc.watchlist || []).forEach(function (w) {
      var e = normalizeWatchlistEntry(w, merged.watchlist.length);
      if (!e) { skipped.watchlist++; return; }
      var exists = merged.watchlist.some(function (x) {
        var s = typeof x === 'string' ? x : x.symbol;
        return s === e.symbol;
      });
      if (exists) { skipped.watchlist++; return; }
      merged.watchlist.push(e); imported.watchlist++;
    });
    (inc.holdings || []).forEach(function (h) {
      if (!h || typeof h.symbol !== 'string') { skipped.holdings++; return; }
      var exists = merged.holdings.some(function (x) {
        return x.symbol === normalizeSymbol(h.symbol, 'portable') && x.qty === h.qty && x.cost === h.cost;
      });
      if (exists) { skipped.holdings++; return; }
      merged.holdings.push({ id: h.id !== undefined ? h.id : Date.now() + Math.floor(Math.random() * 1000), symbol: normalizeSymbol(h.symbol, 'portable'), qty: h.qty, cost: h.cost });
      imported.holdings++;
    });
    (inc.alerts || []).forEach(function (a) {
      var e = normalizeAlertEntry(a);
      if (!e) { skipped.alerts++; return; }
      var exists = merged.alerts.some(function (x) {
        return x.symbol === e.symbol && x.target === e.target && x.direction === e.direction;
      });
      if (exists) { skipped.alerts++; return; }
      merged.alerts.push(e); imported.alerts++;
    });
    return { merged: merged, imported: imported, skipped: skipped };
  }

  /* 6. CSV：持仓 / 自选。表头固定；解析失败返回 {ok:false, errors}。 */
  function csvEscape(v) {
    var s = String(v === null || v === undefined ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function csvSplitLine(line) {
    var out = [];
    var cur = '';
    var inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (inQ) {
        if (ch === '"') {
          if (line[i + 1] === '"') { cur += '"'; i++; } else { inQ = false; }
        } else { cur += ch; }
      } else if (ch === '"') { inQ = true; }
      else if (ch === ',') { out.push(cur); cur = ''; }
      else { cur += ch; }
    }
    out.push(cur);
    return out;
  }

  function holdingsToCSV(holdings) {
    var rows = ['symbol,qty,cost'];
    (holdings || []).forEach(function (h) {
      rows.push([csvEscape(h.symbol), csvEscape(h.qty), csvEscape(h.cost)].join(','));
    });
    return rows.join('\n') + '\n';
  }

  function holdingsFromCSV(text) {
    var errors = [];
    if (typeof text !== 'string' || !text.trim()) return { ok: false, holdings: [], errors: ['CSV 为空'] };
    var lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return { ok: false, holdings: [], errors: ['CSV 为空'] };
    if (csvSplitLine(lines[0]).join(',').trim() !== 'symbol,qty,cost') {
      return { ok: false, holdings: [], errors: ['表头必须为 symbol,qty,cost'] };
    }
    var holdings = [];
    for (var i = 1; i < lines.length; i++) {
      var cols = csvSplitLine(lines[i]);
      if (cols.length !== 3) { errors.push('第 ' + (i + 1) + ' 行列数必须为 3'); continue; }
      var qty = toNumber(cols[1]);
      var cost = toNumber(cols[2]);
      if (!cols[0]) { errors.push('第 ' + (i + 1) + ' 行 symbol 为空'); continue; }
      if (qty === null || cost === null) { errors.push('第 ' + (i + 1) + ' 行 qty/cost 必须为数字'); continue; }
      holdings.push({ id: Date.now() + i, symbol: cols[0].trim(), qty: qty, cost: cost });
    }
    if (errors.length) return { ok: false, holdings: holdings, errors: errors };
    return { ok: true, holdings: holdings, errors: [] };
  }

  function watchlistToCSV(watchlist) {
    var rows = ['symbol'];
    (watchlist || []).forEach(function (s) {
      rows.push(csvEscape(typeof s === 'string' ? s : s.symbol));
    });
    return rows.join('\n') + '\n';
  }

  function watchlistFromCSV(text) {
    var errors = [];
    if (typeof text !== 'string' || !text.trim()) return { ok: false, watchlist: [], errors: ['CSV 为空'] };
    var lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return { ok: false, watchlist: [], errors: ['CSV 为空'] };
    if (csvSplitLine(lines[0]).join(',').trim() !== 'symbol') {
      return { ok: false, watchlist: [], errors: ['表头必须为 symbol'] };
    }
    var list = [];
    for (var i = 1; i < lines.length; i++) {
      var cols = csvSplitLine(lines[i]);
      if (cols.length !== 1 || !cols[0].trim()) { errors.push('第 ' + (i + 1) + ' 行 symbol 无效'); continue; }
      list.push(normalizeWatchlistEntry(cols[0].trim(), list.length));
    }
    if (errors.length) return { ok: false, watchlist: list, errors: errors };
    return { ok: true, watchlist: list, errors: [] };
  }

  /* 7. 目录搜索（规范 v2 §7.1，v3.4 全分类拼音模糊搜索）：本地匹配，不联网。
     匹配字段（所有分类相同）：代码/符号、中文名、拼音（全拼、去空格、首字母）、
     英文名/公司名、交易所中文名。查询去掉空格后匹配，支持部分输入
     （如“mao”→贵州茅台、“ta”→贵州茅台/特斯拉、“pingguo”→苹果）。
     返回按匹配质量排序的条目数组（最多 50 条）；空 query 返回全部目录。 */
  function searchCatalog(catalog, query) {
    var list = Array.isArray(catalog) ? catalog : [];
    var q = String(query === null || query === undefined ? '' : query).trim().toLowerCase();
    if (!q) return list.slice();
    var qFlat = q.replace(/\s+/g, '');
    var qNoDot = qFlat.replace(/\.hk$/i, '').replace(/\.ss$/i, '').replace(/\.sz$/i, '');
    function initials(pinyin) {
      if (!pinyin) return '';
      return pinyin.split(/\s+/).map(function (s) { return s.charAt(0); }).join('');
    }
    // 子序列匹配：q 的每个字符按顺序出现在 hay 里（宽松模糊，如“ta”匹配“tesila”）
    function isSubsequence(needle, hay) {
      if (!needle || !hay) return false;
      var j = 0;
      for (var i = 0; i < hay.length && j < needle.length; i++) {
        if (hay[i] === needle[j]) j++;
      }
      return j === needle.length;
    }
    function score(entry) {
      var sym = String(entry.symbol || '').toLowerCase();
      var code = String(entry.code || '').toLowerCase();
      var zh = String(entry.nameZh || '').toLowerCase();
      var en = String(entry.nameEn || '').toLowerCase();
      var py = String(entry.pinyin || '').toLowerCase();
      var pyFlat = py.replace(/\s+/g, '');
      var init = initials(entry.pinyin);
      var ex = String(entry.exchange || '').toLowerCase();
      var exZh = String(entry.exchangeZh || '').toLowerCase();
      if (sym === qFlat || code === qFlat || code === qNoDot) return 100;
      if (code.indexOf(qFlat) === 0 || sym.indexOf(qFlat) === 0) return 90;
      if (zh && zh.indexOf(qFlat) >= 0) return 80;
      if (en && en.indexOf(qFlat) >= 0) return 75;
      if (pyFlat && pyFlat.indexOf(qFlat) >= 0) return 70;
      if (init && init.indexOf(qFlat) === 0) return 68;
      if (init && init.indexOf(qFlat) >= 0) return 65;
      if (exZh && exZh.indexOf(q) >= 0) return 60;
      if (ex && ex === qFlat) return 60;
      if (sym.indexOf(qFlat) >= 0 || code.indexOf(qFlat) >= 0) return 50;
      if (pyFlat && isSubsequence(qFlat, pyFlat)) return 45;
      if (en && isSubsequence(qFlat, en.replace(/[^a-z]/g, ''))) return 40;
      return -1;
    }
    var scored = [];
    list.forEach(function (entry) {
      var s = score(entry);
      if (s >= 0) scored.push({ entry: entry, score: s });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, 50).map(function (x) { return x.entry; });
  }

  /* 7.1 Yahoo 日内价涨跌幅：(price - prevClose) / prevClose * 100。
     任一值无效时返回 null（不进榜、不编造）。 */
  function quoteChangePct(price, prevClose) {
    // 注意：Number(null) === 0，必须先排除 null/undefined，否则无价格会算出 -100%
    if (price === null || price === undefined || prevClose === null || prevClose === undefined) return null;
    var p = toNumber(price);
    var pc = toNumber(prevClose);
    if (p === null || pc === null || pc <= 0) return null;
    return ((p - pc) / pc) * 100;
  }

  /* 7.2 排行榜过滤（纯函数，可测）：只保留有价且有涨跌幅的行；
     涨幅榜只收 change > 0，跌幅榜只收 change < 0；按涨跌幅排序取前 limit 条
     （默认 10）。无价/无涨跌幅的行不留空行，直接排除。 */
  function rankTop(items, tab, limit) {
    var n = (limit === undefined || limit === null) ? 10 : limit;
    var arr = (Array.isArray(items) ? items : []).filter(function (x) {
      if (!x || typeof x.price !== 'number' || !Number.isFinite(x.price)) return false;
      if (typeof x.change !== 'number' || !Number.isFinite(x.change)) return false;
      if (tab === 'losers') return x.change < 0;
      return x.change > 0;
    });
    arr.sort(function (a, b) { return tab === 'losers' ? a.change - b.change : b.change - a.change; });
    return arr.slice(0, n);
  }

  /* 产品排序：key 为 change（涨跌幅降序）/ name（名称升序）/ price（价格降序）。
     不改原数组；缺失值（null）排在最后。 */
  function sortProducts(list, key) {
    var arr = (Array.isArray(list) ? list : []).slice();
    function val(item, k) {
      if (k === 'name') return String((item && (item.nameZh || item.name || item.symbol)) || '');
      if (k === 'price') return (item && typeof item.price === 'number') ? item.price : null;
      return (item && typeof item.change === 'number') ? item.change : null;
    }
    arr.sort(function (a, b) {
      var va = val(a, key), vb = val(b, key);
      if (key === 'name') {
        try { return String(va).localeCompare(String(vb), 'zh-CN'); }
        catch (e) { return va < vb ? -1 : (va > vb ? 1 : 0); }
      }
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      return vb - va;
    });
    return arr;
  }

  // v3.2：排行榜只显示中文名，不显示英文代码/缩写。
  // 规则：优先用目录中文名（nameZh）；没有中文名时，用已有名称去掉括号英文部分
  // （如“布伦特原油 ETF (BNO)”→“布伦特原油”、“美元指数ETF (UUP)”→“美元指数”）
  // 与末尾的英文代码（如“阿里巴巴 BABA”→“阿里巴巴”）；不编造中文名——
  // 纯英文名且无中文名时原样保留（如 'Dogecoin'）。
  function chineseDisplayName(name, nameZh) {
    var base = (nameZh != null && String(nameZh).trim() !== '') ? String(nameZh) : String(name == null ? '' : name);
    // 去掉括号及括号内英文：(BNO) / （BNO）
    base = base.replace(/\s*[（(][^）)]*[）)]/g, '');
    // 去掉末尾的 ETF 字样（“美元指数ETF”→“美元指数”）
    base = base.replace(/\s*ETF\s*$/i, '');
    // 去掉末尾空格分隔的纯 ASCII 代码（如“阿里巴巴 BABA”→“阿里巴巴”）；
    // 紧贴的中文名不受影响（如“德国DAX”、“万科A”）
    base = base.replace(/\s+[A-Za-z][A-Za-z0-9.\-]*$/, '');
    return base.replace(/\s+/g, ' ').trim();
  }

  var FinanceCore = {
    APP_NAME: APP_NAME,
    BACKUP_VERSION: BACKUP_VERSION,
    STALE_THRESHOLDS_MS: STALE_THRESHOLDS_MS,
    CATEGORIES: CATEGORIES,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    SYMBOL_MAP_PORTABLE_TO_SPACE: SYMBOL_MAP_PORTABLE_TO_SPACE,
    convertCurrency: convertCurrency,
    calcHolding: calcHolding,
    checkAlert: checkAlert,
    dataAgeMs: dataAgeMs,
    isStale: isStale,
    freshnessLabel: freshnessLabel,
    staleThresholdMs: staleThresholdMs,
    YAHOO_CORE_PAIRS: YAHOO_CORE_PAIRS,
    YAHOO_OPTIONAL_PAIRS: YAHOO_OPTIONAL_PAIRS,
    parseYahooChart: parseYahooChart,
    yahooRatesFromResults: yahooRatesFromResults,
    validateBackup: validateBackup,
    buildBackup: buildBackup,
    parseBackup: parseBackup,
    migrateBackupV1toV2: migrateBackupV1toV2,
    normalizeSymbol: normalizeSymbol,
    normalizeWatchlistEntry: normalizeWatchlistEntry,
    normalizeAlertEntry: normalizeAlertEntry,
    normalizeSettings: normalizeSettings,
    alertStatusFromLegacy: alertStatusFromLegacy,
    mergeBackup: mergeBackup,
    searchCatalog: searchCatalog,
    quoteChangePct: quoteChangePct,
    rankTop: rankTop,
    sortProducts: sortProducts,
    chineseDisplayName: chineseDisplayName,
    holdingsToCSV: holdingsToCSV,
    holdingsFromCSV: holdingsFromCSV,
    watchlistToCSV: watchlistToCSV,
    watchlistFromCSV: watchlistFromCSV
  };

  root.FinanceCore = FinanceCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = FinanceCore;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
