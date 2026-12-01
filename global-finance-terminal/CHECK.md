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

---

# v3 检查（2026-11-24 03:22 CST，2026-11-23T19:22:16Z）

设计依据：`docs/DESIGN-v3.md`（Tom 已确认）；规范：`shared/specs/finance-terminal-v2.md`。
只改便携版与共享文件，未碰 Muse Space，未碰 `personal-infrastructure-hq/`。

## 11. 规范 v2 与产品目录

- `shared/specs/finance-terminal-v2.md`：7 分类枚举、自选对象格式、settings 新增字段、
  预警状态统一（active/paused/triggered）、备份 version 2（导入同时接受 v1 与 v2）、
  符号命名空间映射表（便携版 ↔ Space 版，未在表里原样保留并标注“未映射”）。
- `shared/data/symbols.json` 与 `global-finance-terminal/assets/data/symbols.json`
  两份内容完全一致（`diff` 无差异）：共 258 条——指数 19（含创业板指、恒生科技；
  原油 2 在指数分类下“商品”小节）、外汇 15、美股 60、中国股票 100、香港股票 50、
  加密货币 12、贵金属 2；symbol 唯一；中文名都有拼音（英文名条目 COIN/DDOG/SHOP/
  Chainlink 除外）；无价格字段（目录只做搜索与展示）。
- 便携版加载目录先试 `../shared/data/symbols.json`，失败回退包内
  `assets/data/symbols.json`；两者都失败时用内置最小目录（8 条），页面不白屏。

## 12. Node 单元测试（全部通过）

- `node tests/finance-core.test.js`：**36 组，通过 36，失败 0**（已升级到 v2 预期）。
- `node tests/finance-core-v3.test.js`：**153 组，通过 153，失败 0**（v3.4：目录 258 条，
  含全分类拼音模糊搜索 22 组、Yahoo 涨跌幅与排行榜过滤 10 组、新加密符号映射 2 组、
  Yahoo 拼表扩展到 14 对）。
  覆盖：目录规模与唯一性 10 组；搜索中国股票 7 组（代码/中文名/拼音全拼/首字母/
  交易所/宁德时代/比亚迪）、港股 5 组（0700.HK/0700/中文名/英文名）、美股 4 组、
  其余分类 4 组、边界 2 组；排序 4 组；v1→v2 迁移 10 组；符号映射 10 组；
  预警状态统一 5 组；合并去重导入 10 组（含重复导入同一份备份 imported=0 回归项）。
- 测试中发现并修复 3 个真问题：加密 code 改为 Ticker（BTC 才能搜到）、中文名排序
  改拼音序（localeCompare zh-CN）、USDCNY 反向映射优先 v2 形式（原返回旧 id fx-usd-cny）。

## 13. 真实 Space 备份迁移验证

- 用 `docs/backup-space-v1-20261124.json`（Space v1 导出，持仓 BTC-USD qty 1 cost 65000，
  自选 5 条）实测：`FC.parseBackup` ok；迁移后自选
  USD/CNY(fx)、ethereum/solana/ripple/bitcoin(crypto)，持仓 bitcoin qty 1 cost 65000；
  `mergeBackup` 首次导入 5 自选 + 1 持仓，**重复导入 imported 0 / skipped 全部**（去重回归通过）。
- 存储键名未变（gft.watchlist.v1 / holdings.v1 / alerts.v1），新增 gft.settings.v1；
  旧字符串自选、done 布尔预警、Space 式符号在读取时归一化，不删除不重置。

## 14. 本地 HTTP 检查（v3，全部通过）

`python3 -m http.server 8125` + curl，20 个文件全部 HTTP 200：
`global-finance-terminal/`、index.html、assets/css/style.css、config.js、api.js、
app.js、charts.js、assets/data/symbols.json、tests/finance-core.test.js、
tests/finance-core-v3.test.js、shared/js/finance-core.js、shared/js/utils.js、
shared/css/base.css、shared/data/symbols.json、shared/specs/finance-terminal-v1.md、
shared/specs/finance-terminal-v2.md、README.md、CHECK.md、DETACHMENT-TEST.md、
docs/DESIGN-v3.md。（测试服务器已停止，端口 8125 已释放。）

## 15. 外部数据源实测（v3，2026-11-23T19:22Z）

| 来源 | 结果 |
|---|---|
| Frankfurter | 通过，`date 2026-11-23`，USD/CNY 6.6647 |
| CoinGecko BTC | 通过，HTTP 200 |
| gold-api XAU | 通过，HTTP 200 |
| er-api 备用 | 通过，HTTP 200 |
| TradingView 图表脚本 | 通过，HTTP 200 |
| Binance 备用 BTCUSDT | **失败：HTTP 451 地域限制（与 v2 结论一致），备用路径未实测通过** |

以上价格仅为自查当时的实测快照，不作为页面默认值。

## 16. v3 未在本地验证的项

- 浏览器端：7 分类展开/收起/排序、详情页图表与时间范围切换、持仓/预警编辑、
  搜索框操作、localStorage 持久化、文件导入/导出点击操作、浏览器通知弹出、
  TradingView widget 渲染，均需真实浏览器确认（无浏览器实测环境）。
- 线上部署：尚未在 GitHub Pages / Vercel / Netlify / Cloudflare Pages 部署过；
  deploy/ 由打包脚本生成并同步，见第 17 节。
- Binance 备用在用户浏览器所在地是否可用，待确认。
- 便携版股票/指数行无直连数字价（列表行显示“图表查看”，详情页看 TradingView 图表），
  这是便携版本地限制，Space 版有报价服务；排行榜实际只排加密货币（其余分类无涨跌幅数据时明确说明）。
- 详见 DETACHMENT-TEST.md v3 重测（逐项分级：已实现 / 部分实现 / 无法实现）。

## 17. 打包验证（v3）

`bash personal-infrastructure-hq/scripts/package-deploy.sh global-finance-terminal /tmp/gft-v3-deploy`
验证通过后，按 `.github/workflows/pages.yml` 约定把自包含包内容同步到 `deploy/`（不手工改 deploy/ 文件）。
（打包结果见提交说明与 DETACHMENT-TEST.md v3 第 7 项。）

## 18. v3.1 测试（全部通过）

- `node --check`：全部 JS 通过（finance-core.js、api.js、app.js、config.js、charts.js、utils.js）。
- `node tests/finance-core.test.js`：36 组全过。
- `node tests/finance-core-v3.test.js`：**106 组全过**（原 75 组 + v3.1 新增 31 组：
  Yahoo 解析 8 组、Yahoo 拼表 13 组、intraday 新鲜度 7 组等）。
- `node tests/fx-fallback.test.js`：**25 组全过**（桩 fetch：Yahoo 全成功 / 部分成功
  KRW 用 Frankfurter 补全 / Yahoo 全失败回落 Frankfurter / 三路全失败 ok:false）。
- `LIVE_FX=1 node tests/fx-fallback.test.js`：**29 组全过**。实网两次均走 Yahoo 主源：
  `kind=intraday source=Yahoo Finance CNY=6.6548 updatedAt=2026-11-24 01:10 UTC`
  （两次更新时间分别为 01:10:48 与 01:10:57，刷新后确实更新）。注意：同机 curl 曾对
  Yahoo 返回 429，Yahoo 可能按客户端限流，浏览器端仍需 Tom 确认。
- 旧 `.cat` 类名已无残留（grep 确认）；纵向标签页为 `.price-tabs` / `.tab` /
  `.tab-head` / `.tab-panel`，`aria-expanded` 随展开状态切换。

## 19. 本地 HTTP 检查（v3.1，全部通过）

`python3 -m http.server 8131` + curl，20 个文件全部 HTTP 200：`global-finance-terminal/`、
index.html、assets/css/style.css、config.js、api.js、app.js、charts.js、
assets/data/symbols.json、tests/finance-core.test.js、tests/finance-core-v3.test.js、
tests/fx-fallback.test.js、shared/js/finance-core.js、shared/js/utils.js、
shared/css/base.css、shared/data/symbols.json、shared/specs/finance-terminal-v2.md、
README.md、CHECK.md、DETACHMENT-TEST.md。（测试服务器已停止，端口 8131 已释放。）

## 20. v3.1 未在本地验证的项

- 浏览器端：Yahoo 日内价在真实浏览器里的可用性（可能被限流/拦截）、纵向标签页
  的点按展开/收起、搜索/收藏/排序在新版标签页下的操作、TradingView widget 渲染、
  localStorage 持久化，均需真实浏览器确认（无浏览器实测环境）。
- 线上部署：尚未在 GitHub Pages / Vercel / Netlify / Cloudflare Pages 部署过；
  deploy/ 由打包脚本生成并同步，见第 17 节。
- Binance 备用在用户浏览器所在地是否可用，待确认。
- 详见 DETACHMENT-TEST.md v3.1 重测（逐项分级：已实现 / 部分实现 / 无法实现）。

## 21. v3.2 测试（全部通过）

- `node --check`：全部 JS 通过（finance-core.js、api.js、app.js、config.js、charts.js、utils.js）。
- `node tests/finance-core.test.js`：36 组全过。
- `node tests/finance-core-v3.test.js`：**118 组全过**（原 106 组 + v3.2 新增 12 组：
  `chineseDisplayName`：比特币/以太坊/索拉纳/贵州茅台/腾讯控股、阿里巴巴去末尾代码、
  布伦特原油去括号、美元指数去括号 ETF、无中文名不编造、德国 DAX/万科 A 不变、空名）。
- `node tests/fx-fallback.test.js`：**25 组全过**（未改汇率逻辑，重跑确认）。
- 旧 `.tab` / `.tab-head` / `.tab-panel` / `.tab-toggle` 类名与 `collapsedCategories`
  在价格区的引用已无残留（grep 确认）；`collapsedCategories` 仅保留在
  `finance-core.js` 默认设置与设置归一化里（旧备份兼容），不再驱动价格区展示。
- 排行榜中文名抽查（Node 模拟 CoinGecko 英文名 + 目录中文名）：比特币、以太坊、
  索拉纳、币安币、瑞波币、狗狗币、贵州茅台、腾讯控股、阿里巴巴、布伦特原油、
  美元指数，全部正确。

## 22. v3.2 未在本地验证的项

- 浏览器端：横向标签的点按切换与横向滑动、排行榜中文名在真实页面上的显示、
  搜索/收藏/排序在新版标签下的操作、TradingView widget 渲染、localStorage 持久化、
  文件导入导出点击操作、浏览器通知弹出，均需真实浏览器确认（无浏览器实测环境）。
- 线上部署：尚未在 GitHub Pages / Vercel / Netlify / Cloudflare Pages 部署过；
  deploy/ 由打包脚本生成并同步，见第 17 节。
- 详见 DETACHMENT-TEST.md v3.2 重测（逐项分级：已实现 / 部分实现 / 无法实现）。

## 23. v3.3 视觉重做（XE 色系，去 AI 感）

- 配色实测来源：2026-11-25 抓 https://www.xe.com/en-us/ 及其样式表
  `/_next/static/css/12761400ccbf3ffd.css`，取设计 token 原值：XE 主蓝 #0533ff
  （--color-xe-primary-500，出现 27 次）、深藏青 #09104e、深蓝 #010958、
  正文 #09090a、次要文字 #6c6d70、分隔线 #edeff3、分区底 #f5f6f8、
  涨 #009256、跌 #d60009。色值与来源写进 `style.css` 顶部注释。
- 改动：只改 `assets/css/style.css`（白底浅色、:root 覆盖 base.css 深色变量、
  扁平按钮/标签/输入、圆角 ≤8px、字号四档）与 `index.html` 4 处标题文案
  （去掉 ①②③④ 编号）；不改任何 JS 逻辑、数据结构、存储键名、备份格式；
  `shared/css/base.css` 未动。
- 检查：`style.css` 无渐变/毛玻璃/阴影/深色值残留（grep 确认，仅剩
  `box-shadow:none` 一处显式清零）；`node --check` 全部 JS 通过；
  测试 finance-core 36 组、finance-core-v3 118 组、fx-fallback 25 组全过；
  本地 http.server 全部文件 200。

## 24. v3.3 未在本地验证的项

- 浏览器端：XE 色系浅色界面的真实渲染效果（白底对比、蓝按钮、标签下划线、
  手机端横向标签滑动）未在真实浏览器验证，需 Tom 打开页面确认。
- 线上部署：尚未在 GitHub Pages / Vercel / Netlify / Cloudflare Pages 部署过；
  deploy/ 由打包脚本生成并同步，见第 17 节。
- 详见 DETACHMENT-TEST.md v3.3 重测。

## 25. v3.4 测试（全部通过）

- `node --check`：全部 JS 通过（finance-core.js、api.js、app.js、config.js、charts.js、utils.js）。
- `node tests/finance-core.test.js`：36 组全过。
- `node tests/finance-core-v3.test.js`：**153 组全过**（原 118 组 + v3.4 新增 35 组：
  目录规模更新、拼音全分类搜索 22 组、Yahoo 涨跌幅与排行榜过滤 10 组、
  新加密符号映射 2 组、Yahoo 拼表扩展到 14 对）。
- `node tests/fx-fallback.test.js`：**25 组全过**（汇率逻辑未改，重跑确认）。
- `node tests/yahoo-quotes.test.js`：**9 组全过**（桩 fetch：价格/涨跌幅计算、
  失败标的与无上一收盘价的标的省略、不编造）。
- `LIVE_YAHOO=1 node tests/yahoo-quotes.test.js`：**15 组全过**。实网取到 53/53：
  AAPL 354.07（+1.43%）、600519.SS 1450.09（-0.68%）、0700.HK 345（+1.00%）、
  SPX 7201.09（-0.50%）、上证指数 3513.65（-0.98%）、创业板指 2263.62（-0.67%）。
  测试中发现并修复 2 个真问题：`quoteChangePct(null, …)` 因 `Number(null)===0`
  算出 -100%（改为先排除 null/undefined）；测试断言误把深证成指的 Yahoo 代码
  399001.SZ 当目录 symbol（目录 symbol 是 SZI）。
- 搜索抽查（任务指定）：搜“pingguo”找到苹果、“tengxun”找到腾讯控股、
  “maotai”找到贵州茅台、“bitcoin”找到比特币、“0700”找到腾讯控股，全部通过。
- 本地 http.server：11 个文件全部 200。
- 目录两份 `diff` 一致：258 条（指数 19、外汇 15、美股 60、A股 100、港股 50、
  加密 12、贵金属 2），中文名拼音全补齐。

## 26. v3.4 未在本地验证的项

- 浏览器端：模糊搜索的实际输入体验、排行榜多分类显示与分类筛选隐藏、Yahoo 排行价
  在浏览器里的可用性（可能被限流/拦截；失败的标的不进榜，不留空行）、TradingView
  widget 渲染、localStorage 持久化、文件导入导出点击操作、浏览器通知弹出，
  均需真实浏览器确认（无浏览器实测环境）。
- 线上部署：尚未在 GitHub Pages / Vercel / Netlify / Cloudflare Pages 部署过；
  deploy/ 由打包脚本生成并同步，见第 17 节。
- 详见 DETACHMENT-TEST.md v3.4 重测。

## 27. v3.5 测试（全部通过）

- `node --check`：finance-core.js、api.js、app.js、config.js 全部通过。
- `node tests/converter.test.js`：**50 组全过**（桩 fetch：货币搜索、含加密换算、
  可选列表、离线缓存状态、汇率补全链 Yahoo 成功 / Yahoo 失败 / 三路全失败）。
  搜索抽查（任务指定）：搜“meiyuan”找到美元、“taizhu”找到泰铢、
  “bjtb”找到比特币、“bitcoin”找到比特币，全部通过；另抽查“linjite”→林吉特、
  “ouyuan”→欧元、“xintaibi”→新台币、“美元”→美元全部通过。
  换算抽查：100 美元 = 665 人民币、1 比特币 = 399000 人民币（币价 60000 美元）、
  1 比特币 = 20 以太坊（币价 3000 美元），全部通过；无价返回 null，不编造。
- `LIVE_CONVERTER=1 node tests/converter.test.js`：**40 组全过**。实网 getFxRates
  ok，汇率表覆盖 ≥150 种（调试复核 165 种，补全 151 种，来源
  Frankfurter / ECB、open.er-api.com）；USD/CNY、USD/THB 为数字。
  注意：第一次实网跑时补全请求瞬时失败一次（只剩 Yahoo 14 对），重跑即通过；
  补全失败时按设计优雅降级为仅主源货币，不编造、不报错中断。
- `node tests/finance-core.test.js`：**36 组全过**；`node tests/finance-core-v3.test.js`：
  **153 组全过**；`node tests/fx-fallback.test.js`：**25 组全过**；
  `node tests/yahoo-quotes.test.js`：**9 组全过**（核心逻辑未动，重跑确认）。
- 货币名表核对：`CURRENCY_NAMES` 166 条与 er-api 全表逐一核对，无缺失、无多余；
  CLF 无中文名，显示英文名 + 代码，不编造。
- 测试中发现并修复 1 个真问题：子序列匹配分值高于 1 位容错，导致“bjtb”先命中
  巴基斯坦卢比（bajisitanlubi 含子序列）；已把容错匹配分值提到子序列之上，
  “bjtb”现正确首选比特币。另修复测试本身 1 处笔误（断言用的 RATES 里本就有 THB）。
- 本地 http.server：15 个文件全部 200（含新增 tests/converter.test.js）。

## 28. v3.5 未在本地验证的项

- 浏览器端：兑换搜索框的实际输入体验（手机端键盘/下拉）、离线缓存的真实断网
  表现（断网后刷新页面、退出重进、缓存超过 7 天的提示）、无缓存断网的提示、
  localStorage 持久化、TradingView widget 渲染、文件导入导出点击操作、浏览器通知
  弹出，均需真实浏览器确认（无浏览器实测环境），需 Tom 打开页面并实际断网测试。
- 线上部署：尚未在 GitHub Pages / Vercel / Netlify / Cloudflare Pages 部署过；
  deploy/ 由打包脚本生成并同步，见第 17 节。
- 详见 DETACHMENT-TEST.md v3.5 重测。

## 29. v3.5-fix 自选更新后消失（2026-11-25，用户反馈）

- 根因（jsdom 端到端复现，真实 app.js + 真实目录，脚本 /tmp/gft-repro/repro.js）：
  A. 主因：当前选中分类只存在内存 `state.activeCategory`（app.js:12），从不持久化；
  每次重载都回到“指数”标签，用户加在其它分类的产品看似消失（存储里其实还在，
  复现：加 TSLA + 300750.SZ 后重载，存储 15 条都在，默认页看不到特斯拉/宁德时代）。
  B. `renderPrices` 按 `(w.category || categoryOf(symbol)) === catId` 过滤；分类为空且
  不在当前目录里的产品 7 个标签都匹配不上，被静默丢弃（复现：OLD-CODE-XYZ 在任意
  标签页都不可见）。
  C. 存储 JSON 损坏时 `store.get` 吞掉解析错误返回 null，`getWatchlist` 误判为“从未
  存过”而写入种子默认，覆盖用户数据（复现：损坏值被改写为 13 条种子默认）。
  D. localStorage 不可用时 `set` 静默失败，每次加载都重新种子。
- 修复（只改便携版与共享文件；未碰 Space、Xe 视觉、汇率/持仓/预警/排行逻辑）：
  - `shared/js/utils.js`：store 加内存兜底（localStorage 不可用时本次会话内可读写）
    与 `has(key)`（区分“键不存在”与“键存在但解析失败”）。
  - `shared/js/finance-core.js`：新增 `loadWatchlist(raw, hasKey, defaults)`（种子只在
    键不存在时返回、损坏时返回 [] 且不写回）、`effectiveWatchlistCategory` 与
    `groupWatchlistByCategory`（已存分类优先、其次查目录、都没有进 'other' 桶，永不
    丢弃）；`normalizeSettings` 新增 `activeCategory`（合法值保留，非法兜底指数）。
  - `assets/js/app.js`：`getWatchlist` 走 `loadWatchlist`；`renderPrices` 按分组渲染，
    有目录外产品时多出“其他”标签（行内标“目录外”，来源行标注目录外产品原名保留），
    切换标签时把 `activeCategory` 存入设置，`init` 时恢复；“其他”标签不可排序移动。
- 验证：`node --check` 全部 JS 通过；新回归 `tests/watchlist-persist.test.js` **28 组
  全过**（种子只写一次、添加→模拟更新→读回仍在、损坏存储不被覆盖、v1 字符串迁移、
  目录外产品进 other、已存分类优先、activeCategory 持久化、localStorage 不可用兜底）；
  现有测试重跑全过：finance-core 36 组、finance-core-v3 153 组、fx-fallback 25 组、
  yahoo-quotes 9 组、converter 50 组；jsdom 端到端重跑修复后代码：重载后恢复美股标签
  特斯拉可见、“其他”标签含 OLD-CODE-XYZ 且标目录外、损坏原值保留未被改写。
- 本地 http.server：8 个文件全部 200（含新增 tests/watchlist-persist.test.js）。
- 未验证：真实浏览器里的标签恢复与“其他”标签点按（jsdom 已验逻辑，需 Tom 在页面上确认）。
- 另注意：localStorage 按源（域名+端口）隔离——若用不同地址/端口打开页面，自选互不
  可见，看起来也像“消失”，这是浏览器机制不是 bug；请固定用同一个部署地址打开。

## §30 v3.5.1 黄金人民币价（元/克，2026-11-29）
- 只加黄金，不动白银：贵金属列表黄金行在美元价（美元/盎司）之外另显人民币价，
  详情页黄金同步显示（同一换算逻辑）。
- 换算：人民币价 = 美元价 ÷ 31.1034768（1 金衡盎司 = 31.1034768 克）× USD/CNY，
  USD/CNY 用兑换区同一张汇率表（state.fx.rates，优先日内价；离线时为缓存汇率，
  标注里加“离线缓存汇率”）。显示格式“¥780/克”，小字标注“按 USD/CNY 6.6449 换算，
  黄金来源 gold-api”。实测数验证：3650 ÷ 31.1034768 × 6.6449 = 779.78 → ¥780/克。
- 无价处理：汇率取不到显示“暂无人民币价”，不编造数字；金价本身取不到/过期时
  整行按现有“不可用”/“数据过期”处理，不显示人民币价。
- 改动：`shared/js/finance-core.js` 新增纯函数 `goldCnyPerGram`（无效值返回 null）
  与常量 `TROY_OUNCE_GRAMS`；`assets/js/app.js` 新增 `goldCnyInfo()`，`rowHtml`
  与 `renderDetailHeader` 各加一处显示；`index.html` 详情页新增 `#detail-gold-cny` 容器。
- 验证：`node --check` 全部 JS 通过；`tests/finance-core-v3.test.js` 新增 9 组
  （3650 × 6.6449 ≈ 780、精确值 779.78、汇率/金价缺失/0/负数均为 null），153 组
  → 162 组全过；其余测试重跑全过：finance-core 36 组、fx-fallback 25 组、
  yahoo-quotes 9 组、converter 50 组、watchlist-persist 28 组。
- 本地 http.server：11 个文件全部 200。
- 未验证：真实浏览器里的黄金行与详情页人民币价显示（需 Tom 在页面上确认）。

## §31 v3.5.1-fix2 兑换区入口：每次都显示过期、刷新前无显示（2026-11-29）

- 用户反馈：每次进入兑换区都显示“数据已过期要重新刷新”，刷新之前什么都不显示。
- 根因（jsdom 端到端复现，真实 app.js，复现脚本 /tmp/gft-conv-repro/repro.js）：
  A. 入口不读缓存（主因）：`init` 只调 `refreshAll()`，缓存 `gft.fx-cache.v1`
     只在网络取价失败后才回落使用；刷新完成前兑换区只有“加载汇率中…”，无数字。
     复现：1 小时前缓存 + 网络 1.5s 后失败，进入 300ms 后 `#fx-result` 仍为
     “加载汇率中…”。
  B. Frankfurter asOf 取 rates 日期 00:00：比 ECB 实际发布时间（约 16:00 CET）
     早约 16 小时，刚取回的日更价每天下午/周末即被判过期（36h 阈值）。实测：
     周日 2026-11-29 10:00 CST，Frankfurter 最新日期为上周五 2026-11-27，
     00:00 asOf 距今 50.0h（判过期），16:00 CET asOf 距今 35.0h（未过期）；
     Yahoo USDCNY 同期仅 4.5h，说明主源本身新鲜，过期全由 asOf 错算导致。
  C. 默认到账货币 CNY 丢失：`init` 在选项生成前设 `to.value='CNY'` 不生效，
     `renderConverterOptions` 又取列表首项，兑换默认变成 USD→USD。
- 修复（只改便携版与共享文件；未碰 Space、Xe 视觉、汇率/持仓/预警/排行逻辑）：
  - `assets/js/app.js`：抽出 `applyFxCache()`（缓存读入 state，离线态；
    刷新失败回落与入口共用）；`init` 先读缓存、重建兑换列表、立即 `renderConverter()`
    显示缓存换算（标“离线缓存汇率，仅供参考”与缓存时间），再由 `refreshAll()`
    后台静默刷新；无缓存时仍显示“加载汇率中…”，不提前报“暂无缓存汇率”。
  - `assets/js/api.js`：`fetchFrankfurterRates` 的 `sourceUpdatedAt` 改为
    rates 日期当天 16:00 CET（`T16:00:00+01:00`），即 ECB 参考价发布时间。
  - `assets/js/app.js`：`renderConverterOptions` 无已选值时按默认货币对选中
    （从 USD、到 CNY），不再取列表首项；`renderConverter` 离线分支按源更新时间
    36h 判定，真过期才追加“数据已过期，请点手动刷新”（数字照常显示），超 7 天
    仍提示“缓存较旧”；在线分支过期时同样追加提示，且备用源标签不再把“过期”
    盖成“日更（备用）”。36h 阈值与 7 天提示均未改。
- 验证：`node --check` 全部 JS 通过；新回归 `tests/converter-entry.test.js`
  **25 组全过**（Part 1：Frankfurter asOf 为 15:00 UTC、周五日更价周日上午未过期、
  旧 00:00 asOf 会判过期、1h/10h 不过期、40h 过期、8 天提示较旧；
  Part 2 jsdom 真实 app.js：进入 300ms 即显缓存 665.44 并标离线缓存、默认 USD→CNY、
  40h 缓存仍显数字并提示过期、8 天缓存提示较旧且仍显数字、无缓存时显示加载中、
  点手动刷新后更新为新价 660.00 并标刷新后更新）；现有测试重跑全过：
  finance-core 36 组、finance-core-v3 162 组、fx-fallback 25 组、yahoo-quotes 9 组、
  converter 50 组、watchlist-persist 28 组。
- 本地 http.server：12 个文件全部 200（含新增 tests/converter-entry.test.js）。
- 过渡说明：修复前已存的缓存里 `sourceUpdatedAt` 仍是旧 00:00 值，首次进入可能
  仍提示一次过期（数字照常显示）；下一次取价成功即按新 16:00 CET 重写缓存，
  此后不再误判。
- 未验证：真实浏览器里的进入即显缓存、点手动刷新后的实际显示（jsdom 已验逻辑，
  需 Tom 在页面上确认）；jsdom 依赖在 /tmp/gft-conv-repro/node_modules（临时目录，
  丢了可重装：npm install jsdom --prefix /tmp/gft-conv-repro）。

## §32 v3.5.2 目录新增 4 只 2026 年重大 IPO（2026-11-29）
- 背景：Tom 报 SpaceX 搜不到，自查发现目录是静态清单，会漏掉新上市公司；已立规矩：每次改目录或用户报搜不到时，先联网核实最新上市状态再回答，改完自己实测搜索 + 报价 + 读回数据再汇报。SpaceX 已于 2026-06-12 在纳斯达克上市（SPCX，IPO 价 $135，史上最大 IPO）；自查又发现另外 3 个 2026 年重大 IPO 也缺失且可报价，一并补进。Cerebras（CBRS）Space 报价服务取不到价（Yahoo 有），暂未加。
- 新增（美股分类，shared 与便携版两份 symbols.json 同步，diff 一致；目录 258→262，美股 60→64）：
  - SPCX：SpaceX 太空探索技术公司，Space Exploration Technologies Corp.，Nasdaq，拼音 spacex tai kong tan suo ji shu gong si；2026-06-12 上市，IPO $135。
  - ANT：Anthropic，Anthropic, PBC，Nasdaq，拼音 anthropic（中文译名不确定，只用英文名 + 拼音）；2026-11-19 上市。
  - SKHY：SK海力士，SK hynix Inc.，Nasdaq，拼音 sk hai li shi；2026-07-10 上市（ADR）。
  - BSP：Bending Spoons，Bending Spoons S.p.A.，Nasdaq，拼音 bending spoons（中文译名不确定，只用英文名 + 拼音）；2026-07-01 上市。
- 验证：`node --check` 全部 JS 通过；真实 searchCatalog 验 9 种输入全部命中且目标排第一（spacex/SPCX/太空探索/tai kong→SPCX；ant→ANT；SKHY/hailishi/海力士→SKHY；BSP/bending→BSP）；Yahoo 实网取价全部成功：SPCX $133.59（+4.83%）、ANT $91.88、SKHY $119.50、BSP $45.03；现有测试重跑全过：finance-core 36 组、finance-core-v3 171 组（162 + SPCX 4 组 + 新增 5 组）、fx-fallback 25 组、yahoo-quotes 9 组、converter 50 组、watchlist-persist 28 组、converter-entry 25 组。
- 本地 http.server：10 个文件全部 200。
- 未验证：真实浏览器里的搜索框输入与 SPCX 等四只的价格行显示（需 Tom 在页面上确认）。

## §33 v3.5.3 离线打开 + 两行产品名（2026-12-01）
- 背景：Tom 要求便携版断网也能打开；所有金融产品两行显示（第一行中文名，第二行英文名或缩写），Space 与便携版都改（Space 由主 agent 另改，本版只做便携版）。
- 改动 1 — 离线打开：新增 `sw.js`（与 index.html 同目录，作用域整个便携版），首次联网访问缓存全部应用文件（index.html、全部 CSS/JS、symbols.json 两份）；策略为应用文件缓存优先（先给缓存、后台更新），跨域 API 不拦截（由 localStorage 缓存兜底）；缓存名 `gft-v3.5.3` 带版本号，更新后旧缓存失效（activate 只删旧版 `gft-*`，不每次清缓存）。`app.js` init 注册 SW（仅 http(s)，file:// 与 jsdom 下跳过）。断网数据：汇率/加密价沿用 v3.5 的 `gft.fx-cache.v1`，新增贵金属价与 CoinGecko 排行列表进同一缓存键（在线取到才写，离线不覆盖）；断网时价格行显示缓存价并标注“离线缓存”（加密 5 分钟、贵金属 10 分钟的过期判定对离线价跳过，标签本身说明是旧价；外汇 36 小时规则不动，过期仍按原逻辑提示）；排行榜用缓存数据照常显示；顶部状态行追加“离线，显示上次缓存数据（缓存于 …）”；恢复联网自动重新刷新。离线缓存价不触发预警（恢复联网取到新鲜价后再检查）。另修一个旧 bug：刷新时加密价失败曾全量恢复缓存，会把刚取到的新鲜汇率盖回缓存价，现改为只恢复加密价。
- 注意：打包脚本只复制 `index.html` + `assets/`，根目录 `sw.js` 不在复制范围；同步到 deploy/ 时把 `sw.js` 一并拷入 deploy 根目录（见下）。sw.js 内共享文件写了两套路径（部署包 `assets/shared/...` 与源码 `../shared/...`），逐个试取，取到即缓存，所以源码树与部署包都能用。TradingView 图表需联网，断网时图表区保持“加载中/加载失败”提示（不编造图表）。
- 改动 2 — 两行产品名：新增纯函数 `FinanceCore.productSubName(entry)`（规则：外汇用货币对、股票用代码、贵金属用交易代码、加密用英文名≤24 字符、指数用英文名≤12 字符否则用 symbol，英文名缺失/超长回落代码；中概股无英文名时用带后缀代码如 600519.SS）。覆盖：实时价格行、搜索结果、排行榜、持仓行、预警行（概览+管理）、详情页标题；持仓标的下拉框仍为“中文名 (代码)”单行（select 无法两行，信息相同）。样式：`.pname/.pzh/.psub`，第二行 12px XE 次要文字色 `#6c6d70`，超长省略（手机 150px、桌面 230px），行高与价格/涨跌幅协调。示例：苹果 / AAPL、比特币 / Bitcoin、美元/人民币 / USD/CNY、标普500 / S&P 500、上证指数 / SSE、黄金 / XAUUSD。
- 验证：`node --check` 全部 JS 通过；新测试全过：`tests/product-names.test.js` **23 组**、`tests/sw-manifest.test.js` **32 组**（含 deploy 同步校验）、`tests/offline-open.test.js` **20 组**（jsdom：断网第二次打开——兑换区 665.44 + 离线缓存、状态行离线 + 缓存时间、黄金行 3,650 + ¥781/克、比特币行 59,000、排行缓存数据、搜索 SPCX 两行、详情页标题两行；无任何缓存断网时提示暂无缓存汇率、列表不空白）；现有测试重跑全过：finance-core 36 组、finance-core-v3 171 组、fx-fallback 25 组、yahoo-quotes 9 组、converter 50 组、watchlist-persist 28 组、converter-entry 25 组。测试中发现并修复：离线加密价曾因 5 分钟过期判定显示“不可用”（已改为离线价跳过判定并标注）。
- 本地 http.server：11 个文件全部 200（含 sw.js 与 3 个新测试）。
- 未验证：真实手机 Safari 断网打开（service worker 首次缓存、断网重开、更新后旧缓存失效，需 Tom 在手机上实测：先联网打开一次线上站，再断网重开）；GitHub Pages 上的 SW 实际注册（需上线后确认，SW 要求 https 同源，Pages 满足）。
