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
