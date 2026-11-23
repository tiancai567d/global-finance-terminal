# CHECK.md — 本地自查记录（2026-11-24）

自查方法：`cd ~/workspace/projects && python3 -m http.server 8123`，
再用 `curl` 逐个检查；JS 用 `node --check`；外部 API 用 `curl` 直接验证。

## 1. 本地 HTTP 检查（全部通过）

| 文件 | HTTP | 结果 |
|---|---|---|
| `global-finance-terminal/` | 200 | 通过 |
| `global-finance-terminal/index.html` | 200 | 通过 |
| `global-finance-terminal/assets/css/style.css` | 200 | 通过 |
| `global-finance-terminal/assets/js/config.js` | 200 | 通过 |
| `global-finance-terminal/assets/js/api.js` | 200 | 通过 |
| `global-finance-terminal/assets/js/app.js` | 200 | 通过 |
| `global-finance-terminal/assets/js/charts.js` | 200 | 通过 |
| `shared/css/base.css` | 200 | 通过 |
| `shared/js/utils.js` | 200 | 通过 |
| `shared/README.md` | 200 | 通过 |
| `global-finance-terminal/README.md` | 200 | 通过 |

注：服务根目录为 `~/workspace/projects`，这样 `index.html` 引用的
`../shared/css/base.css` 与 `../shared/js/utils.js` 才能解析。
部署时须把 `shared/` 与项目文件夹同级一起上传（README 已说明）。

## 2. JS 语法检查（全部通过）

`node --check` 通过：`shared/js/utils.js`、`assets/js/config.js`、
`assets/js/api.js`、`assets/js/app.js`、`assets/js/charts.js`。

## 3. 无硬编码假价格 / 无 TODO 占位价格（通过）

`grep -rn "TODO|FIXME|模拟|fake price|12345|99999"` 仅命中 4 处声明性文字，
均为“不使用模拟数据 / 未用模拟价代替”的说明，无任何硬编码价格、无 TODO 占位。

## 4. 外部数据源实测（检查当时均可达）

| 来源 | URL | 检查结果 |
|---|---|---|
| Frankfurter | https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY,EUR | 通过，返回 `date 2026-11-23`，USD/CNY 6.6647（检查时实时值，未写入代码） |
| CoinGecko | https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true | 通过，返回 BTC / ETH 价格与 24h 涨跌（检查时实时值，未写入代码） |
| gold-api | https://api.gold-api.com/price/XAU | 通过，返回 XAU 价格（检查时实时值，未写入代码） |
| er-api（备用汇率） | https://open.er-api.com/v6/latest/USD | 通过，HTTP 200 |

以上价格仅为自查当时的实测快照，不作为页面默认值；页面每次打开均重新请求接口。

## 5. 未在本地验证的项（需上线/浏览器中确认）

- TradingView widgets（Ticker Tape / Advanced Chart / Symbol Overview）：
  需在浏览器打开页面确认渲染，本地 `curl` 只能确认脚本 URL 存在，无法确认 widget 渲染。
  如无法访问 tradingview.com，页面会显示加载失败提示，不影响汇率/加密货币功能。
- 浏览器通知（Notification API）与 localStorage 持久化：需在真实浏览器中操作确认。
- CoinGecko 免费版频率限制：60 秒自动刷新已设为保守间隔，频繁手动刷新仍可能触发限流，
  届时页面显示“不可用”，属预期行为。

---

# v2 检查（2026-11-24）

## 6. 共享核心与规范

- `shared/js/finance-core.js`：纯函数，无 DOM / fetch / localStorage；
  浏览器 `window.FinanceCore` 与 Node `require()` 双通道，`node --check` 通过。
- `shared/specs/finance-terminal-v1.md`：JSON Schema、CSV 格式、API 规范、
  标注规则、不依赖 Muse 清单已写入；核心逻辑以 finance-core.js + 本规范为准。
- app.js 已改为调用 `FinanceCore.convertCurrency / calcHolding / checkAlert /
  freshnessLabel / isStale / buildBackup / parseBackup / holdingsToCSV /
  holdingsFromCSV / watchlistToCSV / watchlistFromCSV`；grep 确认 app.js
  内已无重复的换算/持仓/预警手写计算。

## 7. Node 单元测试（全部通过）

`node tests/finance-core.test.js`：**33 组，通过 33，失败 0**。
覆盖换算 5 组（含 USD→CNY 100→700、EUR→THB、未知货币/无效金额返回 null）、
持仓 4 组（盈利/亏损/零成本/无价不估算）、预警 5 组、新鲜度 8 组、
备份 JSON 往返 6 组、CSV 往返 5 组。

## 8. 本地 HTTP 检查（v2，全部通过）

`python3 -m http.server 8124` + curl，14 个文件全部 HTTP 200：
`global-finance-terminal/`、index.html、assets/css/style.css、
assets/js/config.js、api.js、app.js、charts.js、tests/finance-core.test.js、
shared/js/finance-core.js、shared/js/utils.js、shared/css/base.css、
shared/specs/finance-terminal-v1.md、README.md、CHECK.md。
（注：测试服务器已停止，端口 8124 已释放。）

## 9. 外部数据源实测（v2，2026-11-23T18:42:46Z）

| 来源 | 结果 |
|---|---|
| Frankfurter | 通过，`date 2026-11-23`，USD/CNY 6.6647、EUR 0.91416、THB 34.045 |
| CoinGecko BTC/ETH | 通过，BTC 61302 USD（+1.07%）、ETH 1736.98 USD（+1.37%） |
| gold-api XAU | 通过，3648.30 USD |
| er-api 备用 | HTTP 200 |
| TradingView 图表脚本 | HTTP 200 |
| Binance 备用 BTCUSDT | **失败：`Service unavailable from a restricted location`（本机出口网络受限），备用路径未实测通过** |

以上价格仅为自查当时的实测快照，不作为页面默认值。

## 10. v2 未在本地验证的项

- 浏览器端：数据备份区的文件导入/导出点击操作、localStorage 持久化、
  浏览器通知弹出、TradingView widget 渲染，均需真实浏览器确认。
- 线上部署：尚未在 GitHub Pages / Vercel / Netlify / Cloudflare Pages 部署过。
- Binance 备用在用户浏览器所在地是否可用，待确认。
- 详见 DETACHMENT-TEST.md（逐项分级：已实现 / 部分实现 / 无法实现）。
