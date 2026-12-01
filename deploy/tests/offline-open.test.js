/* offline-open.test.js — v3.5.3 离线打开 + 两行产品名回归测试（jsdom，无真实浏览器）。
 * 用法：node tests/offline-open.test.js
 * 背景：用户要求便携版断网也能打开，且所有产品两行显示（中文名 / 英文名或代码）。
 * 模拟方式：jsdom 里没有 service worker，fetch 桩按“SW 已缓存应用文件”处理——
 * 目录 symbols.json 正常返回（代表 SW 缓存），其余一切 API 请求抛错（代表断网）；
 * localStorage 预置上次联网的缓存（汇率/加密价/贵金属/排行）与自选。
 * 断言：第二次加载（无网络）时兑换区立即显示缓存换算、顶部状态行标注离线与
 * 缓存时间；贵金属/加密价格行显示缓存价且两行名正确；排行榜显示缓存数据；
 * 搜索 SPCX 两行显示；点进黄金详情页标题两行；无任何缓存时页面不空白、不报错。
 * jsdom 未安装时跳过并明示（安装：npm install jsdom --prefix /tmp/gft-conv-repro）。
 * 真实手机 Safari 断网打开（含 service worker 首次缓存）需 Tom 实测。 */
'use strict';
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + (cond ? '' : '（' + JSON.stringify(extra) + '）'));
  cond ? pass++ : fail++;
}

const DIR = __dirname;
const catalog = require('../assets/shared/data/symbols.json');
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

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

async function main(JSDOM) {
  const html = inlineHtml();
  const now = Date.now();

  function seedAll(win) {
    const cache = {
      fx: {
        rates: { CNY: 6.6544, THB: 33.9, HKD: 7.83, JPY: 159.5, EUR: 0.914, GBP: 0.763, USD: 1 },
        kind: 'fx', source: 'Frankfurter / ECB',
        sourceUpdatedAt: new Date(now - 10 * 3600 * 1000).toISOString(),
        pairChanges: {}, savedAt: now - 1 * 3600 * 1000
      },
      crypto: { data: { bitcoin: { usd: 59000, usd_24h_change: 1.2 }, ethereum: { usd: 1640, usd_24h_change: 0.5 } }, source: 'CoinGecko', savedAt: now - 1 * 3600 * 1000 },
      metals: {
        gold: { price: 3650, sourceUpdatedAt: new Date(now - 30 * 60 * 1000).toISOString(), savedAt: now - 30 * 60 * 1000 },
        silver: { price: 43.2, sourceUpdatedAt: new Date(now - 30 * 60 * 1000).toISOString(), savedAt: now - 30 * 60 * 1000 }
      },
      markets: { data: [{ id: 'bitcoin', name: 'Bitcoin', current_price: 59000, price_change_percentage_24h: 1.2 }], source: 'CoinGecko', savedAt: now - 30 * 60 * 1000 }
    };
    win.localStorage.setItem('gft.fx-cache.v1', JSON.stringify(cache));
    win.localStorage.setItem('gft.watchlist.v1', JSON.stringify([
      { symbol: 'bitcoin', category: 'crypto', favorite: false, order: 0 },
      { symbol: 'gold', category: 'metal', favorite: false, order: 0 },
      { symbol: 'SPX', category: 'index', favorite: false, order: 0 }
    ]));
    win.localStorage.setItem('gft.settings.v1', JSON.stringify({ activeCategory: 'metal' }));
  }

  function buildDom(fetchImpl, seed) {
    return new JSDOM(html, {
      url: 'http://localhost:8000/global-finance-terminal/index.html',
      runScripts: 'dangerously',
      pretendToBeVisual: true,
      beforeParse: function (win) {
        win.fetch = fetchImpl;
        try { Object.defineProperty(win.navigator, 'onLine', { value: false, configurable: true }); } catch (e) { /* 忽略 */ }
        if (seed) seedAll(win);
      }
    });
  }
  // 断网：目录正常返回（代表 SW 缓存了应用文件），其余 API 一律抛错
  function offlineFetch(url) {
    if (String(url).indexOf('symbols.json') >= 0) return Promise.resolve({ ok: true, json: async function () { return catalog; } });
    return Promise.reject(new Error('network down'));
  }

  // ---- 场景 1：有缓存，断网第二次打开 ----
  let dom = buildDom(offlineFetch, true);
  let win = dom.window;
  await sleep(1500); // 等 refreshAll 走完失败→缓存回落
  let t = win.document.getElementById('fx-result').textContent;
  ok('断网打开兑换区显示缓存换算 665.44', t.indexOf('665.44') >= 0, t);
  ok('兑换区标离线缓存汇率', t.indexOf('离线缓存汇率') >= 0, t);
  let st = win.document.getElementById('refresh-status').textContent;
  ok('顶部状态行标注离线', st.indexOf('离线') >= 0, st);
  ok('顶部状态行标注缓存时间', st.indexOf('缓存于') >= 0, st);
  let priceHtml = win.document.getElementById('price-categories').innerHTML;
  ok('贵金属行显示黄金中文名', priceHtml.indexOf('黄金') >= 0, priceHtml.slice(0, 400));
  ok('贵金属行第二行显示 XAUUSD', priceHtml.indexOf('XAUUSD') >= 0, priceHtml.slice(0, 400));
  ok('贵金属行显示缓存价 3,650', priceHtml.indexOf('3,650') >= 0, priceHtml.slice(0, 400));
  ok('贵金属行显示人民币价 ¥781/克', priceHtml.indexOf('¥781/克') >= 0, priceHtml.slice(0, 400));
  // 切到加密分类：比特币两行名 + 缓存价
  win.document.querySelector('[data-tab="crypto"]').click();
  await sleep(100);
  priceHtml = win.document.getElementById('price-categories').innerHTML;
  ok('加密行显示比特币中文名', priceHtml.indexOf('比特币') >= 0, priceHtml.slice(0, 400));
  ok('加密行第二行显示 Bitcoin', priceHtml.indexOf('Bitcoin') >= 0, priceHtml.slice(0, 400));
  ok('加密行显示缓存价 59,000', priceHtml.indexOf('59,000') >= 0, priceHtml.slice(0, 400));
  // 排行榜：缓存数据显示 + 两行名
  let rankHtml = win.document.getElementById('rankings').innerHTML;
  ok('排行榜显示缓存的比特币', rankHtml.indexOf('比特币') >= 0, rankHtml.slice(0, 300));
  ok('排行榜第二行显示 Bitcoin', rankHtml.indexOf('Bitcoin') >= 0, rankHtml.slice(0, 300));
  // 搜索 SPCX：两行显示
  const si = win.document.getElementById('search-input');
  si.value = 'spacex';
  si.dispatchEvent(new win.Event('input', { bubbles: true }));
  await sleep(100);
  let srch = win.document.getElementById('search-results').innerHTML;
  ok('搜索 spacex 命中 SpaceX', srch.indexOf('SpaceX') >= 0, srch.slice(0, 300));
  ok('搜索结果第二行显示 SPCX', srch.indexOf('SPCX') >= 0, srch.slice(0, 300));
  // 点进黄金详情页：标题两行
  win.document.querySelector('[data-tab="metal"]').click();
  await sleep(100);
  win.document.querySelector('.price-row[data-open="gold"]').click();
  await sleep(100);
  let dn = win.document.getElementById('detail-name').innerHTML;
  ok('详情页标题第一行是黄金', dn.indexOf('黄金') >= 0, dn);
  ok('详情页标题第二行是 XAUUSD', dn.indexOf('XAUUSD') >= 0, dn);
  win.close();

  // ---- 场景 2：没有任何缓存，断网打开 —— 页面不空白、不报错 ----
  dom = buildDom(offlineFetch, false);
  win = dom.window;
  await sleep(1500);
  t = win.document.getElementById('fx-result').textContent;
  ok('无缓存断网时兑换区提示暂无缓存汇率', t.indexOf('暂无缓存汇率') >= 0, t);
  priceHtml = win.document.getElementById('price-categories').innerHTML;
  ok('无缓存断网时价格列表仍渲染（默认自选，不空白）', priceHtml.indexOf('price-row') >= 0 || priceHtml.indexOf('暂无自选') >= 0, priceHtml.slice(0, 300));
  st = win.document.getElementById('refresh-status').textContent;
  ok('无缓存断网时状态行仍标注离线', st.indexOf('离线') >= 0, st);
  win.close();
}

(async function () {
  const JSDOM = loadJsdom();
  if (!JSDOM) {
    console.log('SKIP：未找到 jsdom（安装：npm install jsdom --prefix /tmp/gft-conv-repro）');
    return;
  }
  await main(JSDOM);
  console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL 异常 ' + (e && e.stack || e)); process.exit(1); });
