/* sw-manifest.test.js — v3.5.3 service worker 缓存清单回归测试。
 * 用法：node tests/sw-manifest.test.js
 * 校验：sw.js 的 CACHE_VERSION 与版本号一致；CORE_ASSETS 包含全部应用文件
 * 且在源码树里真实存在；SHARED_ASSETS 覆盖全部共享文件（部署包路径与源码
 * 路径至少一处存在）；deploy/sw.js 与源码 sw.js 清单一致（部署包由
 * package-deploy.sh 生成后、同步时把根目录 sw.js 一并拷入 deploy/）。 */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + name + (cond ? '' : '（' + JSON.stringify(extra) + '）'));
  cond ? pass++ : fail++;
}
function eq(name, actual, expected) {
  const okk = JSON.stringify(actual) === JSON.stringify(expected);
  console.log((okk ? 'PASS' : 'FAIL') + ' ' + name + ' => ' + JSON.stringify(actual) + (okk ? '' : ' (期望 ' + JSON.stringify(expected) + ')'));
  okk ? pass++ : fail++;
}

const DIR = __dirname; // global-finance-terminal/tests
const APP = path.join(DIR, '..');
const DEPLOY = path.join(DIR, '..', '..', 'deploy');

function loadSw(swPath) {
  const sandbox = { self: { addEventListener: function () {} }, caches: {}, fetch: function () {} };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(swPath, 'utf8'), sandbox);
  return {
    version: sandbox.CACHE_VERSION,
    core: sandbox.CORE_ASSETS,
    shared: sandbox.SHARED_ASSETS,
    src: fs.readFileSync(swPath, 'utf8')
  };
}

const sw = loadSw(path.join(APP, 'sw.js'));

eq('缓存版本号为 gft-v3.5.3', sw.version, 'gft-v3.5.3');
ok('清单无绝对 URL（全部相对路径）', sw.core.concat(sw.shared.flat()).every(function (u) { return u.indexOf('http') < 0; }));
['./', 'index.html', 'assets/css/style.css', 'assets/js/config.js', 'assets/js/api.js', 'assets/js/charts.js', 'assets/js/app.js', 'assets/data/symbols.json'].forEach(function (f) {
  ok('CORE 包含 ' + f, sw.core.indexOf(f) >= 0);
});
sw.core.forEach(function (f) {
  const p = path.join(APP, f === './' ? 'index.html' : f);
  ok('CORE 文件真实存在：' + f, fs.existsSync(p), p);
});
[['base.css', 'css'], ['utils.js', 'js'], ['finance-core.js', 'js'], ['symbols.json', 'data']].forEach(function (pair) {
  const name = pair[0];
  const hit = sw.shared.some(function (pr) { return pr[0].indexOf(name) >= 0 || pr[1].indexOf(name) >= 0; });
  ok('SHARED 覆盖 ' + name, hit);
});
sw.shared.forEach(function (pr) {
  const deployP = path.join(DEPLOY, pr[0]);
  const srcP = path.join(APP, pr[1]);
  ok('共享文件至少一处存在：' + pr[0] + ' 或 ' + pr[1], fs.existsSync(deployP) || fs.existsSync(srcP));
});
ok('sw.js 注册 install 处理', sw.src.indexOf("addEventListener('install'") >= 0);
ok('sw.js 注册 activate 处理（删旧版缓存）', sw.src.indexOf("addEventListener('activate'") >= 0);
ok('sw.js 注册 fetch 处理（缓存优先）', sw.src.indexOf("addEventListener('fetch'") >= 0);
ok('sw.js 不拦截跨域 API（只处理同源）', sw.src.indexOf('url.origin !== self.location.origin') >= 0);
ok('sw.js 旧缓存只删旧版本，不每次清缓存', sw.src.indexOf("k !== CACHE_VERSION") >= 0);

if (fs.existsSync(path.join(DEPLOY, 'sw.js'))) {
  const dsw = loadSw(path.join(DEPLOY, 'sw.js'));
  eq('deploy/sw.js 版本与源码一致', dsw.version, sw.version);
  eq('deploy/sw.js CORE 清单与源码一致', dsw.core, sw.core);
  dsw.core.forEach(function (f) {
    const p = path.join(DEPLOY, f === './' ? 'index.html' : f);
    ok('deploy 内 CORE 文件真实存在：' + f, fs.existsSync(p), p);
  });
} else {
  ok('deploy/sw.js 已同步（须先跑打包 + 同步）', false, 'deploy/sw.js 不存在');
}

console.log('\n共 ' + (pass + fail) + ' 组，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
