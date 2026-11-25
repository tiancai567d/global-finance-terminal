# Muse 脱离测试（DETACHMENT-TEST.md）— Global Finance Terminal v2

测试时间：2026-11-24 02:42 CST（2026-11-23T18:42:46Z）
假设：今天永久停止使用 Muse，只用便携版源码 + 公开互联网。
分级：**已实现 / 部分实现 / 无法实现**。计划中的功能不算完成。
本文件价格均为测试当时的实测快照，未写入代码；页面每次打开均重新请求接口。

## 测试结果总览

| # | 项目 | 分级 |
|---|---|---|
| 1 | 正常打开 | 已实现（本地验证；TradingView 渲染未在真实浏览器验证） |
| 2 | 获取行情 | 部分实现（主接口全通；Binance 备用在本机网络下被拒） |
| 3 | 换算汇率 | 已实现 |
| 4 | 保存和恢复自选列表 | 部分实现（核心往返已验证；浏览器持久化未实测） |
| 5 | 计算持仓盈亏 | 已实现（计算逻辑；估值依赖实时价） |
| 6 | 设置和触发预警 | 部分实现（页面内触发已实现；关闭页面后无法触发） |
| 7 | 独立部署和更新 | 部分实现（静态文件 + Git 就绪；线上部署未实测） |

## 1. 正常打开 — 已实现（有保留）

证据：

```bash
cd ~/workspace/projects && python3 -m http.server 8124
# curl 逐个检查，14 个文件全部 HTTP 200：
# global-finance-terminal/、index.html、assets/css/style.css、
# assets/js/config.js、api.js、app.js、charts.js、
# tests/finance-core.test.js、shared/js/finance-core.js、shared/js/utils.js、
# shared/css/base.css、shared/specs/finance-terminal-v1.md、
# README.md、CHECK.md
```

保留：本地 http.server 只是模拟静态托管；TradingView widget 需在真实浏览器确认渲染，
本地 curl 只能确认脚本 URL 可达（见第 2 条）。直接双击 index.html 用 `file://` 打开时
fetch 可能受限，须用本地服务或线上静态托管访问（README 已写明）。

## 2. 获取行情 — 部分实现

测试当时（2026-11-23T18:42:46Z）curl 实测：

| 来源 | 结果 |
|---|---|
| Frankfurter `api.frankfurter.dev/v1/latest?base=USD` | 通过，`date 2026-11-23`，USD/CNY 6.6647、EUR 0.91416、THB 34.045 |
| CoinGecko simple/price（BTC/ETH） | 通过，BTC 61302 USD（+1.07%）、ETH 1736.98 USD（+1.37%） |
| gold-api XAU | 通过，3648.30 USD，updatedAt 2026-11-23T18:42:42Z |
| er-api 备用汇率 | HTTP 200 |
| TradingView 图表脚本 `s3.tradingview.com/.../embed-widget-advanced-chart.js` | HTTP 200 |
| **Binance 备用 `api.binance.com/api/v3/ticker/price?symbol=BTCUSDT`** | **失败：`Service unavailable from a restricted location`（本机出口网络所在地受限）** |

结论：主接口（Frankfurter / CoinGecko / gold-api / er-api / TradingView 脚本）
测试当时全部可达；Binance 备用在本机网络下被地域限制拒绝，备用路径未在
本机实测通过。代码已做失败处理（备用失败即显示不可用，不编造价），
且用户浏览器所在地（吉隆坡/曼谷）未必受同一限制，但**本次测试无法证明
Binance 备用在用户浏览器里可用**，故本项只能算部分实现。
CoinGecko 若同时失败，加密货币价格将显示不可用（符合设计）。

## 3. 换算汇率 — 已实现

证据：`node tests/finance-core.test.js`，33 组全部通过（见第 4/5 条同批结果），
其中换算 5 组：

```
PASS convert 100 USD->CNY => 700            （rates: CNY 7）
PASS convert 100 EUR->THB => 3888.888...    （rates: EUR 0.9, THB 35）
PASS convert 100 USD->USD => 100
PASS convert 未知货币返回 null
PASS convert 金额无效返回 null
```

换算逻辑在 `shared/js/finance-core.js` 的 `convertCurrency`，浏览器与 Node 共用
同一函数；页面内 app.js 已改为调用它，不再另写换算。汇率本身仍依赖 Frankfurter /
er-api 实时取数（见第 2 条），取不到时页面显示不可用。

## 4. 保存和恢复自选列表 — 部分实现

核心往返已验证（`node tests/finance-core.test.js`，33/33 通过）：

```
PASS parseBackup 往返 ok / 往返自选 / 往返持仓
PASS parseBackup 坏 JSON 拒绝 / 错 version 拒绝 / 错 app 拒绝
PASS holdings CSV 往返 ok / 往返数量 / 坏表头拒绝
PASS watchlist CSV 往返 / 坏表头拒绝
```

页面已实现：数据备份区（导出 JSON / 持仓 CSV / 自选 CSV；导入 JSON / 持仓 CSV /
自选 CSV），导入先校验、失败明确报错且不覆盖原数据，恢复后立即重渲染。
未实测：浏览器内 localStorage 持久化与文件选择框的真实操作（无浏览器实测环境），
故本项为部分实现，核心逻辑已实现、浏览器端操作待 Tom 打开页面确认。

## 5. 计算持仓盈亏 — 已实现（计算逻辑）

证据：同批 Node 测试，持仓 4 组全部通过：

```
PASS calcHolding 盈利  => {value:40000, costTotal:30000, pnl:10000, returnPct:33.33}
PASS calcHolding 亏损  => {value:160, costTotal:200, pnl:-40, returnPct:-20}
PASS calcHolding 零成本 returnPct null
PASS calcHolding 无价不估算 => {value:null, costTotal:100, pnl:null, returnPct:null}
```

页面内 app.js 已改为调用 `FinanceCore.calcHolding`。保留说明：
持仓估值依赖实时价；价格取不到或数据过期时，持仓显示“价格不可用”或
“数据过期，请刷新”，不按过期价估值（符合规范）。

## 6. 设置和触发预警 — 部分实现

- 预警判定逻辑已实现：`FinanceCore.checkAlert`，Node 测试 5 组通过
  （上穿触发/未触发、下穿触发/未触发、无价不触发）。
- 页面内触发已实现：app.js 每 60 秒刷新时检查，触发后页面横幅提示 +
  浏览器通知（需用户授权），预警状态存 localStorage。
- 未实测：浏览器通知的真实弹出（需真实浏览器操作确认）。
- **关闭页面后无法触发 — 无法实现（纯静态站点限制）**：没有后端、没有定时任务、
  没有服务器，关闭页面/浏览器后无人监控价格。如需后台监控，需另加后端、
  定时任务或第三方监控服务（会产生费用，需 Tom 另行确认，本次不做）。

## 7. 独立部署和更新 — 部分实现

已实现的部分：

- 纯静态、无后端、无付费 Key、无 Muse 依赖：不依赖 Muse 登录、数据库或内部 API；
  数据只存在浏览器 localStorage 与用户导出的 JSON/CSV 文件中。
- 完整源码在本地 Git 仓库：`~/workspace/projects`，分支 main，
  提交 `cdcdda2 v1: finance terminal portable` 与 v2 提交（见 `git log`）。
- 部署步骤已书面化：README.md（GitHub Pages / Vercel / Netlify / Cloudflare Pages，
  均免费，构建命令留空），更新只需重新推送静态文件，无数据库迁移。

未实现的部分：**线上部署未实测**——尚未在 GitHub Pages / Vercel / Netlify /
Cloudflare Pages 任一平台真实部署过（本机未登录 GitHub，无远程仓库），
本地 http.server 只是模拟。推送步骤见 `projects/README.md`，
按步骤推上去后需在浏览器打开线上地址再确认一次。

## 仍未实现 / 无法实现的部分（汇总）

1. Binance 备用行情：本机网络下被地域限制拒绝，未实测通过；用户浏览器里是否可用待确认。
2. 关闭页面后的后台预警监控：纯静态站点无法实现，需后端/定时任务（另行确认，不在本期做）。
3. 线上部署实测：尚未推 GitHub / 部署到任一平台，需 Tom 或后续步骤执行并验证。
4. 浏览器端实测：TradingView widget 渲染、localStorage 持久化、文件导入导出点击操作、
   浏览器通知弹出，均未在真实浏览器中验证，需 Tom 打开页面确认。
5. 美股/指数/原油的直连数字行情：无免费免 Key 接口，仍依赖 TradingView widget；
   市场时钟为粗算（未计午休/节假日/夏令时）。

---

# Muse 脱离测试 v3 重测（2026-11-24 03:22 CST，2026-11-23T19:22:16Z）

假设与 v2 相同：今天永久停止使用 Muse，只用便携版源码 + 公开互联网。
分级：**已实现 / 部分实现 / 无法实现**。计划中的功能不算完成。
本文件价格均为测试当时的实测快照，未写入代码；页面每次打开均重新请求接口。

## 测试结果总览（v3）

| # | 项目 | 分级 |
|---|---|---|
| 1 | 正常打开 | 已实现（本地 20 文件 200；TradingView 渲染未在真实浏览器验证） |
| 2 | 获取行情 | 部分实现（主接口全通；Binance 备用 451 被拒；股票/指数无直连数字价） |
| 3 | 换算汇率 | 已实现 |
| 4 | 保存和恢复自选列表 | 部分实现（核心往返 + v1→v2 迁移 + 重复导入去重均已验证；浏览器持久化未实测） |
| 5 | 计算持仓盈亏 | 已实现（计算逻辑；真实 Space 备份持仓迁移验证通过） |
| 6 | 设置和触发预警 | 部分实现（判定逻辑 + 编辑/暂停已实现；关闭页面后无法触发） |
| 7 | 独立部署和更新 | 部分实现（打包脚本验证通过，deploy/ 已同步；线上部署未实测） |

## 1. 正常打开 — 已实现（有保留）

证据：`python3 -m http.server 8125` + curl，20 个文件全部 HTTP 200
（含新增的 `shared/data/symbols.json`、`assets/data/symbols.json`、
`shared/specs/finance-terminal-v2.md`、`tests/finance-core-v3.test.js`）。
两份 symbols.json 内容完全一致（`diff` 无差异）。
保留：本地 http.server 只是模拟静态托管；TradingView widget 需在真实浏览器
确认渲染；直接双击 `index.html` 用 `file://` 打开时 fetch 可能受限，须用本地
服务或线上静态托管访问。

## 2. 获取行情 — 部分实现

测试当时 curl 实测：

| 来源 | 结果 |
|---|---|
| Frankfurter `api.frankfurter.dev/v1/latest?base=USD` | 通过，`date 2026-11-23`，USD/CNY 6.6647 |
| CoinGecko simple/price（BTC） | 通过，HTTP 200 |
| gold-api XAU | 通过，HTTP 200 |
| er-api 备用汇率 | 通过，HTTP 200 |
| TradingView 图表脚本 | 通过，HTTP 200 |
| **Binance 备用 `api.binance.com/api/v3/ticker/price?symbol=BTCUSDT`** | **失败：HTTP 451 地域限制（与 v2 结论一致）** |

新增限制（v3 诚实说明）：便携版指数/美股/中国股票/香港股票/原油**没有直连数字价**，
列表行显示“图表查看”，详情页看 TradingView 图表；排行榜只排有涨跌幅数据的标的
（实际为加密货币），其余分类筛选时明确显示“该分类暂无涨跌幅数据”。
Space 版有“金融报价服务”直连报价源，不受此限制。目录搜索本身不产生价格。

## 3. 换算汇率 — 已实现

`convertCurrency` 语义未变（v2 测试 5 组仍通过）；实测 Frankfurter USD/CNY 6.6647。
换算逻辑在 `shared/js/finance-core.js`，浏览器与 Node 共用同一函数。
汇率本身仍依赖 Frankfurter / er-api 实时取数（见第 2 条），取不到时页面显示不可用。

## 4. 保存和恢复自选列表 — 部分实现

核心已验证（`node tests/finance-core.test.js` 36 组 + `node tests/finance-core-v3.test.js` 75 组，
全部通过），其中：

- JSON 往返（v2 对象格式）、CSV 往返、坏文件拒绝；
- v1→v2 迁移 10 组：自选字符串转对象并补分类、预警 done/active 转 status、设置补默认值；
- 真实 Space 备份 `docs/backup-space-v1-20261124.json` 迁移验证通过：自选 5 条
  （USD/CNY、ethereum、solana、ripple、bitcoin，分类正确）、持仓 BTC-USD→bitcoin qty 1 cost 65000；
- 合并去重导入：首次导入自选 5 + 持仓 1，**重复导入同一份备份 imported 0**（去重回归通过）。

未实测：浏览器内 localStorage 持久化、文件选择框的真实操作、7 分类展开/收起/排序、
详情页与搜索框的真实操作（无浏览器实测环境），故本项为部分实现，核心逻辑已实现、
浏览器端操作待 Tom 打开页面确认。

## 5. 计算持仓盈亏 — 已实现（计算逻辑）

`calcHolding` 语义未变（v2 测试 4 组仍通过）；新增持仓编辑（改数量/成本）不改
qty/cost 字段名。真实 Space 备份持仓迁移验证通过（见第 4 条）。
保留说明：持仓估值依赖实时价；价格取不到或数据过期时，持仓显示“价格不可用”或
“数据过期，请刷新”，不按过期价估值；指数/股票类持仓无直连价，估值见详情页图表。

## 6. 设置和触发预警 — 部分实现

- 预警判定逻辑已实现：`FinanceCore.checkAlert`（v2 测试 5 组通过）；状态统一
  `active/paused/triggered`，`alertStatusFromLegacy` 5 组通过。
- 新增预警编辑（改目标价/方向）与暂停/重新启用；页面内触发已实现（每 60 秒刷新时检查）。
- 未实测：浏览器通知的真实弹出、详情页预警操作的真实点击（需真实浏览器确认）。
- **关闭页面后无法触发 — 无法实现（纯静态站点限制）**：没有后端、没有定时任务、
  没有服务器，关闭页面/浏览器后无人监控价格。如需后台监控，需另加后端、
  定时任务或第三方监控服务（会产生费用，需 Tom 另行确认，本次不做）。

## 7. 独立部署和更新 — 部分实现

已实现的部分：

- 纯静态、无后端、无付费 Key、无 Muse 依赖：不依赖 Muse 登录、数据库或内部 API；
  数据只存在浏览器 localStorage 与用户导出的 JSON/CSV 文件中。
- 打包脚本验证通过：`bash personal-infrastructure-hq/scripts/package-deploy.sh
  global-finance-terminal /tmp/gft-v3-deploy`（只读源目录），输出包 node --check 全过、
  本地服务逐文件 200、无 `../shared/` 残留；随后按 `.github/workflows/pages.yml`
  约定把自包含包内容同步到 `deploy/`（未手工改 deploy/ 文件）。
  目录加载回退链已在打包产物中考虑：包内 `assets/data/symbols.json` 随包走，
  首页加载先试 `../shared/data/symbols.json`，失败回退包内副本。
- 完整源码在本地 Git 仓库：`~/workspace/projects`，分支 main，本次提交
  `GFT v3: portable 7-category + detail page + search`（见 `git log`）。
- 部署步骤已书面化：README.md（GitHub Pages / Vercel / Netlify / Cloudflare Pages，
  均免费，构建命令留空），更新只需重新推送静态文件，无数据库迁移。

未实现的部分：**线上部署未实测**——尚未在 GitHub Pages / Vercel / Netlify /
Cloudflare Pages 任一平台真实部署过（本机未登录 GitHub，无远程仓库），
本地 http.server 与打包验证只是模拟。推送步骤见 `projects/README.md`，
按步骤推上去后需在浏览器打开线上地址再确认一次。

## v3 仍未实现 / 无法实现的部分（汇总）

1. Binance 备用行情：本机网络下 HTTP 451 地域限制拒绝，未实测通过；用户浏览器里是否可用待确认。
2. 关闭页面后的后台预警监控：纯静态站点无法实现，需后端/定时任务（另行确认，不在本期做）。
3. 线上部署实测：尚未推 GitHub / 部署到任一平台，需 Tom 或后续步骤执行并验证。
4. 浏览器端实测：7 分类交互、详情页图表与时间范围切换、持仓/预警编辑、搜索框、
   TradingView widget 渲染、localStorage 持久化、文件导入导出点击操作、浏览器通知弹出，
   均未在真实浏览器中验证，需 Tom 打开页面确认。
5. 便携版股票/指数直连数字行情：无免费免 Key 接口，列表行显示“图表查看”，排行榜只排
   加密货币；市场时钟为粗算（未计午休/节假日/夏令时）。
6. 产品目录只含主流标的 146 条，不含全市场 A股（5000+ 只）。

## Muse 脱离测试 v3.1 重测（2026-11-24 09:11 CST，2026-11-24T01:11Z；实网证据时间为 01:10 UTC）

假设不变：今天永久停止使用 Muse，只用便携版源码 + 公开互联网。
本次只改两处：汇率主源改为 Yahoo Finance 日内价（刷新后更新），实时价格改为
纵向标签页；其余逻辑、数据结构、存储键名、备份格式均未改。

| # | 项目 | 分级 |
|---|---|---|
| 1 | 正常打开 | 已实现（本地 20 文件 200；TradingView 渲染未在真实浏览器验证） |
| 2 | 获取行情 | 部分实现（Yahoo 日内价本机 Node 实网两次成功，USD/CNY 6.6548，源更新时间 2026-11-24 01:10 UTC，刷新后确实更新；Frankfurter / er-api 回落路径桩测试 + 实网均可达；**Yahoo 在浏览器端未验证**，同机 curl 曾返回 429，可能按客户端限流；股票/指数无直连数字价） |
| 3 | 换算汇率 | 已实现（Yahoo 主源 + Frankfurter/er-api 回落，桩测试 25 组与实网 29 组全过；回落时正确标注“日更（备用）”，不伪装成刷新后更新） |
| 4 | 保存和恢复自选列表 | 部分实现（v3 已验证，v3.1 未改存储与备份格式；纵向标签页下的添加/删除/收藏操作未在真实浏览器实测） |
| 5 | 计算持仓盈亏 | 已实现（v3.1 未改持仓逻辑与 `calcHolding`，36 组旧测试仍全过） |
| 6 | 设置和触发预警 | 部分实现（v3.1 未改预警逻辑；关闭页面后无法触发，纯静态站结构限制） |
| 7 | 独立部署和更新 | 部分实现（打包验证通过，deploy/ 已同步；**线上部署未实测**） |

### v3.1 实测证据

- 桩 fetch 测试 `tests/fx-fallback.test.js`（25 组全过）：Yahoo 全成功 → kind=intraday、
  source=Yahoo Finance、CNY 6.6647、EUR 取倒数；Yahoo 部分成功（KRW 失败）→ 仍 intraday、
  KRW 用 Frankfurter 补全并注明；Yahoo 全失败 → Frankfurter（kind=fx、fallback=true、
  CNY 为 Frankfurter 价）；三路全失败 → ok:false，不编造价格。
- 实网测试 `LIVE_FX=1 node tests/fx-fallback.test.js`（29 组全过）：两次均走 Yahoo 主源，
  CNY=6.6548，源更新时间 2026-11-24 01:10:48 与 01:10:57 UTC（两次刷新时间不同，
  证明刷新后确实更新，不是日更表）。但同机 `curl` 曾对 Yahoo 返回 429，
  说明 Yahoo 可能按客户端（UA/频率）限流，浏览器端表现仍需 Tom 打开页面确认；
  若浏览器端 Yahoo 不可用，页面自动回落到 Frankfurter（日更备用）并如实标注，
  换算功能不受影响。
- 纵向标签页：代码层面已确认——`.price-tabs` / `.tab` / `.tab-head` / `.tab-panel`
  结构、`aria-expanded` 状态、旧 `.cat` 类名无残留；但点按展开/收起、搜索/收藏/
  排序在新版标签页下的实际操作未在真实浏览器验证，需 Tom 打开页面确认。

### v3.1 仍未实现 / 无法实现的部分（汇总）

1. Yahoo 日内价在真实浏览器里的可用性：未验证（可能被限流/拦截）；回落链已验证，失败时自动日更备用。
2. Binance 备用行情：本机网络下 HTTP 451 地域限制拒绝，未实测通过；用户浏览器所在地未必受同一限制。
3. 关闭页面后的后台预警监控：纯静态站点无法实现，需后端/定时任务（另行确认，不在本期做）。
4. 线上部署实测：尚未推 GitHub / 部署到任一平台，需 Tom 或后续步骤执行并验证。
5. 浏览器端实测：纵向标签页交互、Yahoo 汇率、TradingView widget 渲染、localStorage 持久化、
   文件导入导出点击操作、浏览器通知弹出，均未在真实浏览器中验证，需 Tom 打开页面确认。
6. 便携版股票/指数直连数字行情：无免费免 Key 接口，列表行显示“图表查看”，排行榜只排
   加密货币；市场时钟为粗算（未计午休/节假日/夏令时）。
7. 产品目录只含主流标的 146 条，不含全市场 A股（5000+ 只）。

## Muse 脱离测试 v3.2 重测（2026-11-25 09:42 CST，2026-11-25T01:42Z）

假设不变：今天永久停止使用 Muse，只用便携版源码 + 公开互联网。
本次只改两处：实时价格由纵向标签页改为横向标签 + 纵向产品列表，排行榜只显示
中文名；其余逻辑、数据结构、存储键名、备份格式均未改。

| # | 项目 | 分级 |
|---|---|---|
| 1 | 正常打开 | 已实现（本地 18 文件 200；TradingView 渲染未在真实浏览器验证） |
| 2 | 获取行情 | 部分实现（v3.2 未改汇率/行情逻辑；Yahoo 在浏览器端未验证；股票/指数无直连数字价） |
| 3 | 换算汇率 | 已实现（v3.2 未改换算逻辑，36 组旧测试仍全过） |
| 4 | 保存和恢复自选列表 | 部分实现（v3 已验证，v3.2 未改存储与备份格式；横向标签下的添加/删除/收藏/排序操作未在真实浏览器实测） |
| 5 | 计算持仓盈亏 | 已实现（v3.2 未改持仓逻辑与 `calcHolding`，36 组旧测试仍全过） |
| 6 | 设置和触发预警 | 部分实现（v3.2 未改预警逻辑；关闭页面后无法触发，纯静态站结构限制） |
| 7 | 独立部署和更新 | 部分实现（打包验证通过，deploy/ 已同步；**线上部署未实测**） |

### v3.2 实测证据

- 横向标签：代码层面已确认——`.price-tabbar` / `.price-tab`（`role="tablist"` /
  `aria-selected`）+ 单个 `.price-list` 纵向列表，一次只显示一个分类，默认选中指数；
  旧 `.tab` / `.tab-head` / `.tab-panel` / `.tab-toggle` 无残留（grep 确认）；但点按切换、
  横向滑动、搜索/收藏/排序在新版标签下的实际操作未在真实浏览器验证，需 Tom 打开页面确认。
- 排行榜中文名：`FinanceCore.chineseDisplayName` 纯函数测试 12 组全过；Node 模拟
  CoinGecko 英文名 + 目录中文名抽查 11 个（比特币、以太坊、索拉纳、币安币、瑞波币、
  狗狗币、贵州茅台、腾讯控股、阿里巴巴、布伦特原油、美元指数）全部正确；无中文名时
  不编造（纯英文名原样保留）。

### v3.2 仍未实现 / 无法实现的部分（汇总）

1. Yahoo 日内价在真实浏览器里的可用性：未验证（可能被限流/拦截）；回落链已验证，失败时自动日更备用。
2. Binance 备用行情：本机网络下 HTTP 451 地域限制拒绝，未实测通过；用户浏览器所在地未必受同一限制。
3. 关闭页面后的后台预警监控：纯静态站点无法实现，需后端/定时任务（另行确认，不在本期做）。
4. 线上部署实测：尚未推 GitHub / 部署到任一平台，需 Tom 或后续步骤执行并验证。
5. 浏览器端实测：横向标签交互、排行榜中文名显示、Yahoo 汇率、TradingView widget 渲染、localStorage 持久化、
   文件导入导出点击操作、浏览器通知弹出，均未在真实浏览器中验证，需 Tom 打开页面确认。
6. 便携版股票/指数直连数字行情：无免费免 Key 接口，列表行显示“图表查看”，排行榜只排
   加密货币；市场时钟为粗算（未计午休/节假日/夏令时）。
7. 产品目录只含主流标的 146 条，不含全市场 A股（5000+ 只）。

## v3.3 重测（2026-11-25，视觉重做）

- 打开已实现、换算已实现、持仓已实现（仅样式变化，逻辑未动；测试 36+118+25 组全过）。
- 获取行情 / 自选恢复 / 预警 / 部署为部分实现（与 v3.2 相同，未变）。
- 关闭页面后预警无法实现（纯静态站结构限制，未变）。
- v3.3 仍未验证：XE 色系浅色界面在真实浏览器里的渲染效果（白底对比、蓝按钮、
  标签下划线、手机端横向标签滑动），需 Tom 打开页面确认；线上部署未实测。

## v3.4 重测（2026-11-25，模糊搜索 + 扩目录 + 排行榜补全）

- 打开已实现、换算已实现、持仓已实现（逻辑未动；测试 36+153+25+9 组全过，
  实网 Yahoo 排行 15 组全过）。
- 获取行情为部分实现（与之前相同）：便携版列表行股票/指数仍无直连数字价，
  显示“图表查看”；排行榜新增 Yahoo 日内价源，覆盖指数/外汇/美股/中国股票/
  香港股票/加密货币 6 个分类，贵金属因 gold-api 无涨跌幅数据不进榜；
  A50 与恒生科技无可靠 Yahoo 代码，不进榜、不编造。
- 自选恢复 / 预警 / 部署为部分实现（与 v3.2 相同，未变）；关闭页面后预警
  无法实现（纯静态站结构限制，未变）。
- v3.4 实测：Yahoo 排行实网取到 53/53（AAPL 354.07 +1.43%、600519.SS 1450.09
  -0.68%、0700.HK 345 +1.00%、标普500 7201.09 -0.50%、上证指数 3513.65 -0.98%、
  创业板指 2263.62 -0.67%）；搜索抽查 pingguo→苹果、tengxun→腾讯控股、
  maotai→贵州茅台、bitcoin→比特币、0700→腾讯控股全部通过。
- v3.4 仍未验证：模糊搜索的实际输入体验、排行榜多分类显示与分类筛选、
  Yahoo 排行价在真实浏览器里的可用性（可能被限流/拦截；失败的标的不进榜，
  不留空行）、TradingView 渲染、localStorage 持久化、文件导入导出、浏览器通知
  弹出，均需 Tom 打开页面确认；线上部署未实测。

## v3.5 重测（2026-11-25，兑换搜索 + 离线缓存汇率）

- 打开已实现、换算已实现、持仓已实现（逻辑未动；测试 36+153+25+9+50 组全过，
  实网补全 40 组全过）。
- 获取行情为部分实现（与之前相同）：兑换货币列表现为全球全表（法币 166 种 +
  加密 12 种，只显示当下有价的）；Yahoo 主源 14 对 + Frankfurter/er-api 补全，
  实网复核 165 种货币；补全失败时优雅降级为仅主源货币，不编造。
- 自选恢复 / 预警 / 部署为部分实现（与 v3.4 相同，未变）；关闭页面后预警
  无法实现（纯静态站结构限制，未变）。
- 离线缓存为部分实现：缓存逻辑（成功即写、退出再存、无网用缓存并标注“约”与
  缓存时间、超 7 天提示“缓存较旧”、无缓存提示）已实现并经 Node 测试覆盖；
  但未在真实断网浏览器验证（需 Tom 实测：断网后刷新、退出重进、超 7 天缓存）。
- v3.5 仍未验证：兑换搜索框的实际输入体验、离线缓存的真实断网表现、TradingView
  渲染、localStorage 持久化、文件导入导出、浏览器通知弹出，均需 Tom 打开页面
  确认；线上部署未实测。

## v3.5-fix 重测（2026-11-25，自选更新后消失修复）

- 根因已定位并修复（见 CHECK.md §29）：选中分类未持久化（主因）、目录外产品被
  分类过滤静默丢弃、损坏存储被种子覆盖、localStorage 不可用时反复种子。
- 自选恢复为已实现：选中分类现存入设置、重载恢复；目录外产品进“其他”标签保留
  显示（标“目录外”）；种子只在键不存在时写一次，损坏存储不覆盖；localStorage
  不可用时内存兜底。jsdom 端到端（真实 app.js）重跑三场景全部通过；新回归测试
  28 组 + 现有测试 36+153+25+9+50 组全过。
- 其余项与 v3.5 相同，未变。仍需 Tom 在真实浏览器确认标签恢复与“其他”标签；
  另提醒：不同地址/端口打开页面时 localStorage 按源隔离，自选互不可见，须固定
  用同一个部署地址打开。
