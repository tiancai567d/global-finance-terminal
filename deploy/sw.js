/* sw.js — GFT v3.5.3 离线打开（service worker）。
 * 首次联网访问时缓存全部应用文件，之后断网也能打开页面（显示上次缓存数据，
 * 并由 app.js 标注“离线，显示上次缓存数据 + 缓存时间”）。
 * 缓存名带版本号（CACHE_VERSION），发新版时改版本号，activate 时删旧版缓存；
 * 不每次清缓存。策略：应用文件缓存优先（先给缓存、后台更新缓存）；
 * 跨域 API 请求（Yahoo / CoinGecko / gold-api 等）不拦截，由 app.js 的
 * localStorage 缓存兜底。文件与 index.html 同目录，作用域为整个便携版。
 * 路径说明：共享文件在源码里是 ../shared/...，部署包里是 assets/shared/...，
 * 两处路径都试，哪个能取到就缓存哪个（部署包由 package-deploy.sh 生成，
 * 里面的 assets/shared/data/symbols.json 不存在时用包内 assets/data/symbols.json）。 */
var CACHE_VERSION = 'gft-v3.5.3';
/* 与部署位置无关的核心文件（源码与部署包路径一致） */
var CORE_ASSETS = [
  './',
  'index.html',
  'assets/css/style.css',
  'assets/js/config.js',
  'assets/js/api.js',
  'assets/js/charts.js',
  'assets/js/app.js',
  'assets/data/symbols.json'
];
/* 共享文件：[部署包路径, 源码路径]，逐个试取，取到即缓存 */
var SHARED_ASSETS = [
  ['assets/shared/css/base.css', '../shared/css/base.css'],
  ['assets/shared/js/utils.js', '../shared/js/utils.js'],
  ['assets/shared/js/finance-core.js', '../shared/js/finance-core.js'],
  ['assets/shared/data/symbols.json', '../shared/data/symbols.json']
];

function cacheOne(cache, url) {
  return fetch(url).then(function (res) {
    if (!res || !res.ok) throw new Error('HTTP ' + (res && res.status));
    return cache.put(url, res);
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      var jobs = CORE_ASSETS.map(function (url) {
        return cacheOne(cache, url).catch(function () { /* 单个失败不阻塞安装 */ });
      });
      SHARED_ASSETS.forEach(function (pair) {
        jobs.push(
          cacheOne(cache, pair[0]).catch(function () { return cacheOne(cache, pair[1]); }).catch(function () { /* 两处都没有就跳过 */ })
        );
      });
      return Promise.all(jobs);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('gft-') === 0 && k !== CACHE_VERSION;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; /* 跨域 API 不拦截 */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_VERSION).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        if (cached) return cached;
        if (req.mode === 'navigate') return caches.match('index.html');
        throw new Error('offline');
      });
      /* 有缓存先给缓存、后台更新；没缓存等网络，网络失败时导航请求回退到首页 */
      return cached || network;
    })
  );
});
