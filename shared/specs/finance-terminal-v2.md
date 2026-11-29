# finance-terminal-v2 — Space 版与独立网站版共用规范（v3 实施）

版本：v2（随 Global Finance Terminal v3 一同定稿，2026-11-24）
前一版：`finance-terminal-v1.md`（v1 备份仍可导入，见 §5）。
权威来源：核心逻辑以 `shared/js/finance-core.js` + 本规范为准。
**Muse Space 版不得另搞一套换算 / 持仓 / 预警 / 备份逻辑**；改动时必须先改
finance-core.js 与本规范，再同步两边。核心逻辑不得只存在于 Muse 内部。

## 1. 分类枚举（7 分类，取代 v1 的指数/外汇/股票/贵金属/能源/加密）

| id | 名称 | 默认展开 | 说明 |
|---|---|---|---|
| `index` | 指数 | 展开 | 标普500、纳斯达克100、道琼斯、美元指数 DXY（UUP ETF 代理，已标注）、恒生、上证、深证、日经、富时、DAX 等；原油 WTI/Brent 放在本分类下“商品”小节，不新增第 8 分类 |
| `fx` | 外汇 | 展开 | USD/CNY、USD/THB、USD/HKD、EUR/USD、GBP/USD、USD/JPY 等 |
| `us-stock` | 美股 | 收起 | 大盘股为主 |
| `cn-stock` | 中国股票（沪深A股） | 收起 | 沪深 A 股大盘股为主 |
| `hk-stock` | 香港股票（港股） | 收起 | 港股大盘股为主 |
| `crypto` | 加密货币 | 展开 | BTC、ETH、SOL、BNB、XRP、DOGE |
| `metal` | 贵金属 | 展开 | 黄金 XAU、白银 XAG |

旧 `stock` 按交易所映射到 `us-stock` / `cn-stock` / `hk-stock`；
旧 `energy`（原油）映射到 `index`（小节 `商品`）。

## 2. 产品目录 `shared/data/symbols.json`（Space 与便携版共用）

- 静态 JSON 文件，首批只放主流标的，不追求全市场：v3.4 起指数 19、外汇 15、
  美股 60、中国股票 100、香港股票 50、加密货币 12、贵金属 2（原油 2 在指数
  分类下“商品”小节），合计 258 条；v3.5.2 起美股 64（含 SPCX、ANT、SKHY、BSP 四只 2026 年新上市），
  合计 262 条。**价格不写进目录**，目录只做搜索与展示；
  价格仍以接口为准。
- 每条字段：

```json
{
  "symbol": "600519.SS",
  "assetClass": "cn-stock",
  "code": "600519",
  "nameZh": "贵州茅台",
  "nameEn": "",
  "pinyin": "gui zhou mao tai",
  "exchange": "SSE",
  "exchangeZh": "上交所",
  "tradingViewSymbol": "SSE:600519",
  "currency": "CNY",
  "group": ""
}
```

| 字段 | 规则 |
|---|---|
| `symbol` | 唯一键。A股 `代码.SS`（上交所）/ `代码.SZ`（深交所）；港股 `代码.HK`；美股 Ticker；指数/原油为 TradingView 常用代码（如 `SPX`、`USOIL`）；外汇为 `AAA/BBB`；加密沿用便携版 id（`bitcoin` 等，`code` 为 Ticker 如 `BTC`）；贵金属 `gold` / `silver` |
| `assetClass` | 7 分类之一（§1） |
| `code` | 市场内代码（A股 6 位、港股 4 位、美股 Ticker、外汇货币对、加密 id） |
| `nameZh` / `nameEn` | 中文名 / 英文名（无则为空字符串） |
| `pinyin` | A股必填：全拼，音节间空格（如 `gui zhou mao tai`）；首字母由 `searchCatalog` 在运行时从音节首字母推导，不另存字段。非 A股可为空 |
| `exchange` | SSE / SZSE / HKEX / NASDAQ / NYSE / NYSEARCA / INDEX / FX / CRYPTO / METAL 等 |
| `tradingViewSymbol` | TradingView 图表用代码（如 `SSE:600519`、`HKEX:0700`、`NASDAQ:AAPL`、`BITSTAMP:BTCUSD`） |
| `currency` | 计价货币（CNY / HKD / USD 等） |
| `group` | 同分类下的小节名，仅原油为 `商品`，其余为空字符串 |

- 便携版另有一份内容完全相同的副本
  `global-finance-terminal/assets/data/symbols.json`（部署打包用，见 §8），
  两份内容必须一致；改目录时先改 `shared/data/symbols.json`，再用
  `cp shared/data/symbols.json global-finance-terminal/assets/data/symbols.json` 同步。

## 3. 数据结构（JSON Schema，v2）

备份文件（`gft-backup-YYYYMMDD.json`）：

```json
{
  "version": 2,
  "exportedAt": "2026-11-24T00:00:00.000Z",
  "app": "global-finance-terminal",
  "watchlist": [{ "symbol": "bitcoin", "category": "crypto", "favorite": false, "order": 0 }],
  "holdings": [{ "id": 1730000000000, "symbol": "bitcoin", "qty": 0.5, "cost": 60000 }],
  "alerts": [{ "id": 1730000000001, "symbol": "bitcoin", "target": 100000, "direction": "above", "status": "active", "done": false }],
  "settings": {
    "baseCurrency": "USD", "autoRefresh": true,
    "collapsedCategories": ["us-stock", "cn-stock", "hk-stock"],
    "categoryOrder": ["index", "fx", "us-stock", "cn-stock", "hk-stock", "crypto", "metal"],
    "productSort": "change", "favoritesOnly": false
  }
}
```

| 字段 | 类型 | 规则 |
|---|---|---|
| version | number | 必须为 2（导出默认 v2）；导入同时接受 1 与 2，v1 按 §5 迁移 |
| exportedAt | string (ISO 8601) | 导出时间，仅供参考 |
| app | string | 必须为 `global-finance-terminal` |
| watchlist | {symbol, category, favorite, order}[] | symbol 为字符串；category 为 7 分类之一（未知填 `""`，渲染时从目录补）；favorite 为布尔；order 为数字（同分类内排序） |
| holdings | {id, symbol, qty, cost}[] | 与 v1 相同；symbol 为字符串；qty、cost 必须为有限数字；cost 为单价（USD）；id 可为数字或字符串 |
| alerts | {id, symbol, target, direction, status, done}[] | target 必须为有限数字；direction 只能是 `above`（≥）或 `below`（≤）；status 只能是 `active`（启用）/`paused`（暂停）/`triggered`（已触发）；done 为布尔，与 status 一致（triggered 时 done=true） |
| settings | 对象 | baseCurrency 固定为 `USD`；autoRefresh 为布尔；collapsedCategories 为字符串数组；categoryOrder 为 7 分类 id 数组；productSort 为 `change`（涨跌幅）/`name`（名称）/`price`（价格）；favoritesOnly 为布尔；缺失字段用默认值补齐 |

CSV 格式不变（表头固定，UTF-8）：持仓 `symbol,qty,cost`；自选 `symbol`。
导入 JSON / CSV 均为**合并去重**：已存在的自选（同 symbol）、持仓
（同 symbol+qty+cost）、预警（同 symbol+target+direction）跳过并计数；
重复导入同一份备份时 imported 应为 0；导入失败时明确报错且不覆盖原数据。

## 4. 预警状态统一（旧 done / active 布尔 → status）

`FinanceCore.alertStatusFromLegacy(alert)`：

| 输入 | 输出 status |
|---|---|
| `status` 已为 active / paused / triggered，且与 done 不冲突 | 原值（done=true 时强制 triggered） |
| `done === true` | `triggered` |
| `active === false` | `paused` |
| 其余（无 done/active，或 done=false 且 active=true/未填） | `active` |

检查机制不变：只检查 `status === 'active'` 的预警；触发后置
`status='triggered'`、`done=true`；暂停的预警不检查、不触发。

## 5. v1 → v2 迁移（`FinanceCore.migrateBackupV1toV2(json)`）

- version 1 → 2；app 不变；exportedAt 保留原值，无则用当前时间。
- watchlist：字符串逐条转为对象 `{symbol: normalizeSymbol(s), category: 已知映射或 "", favorite: false, order: 下标}`。
  已知映射：bitcoin/ethereum/solana/binancecoin/ripple/dogecoin→`crypto`；
  gold/silver→`metal`；`fx-usd-cny`→`fx`。
- holdings：symbol 按 §6 映射表转换，qty/cost/id 不变。
- alerts：symbol 按 §6 转换；status 按 §4 从 done/active 推导；done 与 status 保持一致。
- settings：v1 的 baseCurrency/autoRefresh 保留，其余新字段用默认值补齐。
- 迁移失败（不是合法 v1 备份）返回 `{ok:false, errors}`，不抛错、不覆盖原数据。

## 6. 符号命名空间映射表（便携版 ↔ Space 版）

便携版用目录 symbol（如 `bitcoin`、`gold`、`600519.SS`、`0700.HK`、`AAPL`）；
Space 版用 `BTC-USD` / `ETH-USD` / `SOLUSD` / `XRP-USD` / `USDCNY` 等。
跨轨道导入时按本表转换；**未在表里的符号原样保留，并在导入结果里标注“未映射”**
（不丢弃、不猜测）。

| 便携版 symbol | Space 版 symbol | 说明 |
|---|---|---|
| `bitcoin` | `BTC-USD` | |
| `ethereum` | `ETH-USD` | |
| `solana` | `SOLUSD` | Space 侧无连字符 |
| `binancecoin` | `BNB-USD` | Space 目录暂无 BNB，按规则拼写 |
| `ripple` | `XRP-USD` | |
| `dogecoin` | `DOGE-USD` | |
| `gold` | `XAUUSD` | |
| `silver` | `XAGUSD` | |
| `fx-usd-cny` | `USDCNY` | 旧便携版外汇 id |
| `USD/CNY` | `USDCNY` | v2 目录外汇 symbol |
| `USD/THB` | `USDTHB` | Space 侧为 USDTHB |
| `USD/HKD` | `USDHKD` | |

`FinanceCore.normalizeSymbol(symbol, target)`：target 为 `'portable'`（默认）
时把 Space 形式转为便携版形式；为 `'space'` 时反向转换；表中没有的返回原值。

## 7. 核心逻辑（finance-core.js，v3 新增纯函数，旧函数语义不变）

| 函数 | 签名 | 行为 |
|---|---|---|
| `searchCatalog` | (catalog, query) → entry[] | 本地目录匹配（见 §7.1），不联网、不编造；空 query 返回全部目录；无匹配返回 `[]` |
| `sortProducts` | (list, key) → 新数组 | key 为 `change` / `name` / `price`；不改原数组；缺失值排在最后 |
| `migrateBackupV1toV2` | (json) → {ok, data} / {ok:false, errors} | 见 §5 |
| `normalizeSymbol` | (symbol, target='portable') → string | 见 §6 |
| `alertStatusFromLegacy` | (alert) → 'active' \| 'paused' \| 'triggered' | 见 §4 |
| `mergeBackup` | (current, incoming) → {merged, imported, skipped} | 按 symbol / symbol+qty+cost / symbol+target+direction 去重合并 |

旧函数 `convertCurrency` / `calcHolding` / `checkAlert` / 新鲜度 /
`buildBackup` / `parseBackup` / CSV 语义不变，其中 `buildBackup` 输出改为
v2 格式，`parseBackup` 同时接受 v1 与 v2（v1 先迁移再校验）。

### 7.1 搜索规则（`searchCatalog`，v3.4 全分类拼音模糊搜索）

- 先对 query 做 trim + 小写 + 去空格；空 query 返回全部。
- 所有分类用同一套匹配字段：代码/符号、中文名、拼音（全拼去空格包含、
  拼音首字母前缀/包含）、英文名/公司名、交易所中文名（如“上交所”）。
  不再只限中国股票做拼音匹配：美股/港股/指数/加密货币的中文名都有 pinyin
  字段（如苹果 ping guo、腾讯控股 teng xun kong gu、比特币 bi te bi）。
- 部分输入模糊匹配：拼音子序列也算匹配（如“ta”匹配“tesila”特斯拉、
  “maotai”里的“ta”匹配贵州茅台）。
- 香港股票：匹配代码 `0700.HK` 或 `0700`（去 `.HK` 后相等/前缀）。
- 返回按匹配质量排序：代码完全相等 > 代码前缀 > 中文名包含 > 英文名包含 >
  拼音全拼包含 > 拼音首字母 > 交易所中文名 > 代码/符号包含 > 拼音子序列；
  最多返回 50 条。

## 8. API 规范与标注规则（与 v1 相同，补充股票类）

通用规则不变：单次请求超时 8 秒；HTTP 非 200 视为失败；失败返回
`{ok:false, error}`，绝不返回编造的价格；每次成功返回必须带
`fetchedAt` 与 `sourceUpdatedAt`。

| 数据 | 主接口 | 备用接口 | 状态 / 过期 |
|---|---|---|---|
| 汇率 | Frankfurter（ECB） | open.er-api.com | 日更（非实时），36 小时 |
| 加密货币价格 + 24h 涨跌 | CoinGecko | Binance 公开价（仅 6 个币，无 24h 涨跌） | 近实时，5 分钟 |
| 加密货币排行 | CoinGecko markets | 无 | 近实时，5 分钟 |
| 黄金/白银 | gold-api.com | 无 | 近实时，10 分钟 |
| 指数 / 美股 / 中国股票 / 香港股票 / 原油 | TradingView 免费 embed widget（图表与概览） | 无（无免费免 Key 直连实时行情接口） | 实时/延迟以 TradingView 为准；便携版无直连数字价，列表行不显示数字价，点进详情页看图表（见 §8.1） |

### 8.1 便携版股票/指数行的价格显示（诚实说明）

便携版没有 Space 侧“金融报价服务”（finnhub）那样的直连数字报价源，
因此指数/美股/中国股票/香港股票/原油在**列表行不显示数字价格与涨跌幅**，
显示“图表查看”+ 状态“实时/延迟以 TradingView 为准”，点进详情页看
TradingView 图表与区间。外汇行可用 Frankfurter 汇率算出价格（无涨跌幅，
显示 `--`）；加密/贵金属行有直连价与涨跌幅。排行榜只排有真实价格且
未过期的标的（便携版实际为加密货币），其余分类筛选时明确显示
“该分类暂无涨跌幅数据”。Space 版有直连报价源，不受此限制。

## 9. 不依赖 Muse 的清单与版本

与 v1 §5 相同：独立网站版不得依赖 Muse 登录状态、数据库、内部 API。
数据只存在浏览器 localStorage（自选/持仓/预警/设置）与用户导出的
JSON/CSV 文件中；部署只需静态文件托管，无后端、无数据库迁移。
部署包由 `personal-infrastructure-hq/scripts/package-deploy.sh` 生成：
它把 `../shared/` 依赖 vendor 进包内；便携版加载目录时先试
`../shared/data/symbols.json`，失败时回退到包内
`assets/data/symbols.json`（与共享目录内容一致的副本，见 §2）。

每完成一个阶段，源码提交 Git（本地仓库 `~/workspace/projects`，分支 main；
尚未推 GitHub）。不擅自增加付费 API，不产生服务器费用。

## 10. v3.1 变更（2026-11-24，便携版先行；Space 版未同步，需另行对齐）

### 10.1 汇率改为“刷新后更新”

- 主源改为 **Yahoo Finance chart API**（`query1.finance.yahoo.com/v8/finance/chart/{PAIR}=X?range=1d&interval=1m`，免 Key）：
  每次手动/自动刷新都重新请求，取 `meta.regularMarketPrice` 与 `regularMarketTime`。
  覆盖货币对：USD/CNY、USD/THB、USD/HKD、USD/JPY、USD/SGD、USD/CAD、USD/KRW、
  EUR/USD、GBP/USD、AUD/USD；其余货币仍用 Frankfurter 全表换算。
- 回落链：Yahoo 失败（超时 8 秒、HTTP 非 200、返回为空、核心货币对未取全）
  → Frankfurter 全表；Frankfurter 再失败 → er-api。回落时 kind 仍为 `'fx'`、
  状态必须标 **“日更（备用）”**，来源标 Frankfurter / ECB 或 er-api，
  **不把日更价伪装成刷新后更新**。
- 核心对（`FinanceCore.YAHOO_CORE_PAIRS`）：USD/CNY、USD/THB、USD/HKD、EUR/USD、
  GBP/USD、USD/JPY，缺一不可；可选对缺失时用 Frankfurter 补全并注明补全货币
  （`filledFrom` / `filledCurrencies`），补不到的货币暂无汇率。
- 新鲜度新增 kind `'intraday'`：状态“刷新后更新”，过期阈值 36 小时（周末容忍），
  **按源更新时间（sourceUpdatedAt）算，不按抓取时间算**。`freshnessLabel('intraday', when)`：
  未过期返回“刷新后更新”，过期返回“过期”。`getFxRates` 返回新增字段
  `kind`（`'intraday'` | `'fx'`）、`fallback`（布尔）、`pairChanges`（各货币对当日涨跌幅，
  由 `chartPreviousClose` 算出，无则为 null）、`filledFrom` / `filledCurrencies`。
- 纯函数（可测）：`FinanceCore.parseYahooChart(json)`（解析失败返回 null）、
  `FinanceCore.yahooRatesFromResults(results)`（拼 USD 基准表；核心对缺失返回 null）。
  换算逻辑不变（仍调 `convertCurrency`），汇率表结构不变。
- Yahoo 在本机验证情况：Node 实网测试两次成功（USD/CNY 6.6548，源更新时间
  2026-11-24 01:10 UTC）；但同机 curl 曾返回 429，Yahoo 可能按客户端限流，
  **浏览器端仍需 Tom 确认**。Yahoo 在浏览器不可用时自动走回落链，页面不受影响。

### 10.2 实时价格改为纵向标签页

- 7 个分类改成纵向标签页：分类名纵向排成一列全宽标签（手机优先）；点某个分类标签，
  下方展开下拉列表，显示该分类下用户的自定义产品（自选列表里的产品）与价格、
  涨跌幅、收藏星；再点一次收起。默认展开指数、外汇、加密货币、贵金属，三类股票
  默认收起（与 v3 一致）。电脑上同样纵向排列（单列，不做左右分栏，避免两套布局）。
- 列表内容不变：每行名称、价格、涨跌幅、★；取不到价显示“不可用”，过期显示
  “数据过期”。搜索、只看收藏、添加/删除自选、分类排序、产品排序全部保留。
- **不改数据结构、存储键名、备份格式；不改持仓、排行、预警、详情页逻辑。**
  仅改展示结构：`.cat` → `.tab` / `.tab-head` / `.tab-panel`，新增 `.price-tabs` 容器样式。

## 11. v3.2 变更（2026-11-25，便携版先行；Space 版未同步，需另行对齐）

### 11.1 实时价格改为横向标签 + 纵向产品列表

- v3.1 的纵向标签页改为横向标签：7 个分类一行横向排列（手机上可横向滑动），
  标签栏只留分类名；点标签切换，下方单个纵向列表显示该分类的自选产品，
  一次只显示一个分类。默认选中指数。删除 v3.1 的纵向标签列布局
  （`.tab` / `.tab-head` / `.tab-panel` 下拉展开），改为横向 tab 栏
  （`.price-tabbar` / `.price-tab`，`role="tablist"` / `aria-selected`）
  + 单个纵向列表（`.price-list`）。
- 整体更简洁：列表每行只留名称、价格、涨跌幅、★（删除按钮保留，为功能项）；
  列表上方只留一行小字（当前分类来源与状态，数据来源必须标注）与当前分类的
  ↑ ↓ 排序按钮。搜索、只看收藏、添加/删除自选、分类排序、产品排序全部保留。
- **不改数据结构、存储键名、备份格式；不改汇率、持仓、预警、详情页逻辑。**
  设置里的 `collapsedCategories` 字段保留（旧备份仍能解析），但不再驱动价格区
  展示（横向标签一次只显示一个分类，无展开/收起状态）。

### 11.2 排行榜只显示中文名，不显示英文代码/缩写

- 排行榜（涨幅榜/跌幅榜）每行只显示中文名 + 价格 + 涨跌幅：不显示 BTC-USD、
  ETH-USD、600519.SS、0700.HK、AAPL 这类代码；名称里带括号英文的也要去掉。
- 规则（纯函数 `FinanceCore.chineseDisplayName(name, nameZh)`，可测）：
  1. 优先用目录中文名（`symbols.json` 的 `nameZh`），如 CoinGecko 返回的
     `Bitcoin` → 比特币、`Ethereum` → 以太坊；
  2. 没有中文名时，用已有名称去掉括号英文部分（如“布伦特原油 ETF (BNO)”→
     “布伦特原油”、“美元指数ETF (UUP)”→“美元指数”）与末尾的英文代码
     （如“阿里巴巴 BABA”→“阿里巴巴”）；
  3. **不编造中文名**：纯英文名且无中文名时原样保留（如 `Dogecoin`）。
  紧贴的中文名不受影响（如“德国DAX”、“万科A”保持不变）。
- 只改排行榜的显示；实时价格列表的显示逻辑不变（仍显示名称 + 代码）。

## 12. v3.3 变更（2026-11-25，视觉重做，便携版先行；Space 版未同步，需另行对齐）

### 12.1 目标：去 AI 感，按 XE 色系设计

- 用户原话：“不要有太强和Ai感，界面按照Xe色系设计。”即现在的深色终端风一看就
  是 AI 生成的通用样子，改成像 XE.com（xe.com）那样真实专业产品的样子。
- **只改视觉，不改功能/数据/结构**：只改 `assets/css/style.css` 与 `index.html`
  的 4 处标题文案（去掉 ①②③④ 编号）；不改任何 JS 逻辑、数据结构、存储键名、
  备份格式；横向标签 + 纵向列表、排行榜中文名、汇率、持仓、预警、详情页全部不变。

### 12.2 配色：从 xe.com 官网 CSS 实测提取（非凭空编造）

- 抓取时间 2026-11-25，页面 https://www.xe.com/en-us/ ，样式表
  https://www.xe.com/_next/static/css/12761400ccbf3ffd.css ，
  取其中设计 token 原值，写进 `style.css` 顶部注释：
  | 用途 | 色值 | 来源 token |
  |---|---|---|
  | XE 主蓝（主按钮/链接/选中态） | #0533ff | --color-xe-primary-500 |
  | 按钮按下/悬停深色 | #0c37bd | --color-xe-primary-600 |
  | 悬停亮色 | #4f83ff | --color-xe-primary-350 |
  | 浅蓝底 | #e8efff | --color-xe-primary-50 |
  | 深藏青（标题/导航） | #09104e | 官网 CSS 中 rgba(9,16,78,.6) 作次要文字 |
  | 深蓝 | #010958 | --color-blue-850 |
  | 正文 | #09090a | --atlas-content-base |
  | 次要文字 | #6c6d70 | --color-xe-neutral-700 |
  | 三级文字 | #a6a8ab | --color-xe-neutral-600 |
  | 分隔线 | #edeff3 | --color-xe-neutral-400 |
  | 分区底 | #f5f6f8 | --color-xe-neutral-300 |
  | 页面底 | #f9fafb | --color-xe-neutral-200 |
  | 涨（只用于涨跌幅数字） | #009256 | --color-green-400 |
  | 跌（只用于涨跌幅数字） | #d60009 | --color-red-400 |
  | 危险文字/浅红底/浅红边 | #910a09 / #fff8f6 / #ffdad4 | --color-red-500 / --color-red-50 / --color-red-100 |
- 字体：系统字体（XE 默认栈回落到 -apple-system / Segoe UI / Roboto / Noto Sans，
  与 `base.css` 的系统字体栈一致）。

### 12.3 去 AI 感的具体规则

- 浅色：白底 + 浅灰分区（#f5f6f8），不再是深色终端风；不改 `shared/css/base.css`
  （其他项目仍用深色主题），只在便携版 `style.css` 里用 `:root` 覆盖变量。
- 扁平克制：无紫蓝渐变、无玻璃拟态（去掉 header 的 backdrop-filter 毛玻璃）、
  无发光/阴影、无大圆角气泡卡、无 emoji 装饰、无居中堆叠的营销式标题。
- 圆角不超过 8px（区块 6px、按钮/输入 4px）；1px 细分隔线 #edeff3。
- 主按钮 XE 蓝底白字（#0533ff），悬停 #0c37bd；次按钮白底 + #bec0c3 细边框。
- 横向标签改为 XE 扁平下划线样式：未选中灰字、无边框；选中 XE 蓝字 + 2px 下划线
  （覆盖 app.js 生成的 `btn price-tab` 按钮样式，纯 CSS 覆盖，不改 JS）。
- 涨绿色、跌红色只用于涨跌幅数字，不做大面积色块；预警横幅改为浅红底 + 深红字。
- 字号收敛为四档：标题 20px、价格 20px、正文 15px、次要文字 12px。

## 13. v3.4 变更（2026-11-25，便携版先行；Space 版未同步，需另行对齐）

### 13.1 中英文模糊搜索 + 扩大目录

- 目录 146 → 258 条：指数 19（新增创业板指、恒生科技）、外汇 15（新增美元/
  林吉特、美元/印尼盾、美元/菲律宾比索、美元/印度卢比）、美股 60（新增
  Palantir、Coinbase、高通、美光等 30 只）、中国股票 100（新增隆基绿能、
  通威股份、立讯精密、阳光电源等 50 只，覆盖银行、券商、白酒、医药、
  新能源、半导体、消费、地产）、香港股票 50（新增安踏体育、李宁、吉利汽车等
  20 只）、加密货币 12（新增艾达币、Chainlink、雪崩、波卡、莱特币、波场）、
  贵金属 2。只加主流真实标的，不编造代码/名称；股票/指数在便携版无直连
  数字价的仍显示“图表查看”，如实标注。
- 拼音全分类化：所有带中文名的条目都有 `pinyin` 字段（原 96 条缺拼音的已
  补齐；英文名条目 COIN/DDOG/SHOP/Chainlink 除外）。`searchCatalog` 的拼音
  全拼/首字母/子序列匹配对所有分类生效（原先只限中国股票）。
- 匹配字段：代码/符号、中文名、拼音（全拼、去空格、首字母）、英文名/公司名、
  交易所中文名；查询去空格后匹配，支持部分输入（“mao”→贵州茅台、
  “ta”→贵州茅台/特斯拉）。返回结构不变，最多 50 条，按相关度排序。
- 新加密币的符号映射已补进 `SYMBOL_MAP_PORTABLE_TO_SPACE`（ADA-USD 等）与
  `V1_WATCHLIST_CATEGORY`；CoinGecko `ids` 与 Binance 备用映射同步扩展到 12 个币；
  汇率新增 4 个货币对进 `YAHOO_OPTIONAL_PAIRS` 与 `CFG.currencies`。

### 13.2 排行榜补全各分类（不要空行）

- 只显示有价且有涨跌幅的行，无价或无涨跌幅一律不显示、不留空行；涨幅榜只收
  `change > 0`，跌幅榜只收 `change < 0`，各取前 10（纯函数 `FinanceCore.rankTop`，
  可测）。某分类没有可排的，分类筛选里就不出现该分类，不留空区。
- 数据来源：加密货币 CoinGecko markets（原有）；外汇用汇率表交叉价 + 当日涨跌
  （`pairChanges`，日更备用源无涨跌则不进榜）；指数与精选股票用 Yahoo Finance
  日内价（`api.js getYahooQuotes`，现价与上一收盘价算涨跌幅，纯函数
  `FinanceCore.quoteChangePct`）；贵金属 gold-api 无涨跌幅数据，不进榜。
- Yahoo 排行标的（`config.yahooQuotes`）：指数 17 个（实测通过的 Yahoo 代码；
  A50 与恒生科技无可靠 Yahoo 代码，不进榜、不编造）、精选股票 36 只（每类 12 只，
  流动性最好的一批）；共 53 个请求，并发上限 6，失败的标的隔 3 秒重试最多两轮，
  仍失败则省略。排行榜 Yahoo 价 5 分钟缓存一次，不随每 60 秒自动刷新重复请求。
- 修复：`quoteChangePct(null, …)` 原先因 `Number(null)===0` 算出 -100%，改为
  先排除 null/undefined 再计算。

## 14. v3.5 变更（2026-11-25，便携版先行；Space 版未同步，需另行对齐）

### 14.1 兑换区货币搜索（全球货币含加密货币）

- 兑换的两个货币选择器（从/到）各加一个搜索框，输入即过滤，模糊匹配：
  中文全名、货币代码（USD/CNY/BTC）、英文名、拼音（全拼、去空格、首字母、
  子序列），另加 1 位容错（如“bjtb”≈ 比特币首字母“btb”）。列表每行显示
  “中文全名（英文缩写）”，如 美元（USD）、人民币（CNY）、比特币（BTC）、
  泰铢（THB）、林吉特（MYR）。纯函数 `FinanceCore.searchCurrencies`（可测），
  容错匹配分值高于宽松子序列，避免“bjtb”先命中巴基斯坦卢比。
- 货币范围：法币以汇率源返回的全部货币为准（er-api 全表 166 种，
  `FinanceCore.CURRENCY_NAMES`，2026-11-25 实测与 er-api 全表逐一核对，
  无缺失、无多余）；加密货币为目录里的 12 种（BTC/ETH/SOL/BNB/XRP/DOGE/
  ADA/LINK/AVAX/DOT/LTC/TRX），价格用 CoinGecko 美元价。
  换算：法币↔法币走汇率表；加密↔法币、加密↔加密经美元中转
  （纯函数 `FinanceCore.convertWithCrypto`，可测）。
  取不到价的货币不显示在选择器里（纯函数 `FinanceCore.listConverterCurrencies`，
  常用货币在前、法币在加密前），不编造汇率。
- 中文名用标准名称；拿不准的生僻货币中文名不编造，用英文名 + 代码显示
  （如 CLF 显示 “Chilean Unit of Account (CLF)”）。
- 汇率补全（`api.js fillMissingRates`）：主源/备用成功后都补全到全球全表——
  先 Frankfurter（约 30 种），再 er-api（全表约 166 种）；两个源都失败时
  返回已补的部分，不影响主源成功。补全清单仍进 `filledCurrencies`，
  界面只显示“其余 N 种货币用 …（日更）补全”，不再逐个罗列。

### 14.2 离线缓存汇率

- 每次成功取到汇率/加密价后立即写入 localStorage 缓存（新键名
  `gft.fx-cache.v1`，不改现有存储键名与备份格式）；页面退出/隐藏时
  （`pagehide`/`beforeunload`）再存一次当前汇率。缓存结构
  `{ fx:{rates,kind,source,sourceUpdatedAt,pairChanges,savedAt},
  crypto:{data,source,savedAt} }`，两侧各记自己的写入时间，失败侧不覆盖旧缓存。
- 无网或取价失败时自动用缓存汇率兑换：结果标“约”，并明确标注
  “离线缓存汇率（来源：…，缓存于 …），仅供参考，大概汇率”；
  缓存超过 7 天（`OFFLINE_CACHE_MAX_AGE_MS`，纯函数
  `FinanceCore.offlineCacheStatus` 可测）加一句“缓存较旧（N 天前），仅供参考”。
  完全没有缓存又无网时显示“暂无缓存汇率，请联网后重试”，不编造汇率、不显示假数。
- 离线只影响兑换区：实时价格列表的外汇行用缓存价时状态标“离线缓存”，
  过期（按源更新时间 36 小时）仍显示“数据过期，请刷新”；加密行缓存价
  超过 5 分钟按近实时规则判过期。持仓/预警/排行榜逻辑未动。
