/* finance-core.js — Global Finance Terminal 共享核心逻辑（v1 规范）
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
  var BACKUP_VERSION = 1;

  var STALE_THRESHOLDS_MS = {
    fx: 36 * 60 * 60 * 1000,      // Frankfurter / ECB：日更，36 小时过期
    crypto: 5 * 60 * 1000,        // CoinGecko / Binance：近实时，5 分钟过期
    metal: 10 * 60 * 1000,        // gold-api：近实时，10 分钟过期
    tv: null                      // TradingView：实时/延迟以 TradingView 为准
  };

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

  /* kind: 'fx' | 'crypto' | 'metal' | 'tv'。
     返回：'日更' | '近实时' | '实时/延迟以 TradingView 为准' | '过期' | '未知' */
  function freshnessLabel(kind, fetchedAt) {
    if (kind === 'tv') return '实时/延迟以 TradingView 为准';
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

  /* 5. 备份：JSON 结构校验与构造（规范见 shared/specs/finance-terminal-v1.md） */
  function validateBackup(json) {
    var errors = [];
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      return { ok: false, errors: ['备份不是一个 JSON 对象'] };
    }
    if (json.version !== BACKUP_VERSION) errors.push('version 必须为 1，实际为 ' + String(json.version));
    if (json.app !== APP_NAME) errors.push("app 必须为 '" + APP_NAME + "'，实际为 " + String(json.app));
    if (!Array.isArray(json.watchlist)) errors.push('watchlist 必须为数组');
    else if (json.watchlist.some(function (s) { return typeof s !== 'string'; })) errors.push('watchlist 元素必须为字符串');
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
    return {
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      app: APP_NAME,
      watchlist: Array.isArray(d.watchlist) ? d.watchlist.slice() : [],
      holdings: Array.isArray(d.holdings) ? d.holdings.map(function (h) {
        return { id: h.id, symbol: h.symbol, qty: h.qty, cost: h.cost };
      }) : [],
      alerts: Array.isArray(d.alerts) ? d.alerts.map(function (a) {
        return { id: a.id, symbol: a.symbol, target: a.target, direction: a.direction, done: !!a.done };
      }) : [],
      settings: {
        baseCurrency: (d.settings && d.settings.baseCurrency) || 'USD',
        autoRefresh: !!(d.settings && d.settings.autoRefresh)
      }
    };
  }

  /* 解析备份文本/对象。失败返回 {ok:false, errors}，不抛错、不覆盖原数据。 */
  function parseBackup(text) {
    var json = null;
    try {
      json = typeof text === 'string' ? JSON.parse(text) : text;
    } catch (e) {
      return { ok: false, errors: ['JSON 解析失败：' + e.message] };
    }
    var v = validateBackup(json);
    if (!v.ok) return { ok: false, errors: v.errors };
    return {
      ok: true,
      data: {
        watchlist: json.watchlist.slice(),
        holdings: json.holdings.map(function (h) { return { id: h.id, symbol: h.symbol, qty: h.qty, cost: h.cost }; }),
        alerts: json.alerts.map(function (a) { return { id: a.id, symbol: a.symbol, target: a.target, direction: a.direction, done: !!a.done }; }),
        settings: json.settings || { baseCurrency: 'USD', autoRefresh: true }
      }
    };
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
    (watchlist || []).forEach(function (s) { rows.push(csvEscape(s)); });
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
      list.push(cols[0].trim());
    }
    if (errors.length) return { ok: false, watchlist: list, errors: errors };
    return { ok: true, watchlist: list, errors: [] };
  }

  var FinanceCore = {
    APP_NAME: APP_NAME,
    BACKUP_VERSION: BACKUP_VERSION,
    STALE_THRESHOLDS_MS: STALE_THRESHOLDS_MS,
    convertCurrency: convertCurrency,
    calcHolding: calcHolding,
    checkAlert: checkAlert,
    dataAgeMs: dataAgeMs,
    isStale: isStale,
    freshnessLabel: freshnessLabel,
    staleThresholdMs: staleThresholdMs,
    validateBackup: validateBackup,
    buildBackup: buildBackup,
    parseBackup: parseBackup,
    holdingsToCSV: holdingsToCSV,
    holdingsFromCSV: holdingsFromCSV,
    watchlistToCSV: watchlistToCSV,
    watchlistFromCSV: watchlistFromCSV
  };

  root.FinanceCore = FinanceCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = FinanceCore;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
