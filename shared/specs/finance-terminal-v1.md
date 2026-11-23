# finance-terminal-v1 — Space 版与独立网站版共用规范

版本：v1（随 Global Finance Terminal v2 一同定稿，2026-11-24）
权威来源：核心逻辑以 `shared/js/finance-core.js` + 本规范为准。
**Muse Space 版不得另搞一套换算 / 持仓 / 预警 / 备份逻辑**；Space 版改动时必须先改
finance-core.js 与本规范，再同步两边。核心逻辑不得只存在于 Muse 内部。

## 1. 数据结构（JSON Schema，v1）

备份文件（`gft-backup-YYYYMMDD.json`）：

```json
{
  "version": 1,
  "exportedAt": "2026-11-24T00:00:00.000Z",
  "app": "global-finance-terminal",
  "watchlist": ["bitcoin", "ethereum", "gold", "fx-usd-cny"],
  "holdings": [{ "id": 1730000000000, "symbol": "bitcoin", "qty": 0.5, "cost": 60000 }],
  "alerts": [{ "id": 1730000000001, "symbol": "bitcoin", "target": 100000, "direction": "above", "done": false }],
  "settings": { "baseCurrency": "USD", "autoRefresh": true }
}
```

| 字段 | 类型 | 规则 |
|---|---|---|
| version | number | 必须为 1；其他版本拒绝导入 |
| exportedAt | string (ISO 8601) | 导出时间，仅供参考 |
| app | string | 必须为 `global-finance-terminal` |
| watchlist | string[] | 标的 id，如 `bitcoin` / `gold` / `fx-usd-cny`；可为空数组 |
| holdings | {id, symbol, qty, cost}[] | symbol 为字符串；qty、cost 必须为有限数字；cost 为单价（USD）；id 可为数字或字符串 |
| alerts | {id, symbol, target, direction, done}[] | target 必须为有限数字；direction 只能是 `above`（≥）或 `below`（≤）；done 为布尔 |
| settings | {baseCurrency, autoRefresh} | baseCurrency 固定为 `USD`（汇率为 USD 基准）；autoRefresh 为布尔 |

CSV 格式（表头固定，UTF-8）：

- 持仓：`symbol,qty,cost`，一行一个持仓。示例：`bitcoin,0.5,60000`
- 自选：`symbol`，一行一个标的。示例：`bitcoin`

校验函数：`FinanceCore.validateBackup(json)`、`parseBackup(text)`、
`holdingsFromCSV(text)`、`watchlistFromCSV(text)`。校验失败时导入必须拒绝、
明确报错、**不覆盖原数据**。

## 2. 核心逻辑（finance-core.js，纯函数）

| 函数 | 签名 | 行为 |
|---|---|---|
| convertCurrency | (amount, from, to, rates) → number \| null | rates 为 USD 基准汇率表（rates['USD'] 隐含为 1）；from==to 返回原金额；货币未知/金额无效返回 null |
| calcHolding | (qty, cost, price) → {value, costTotal, pnl, returnPct} | price 为 null 时 value/pnl/returnPct 为 null（不估算）；costTotal 为 0 时 returnPct 为 null |
| checkAlert | (price, target, direction) → boolean | above：price ≥ target；below：price ≤ target；价格/目标无效返回 false |
| dataAgeMs / isStale | (fetchedAt[, maxAgeMs]) | 距本次请求的时间；超过阈值即过期；fetchedAt 无效视为过期 |
| freshnessLabel | (kind, fetchedAt) → string | 见第 4 条标注规则 |
| buildBackup / parseBackup | 构造 / 解析备份 | version 1、app 固定；解析失败返回 {ok:false, errors}，不抛错 |
| holdingsToCSV / FromCSV、watchlistToCSV / FromCSV | CSV 往返 | 表头固定；解析失败返回 {ok:false, errors} |

## 3. API 规范（全部免费、免 Key、无付费 API）

通用规则：单次请求超时 **8 秒**；HTTP 非 200 视为失败；失败返回
`{ok:false, error}`，**绝不返回编造的价格**；每次成功返回必须带
`fetchedAt`（本次请求时间，Date）和 `sourceUpdatedAt`（接口给出的更新时间，
如 Frankfurter 的 `date`；接口未给时等于 fetchedAt）。

| 数据 | 主接口 | 备用接口 | 超时 |
|---|---|---|---|
| 汇率 | Frankfurter `https://api.frankfurter.dev/v1/latest?base=USD`（ECB 汇率） | open.er-api.com `https://open.er-api.com/v6/latest/USD`（USD 交叉换算） | 8s |
| 加密货币价格 + 24h 涨跌 | CoinGecko `api/v3/simple/price?ids=…&vs_currencies=usd&include_24hr_change=true` | Binance `https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT` 等（仅 BTC/ETH/SOL/BNB/XRP/DOGE；成功时 source 必须标 `Binance (备用)`，且**不带 24h 涨跌**，涨跌显示 `--`） | 8s |
| 加密货币排行 | CoinGecko `api/v3/coins/markets` | 无 | 8s |
| 黄金/白银 | gold-api.com `https://api.gold-api.com/price/XAU` / `.../XAG` | 无，失败即不可用 | 8s |
| 股票/指数/原油/美元指数 | TradingView 免费 embed widget（Ticker Tape / Advanced Chart / Symbol Overview） | 无（无免费免 Key 直连 API） | — |

XE 未接入：XE 没有免费公开 API。CoinGecko 免费版约 5–15 次/分钟，超限显示不可用。

## 4. 来源 / 实时 / 延迟 / 过期标注规则

每个行情块必须同时显示三项：**来源 + 更新时间 + 状态**。状态由
`freshnessLabel(kind, fetchedAt)` 判定，过期阈值见 `config.js` 的 `freshness`：

| kind | 来源 | 状态 | 过期阈值 |
|---|---|---|---|
| fx | Frankfurter / ECB（或备用 er-api） | 日更（非实时） | 36 小时 |
| crypto | CoinGecko（或备用 Binance） | 近实时 | 5 分钟 |
| metal | gold-api.com | 近实时 | 10 分钟 |
| tv | TradingView | 实时/延迟以 TradingView 为准 | 不适用 |

过期处理：过期数据显示 **“数据过期，请刷新”**，不把过期价当现价展示；
持仓估值过期时同样标注过期、不按过期价估值。取不到价时显示“不可用”+原因。

## 5. 不依赖 Muse 的清单（独立网站版）

独立网站版不得依赖：Muse 登录状态、Muse 数据库、Muse 内部 API、
任何 Muse 专属存储。数据只存在浏览器 localStorage（自选/持仓/预警）与
用户导出的 JSON/CSV 文件中；部署只需静态文件托管，无后端、无数据库迁移。

## 6. 版本与发布

每完成一个阶段，源码提交 Git（本地仓库 `~/workspace/projects`，
分支 main；尚未推 GitHub，推送步骤见 `projects/README.md`）。
不擅自增加付费 API，不产生服务器费用。
