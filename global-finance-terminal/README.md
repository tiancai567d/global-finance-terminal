# Global Finance Terminal — 全球金融终端（可独立部署便携版）

纯静态、无后端、无付费 Key、无模拟数据、不依赖 Muse 的金融控制台。
同一套源码可在 GitHub Pages / Vercel / Netlify / Cloudflare Pages 免费部署，
手机与电脑均可访问。

## 版本

- v1（2026-11-24）：便携版初版。
- v2（2026-11-24）：共享核心逻辑、导出/恢复、来源与过期标注、Binance 备用、
  Git 版本、Muse 脱离测试。详见 CHECK.md 与 DETACHMENT-TEST.md。
- v3（2026-11-24）：7 分类实时价格 + 详情页 + 股票搜索（代码/中文名/拼音/英文名）+
  持仓与预警编辑 + 合并去重导入 + 备份 version 2。规范见
  `../shared/specs/finance-terminal-v2.md`，设计见 `docs/DESIGN-v3.md`。

## 目录结构

```
global-finance-terminal/
  index.html                 结构（只含结构与挂载点，不含业务数据）
  assets/
    css/style.css            XE 色系浅色样式（v3.3），手机优先
    js/config.js             所有币种 / 标的 / API 端点 / 过期规则 / 7 分类集中配置
    js/api.js                数据接口层：每个来源一个函数，带超时与失败处理
    js/app.js                业务逻辑：兑换 / 7 分类价格 / 详情页 / 持仓 / 预警 / 排行 / 备份
    js/charts.js             TradingView widget 封装（默认无指标，MA/RSI/MACD 可选）
    sw.js                    Service Worker（v3.5.3 离线打开：首次联网缓存全部应用文件）
    data/symbols.json        产品目录副本（与 ../shared/data/symbols.json 内容一致，部署打包用；v3.5.2 共 262 条）
  tests/finance-core.test.js Node 单元测试（36 组）
  tests/finance-core-v3.test.js Node 单元测试 v3（171 组：搜索/排序/迁移/映射/去重/排行/黄金人民币价/SPCX 等 4 只新股）
  tests/fx-fallback.test.js   Node 单元测试：汇率回落链（25 组，LIVE_FX=1 实网）
  tests/yahoo-quotes.test.js  Node 单元测试：Yahoo 排行价（9 组，LIVE_YAHOO=1 实网 15 组）
  tests/converter.test.js     Node 单元测试 v3.5：兑换货币搜索 / 含加密换算 / 离线缓存（50 组，LIVE_CONVERTER=1 实网）
  tests/product-names.test.js Node 单元测试 v3.5.3：两行产品名规则（23 组）
  tests/sw-manifest.test.js   Node 单元测试 v3.5.3：service worker 缓存清单（32 组）
  tests/offline-open.test.js  jsdom 端到端 v3.5.3：断网第二次打开 + 两行名（20 组）
  tests/watchlist-persist.test.js Node 单元测试：自选持久化（28 组）
  tests/converter-entry.test.js jsdom 端到端 v3.5.1-fix2：兑换区入口即显缓存（25 组）
  docs/DESIGN-v3.md          v3 设计方案（已确认）
  README.md                  本文件
  CHECK.md                   本地自查记录
  DETACHMENT-TEST.md         Muse 脱离测试（假设永久停用 Muse 的逐项实测与分级）
../shared/                   共享组件（见 ../shared/README.md）
  css/base.css
  js/utils.js
  js/finance-core.js         共享金融核心逻辑（纯函数，浏览器与 Node 共用）
  data/symbols.json          产品目录（262 条，Space 与便携版共用；价格不写进目录）
  specs/finance-terminal-v1.md  v1 规范（v1 备份仍可导入）
  specs/finance-terminal-v2.md  v2 规范（7 分类 / 自选对象 / 预警状态 / 备份 v2 / 符号映射）
```

## v3 用法（首页顺序）

1. **① 金融产品兑换**（核心）：金额 + 货币对换算，来源 Yahoo Finance（刷新后更新；
   备用 Frankfurter/ECB / er-api，日更并如实标注“日更（备用）”）。v3.5：两个货币
   选择器各带搜索框，可按中文全名、代码、英文名或拼音模糊搜索全球货币（含 12 种
   加密货币，如“meiyuan”→美元、“taizhu”→泰铢、“bjtb”→比特币）；法币覆盖
   er-api 全表 166 种，加密↔法币经美元中转；只显示当下有价的货币。离线时自动用
   缓存汇率兑换（结果标“约”，并标注缓存时间；缓存超过 7 天提示“缓存较旧”）；
   无缓存又无网时显示“暂无缓存汇率，请联网后重试”，不编造汇率。v3.5.3 离线打开：
   首次联网打开一次后，service worker 会缓存全部应用文件，之后断网也能打开页面，
   显示上次缓存数据（汇率/加密价/贵金属/排行），顶部状态行标注“离线，显示上次缓存
   数据（缓存于 …）”；恢复联网自动重新刷新。产品名两行显示：第一行中文名，第二行
   英文名或代码（苹果 / AAPL、比特币 / Bitcoin、美元/人民币 / USD/CNY、标普500 /
   S&P 500、上证指数 / SSE、黄金 / XAUUSD）。
2. **② 实时价格**（7 分类横向标签 + 纵向产品列表，v3.2）：指数 / 外汇 / 美股 / 中国股票 /
   香港股票 / 加密货币 / 贵金属。分类名一行横向排列（手机上可横向滑动），点标签切换，
   下方单个纵向列表显示该分类的自选产品，一次只显示一个分类；默认选中指数。
   当前分类可用 ↑ ↓ 调换顺序，产品按涨跌幅/名称/价格排序，
   ★ 收藏置顶，“只看收藏”过滤。搜索框支持代码、中文名、拼音（A股，如 `gzmt`）、
   英文名（港股/美股），搜到后点详情或“＋自选”添加；删除即移出自选。每行产品名两行：
   第一行中文名，第二行英文名或代码（v3.5.3；自选、排行榜、持仓、预警、详情页标题、
   搜索结果同样两行）。
3. **③ 排行榜**：涨幅榜/跌幅榜，默认 Top 10，7 分类筛选，每行只显示中文名、价格、
   涨跌幅，不显示任何英文代码/缩写（如比特币、以太坊、贵州茅台、腾讯控股、阿里巴巴）。
   只排有真实价格且未过期的标的（便携版实际为加密货币；其余分类无涨跌幅
   数据时会明确说明）。
4. **④ 预警概览**：已触发/启用中/已暂停汇总 + 最近 3 条，“管理全部预警”进完整列表
   （启用/暂停/编辑/删除）。
5. **我的持仓**：总现值与总盈亏汇总；添加/编辑（改数量/成本）/删除。点任意产品进
   **详情页**：走势图（时间范围 1D/1W/1M/1Y/5Y/ALL，指标默认无，MA/RSI/MACD 可选）、
   当前价与 24h 涨跌幅、该产品的持仓（有才显示）、设预警。
6. 市场时钟降为页面底部小字条；数据备份区在持仓之后。

前端 / 接口 / 业务逻辑已分离：改币种或 API 只改 `config.js`；
换数据源只改 `api.js`；改界面只改 `index.html` / `style.css`；
换算、持仓、预警、备份等核心计算只在 `shared/js/finance-core.js` 里，
Space 版与独立网站版共用同一份，不得另搞一套。

## 部署（四选一，约 5–10 分钟，均免费）

> 重要：本项目引用 `../shared/`（`../shared/css/base.css` 与 `../shared/js/utils.js`）。
> 部署时必须把 `shared/` 一起上传（与项目文件夹同级），
> 或按 `../shared/README.md` 方式 B 把共享文件复制进项目内并改成本地路径。
> 只单独上传 `global-finance-terminal/` 文件夹会导致样式与工具脚本 404。

### 方式 1 — GitHub Pages（推荐，最简单）

1. 在 GitHub 新建公开仓库，例如 `finance-terminal`。
2. 把 `projects/` 下的 `global-finance-terminal/` 与 `shared/` 一起推到仓库根目录
   （仓库根目录应同时有 `global-finance-terminal/` 与 `shared/`）。
3. GitHub → Settings → Pages → Source 选 `Deploy from a branch`，分支 `main`，目录 `/ (root)`，保存。
4. 等 1–2 分钟，访问 `https://<用户名>.github.io/finance-terminal/global-finance-terminal/`
   （仓库名不同则路径不同）。

### 方式 2 — Vercel

1. 打开 <https://vercel.com>，用 GitHub 登录，Import 上述仓库。
2. Framework Preset 选 `Other`，Root Directory 留空（仓库根目录），直接 Deploy。
3. 得到 `https://<项目>.vercel.app`，再加路径 `/global-finance-terminal/` 访问。

### 方式 3 — Netlify

1. 打开 <https://app.netlify.com>，Add new site → Import an existing project，选上述仓库。
2. Build command 留空，Publish directory 留空（或填 `.`），Deploy。
3. 得到 `https://<项目>.netlify.app`，再加路径 `/global-finance-terminal/` 访问。
   也可以直接把 `global-finance-terminal/` + `shared/` 拖进 Netlify Drop 部署。

### 方式 4 — Cloudflare Pages

1. 打开 Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git，选上述仓库。
2. Framework preset 选 `None`，Build command 留空，Build output directory 留空，Save and Deploy。
3. 得到 `https://<项目>.pages.dev`，再加路径 `/global-finance-terminal/` 访问。

### 本地预览

```bash
cd global-finance-terminal
python3 -m http.server 8000
# 打开 http://localhost:8000/
```

注意：直接双击 `index.html` 用 `file://` 打开时，`fetch` 跨域与模块加载可能受限，
请务必用上面本地服务或线上静态托管访问。

## 自定义域名（预留）

- 部署后在对应平台绑定域名：GitHub Pages 在仓库 Settings → Pages → Custom domain；
  Vercel / Netlify / Cloudflare Pages 在项目 Settings → Domains / Custom domains 中添加。
- 在域名 DNS 商处加一条 `CNAME` 指向平台给出的地址（如 `<用户名>.github.io` /
  `cname.vercel-dns.com` / 平台分配的 Netlify / Pages 域名），等 DNS 生效即可。
- 平台一般自动签发免费 HTTPS 证书，无需另外购买。
- 本项目不写死任何域名，换域名只需在平台改绑定，无需改代码。

## 数据备份（导出 / 恢复）

页面“数据备份”区：

- 导出 JSON 备份：`gft-backup-YYYYMMDD.json`，含自选、持仓、预警和设置
  （version 2，格式见 `../shared/specs/finance-terminal-v2.md`；v1 备份仍可导入，
  导入时自动迁移到 v2）。
- 导出持仓 CSV：表头 `symbol,qty,cost`；导出自选 CSV：表头 `symbol`。
- 导入 JSON / 持仓 CSV / 自选 CSV：先校验，失败会明确报错且**不覆盖原数据**；
  成功后立即重渲染。导入为**合并去重**：已存在的自选（同 symbol）、持仓
  （同 symbol+qty+cost）、预警（同 symbol+target+direction）跳过并计数；
  重复导入同一份备份时 imported 为 0。跨轨道导入时按符号映射表转换
  （如 Space 的 `BTC-USD` → 便携版 `bitcoin`）；未在映射表里的符号原样保留，
  并标注“未映射”。
- 数据只存在本机浏览器 localStorage 与你导出的文件里，不依赖任何服务器或 Muse。
  存储键名不变（`gft.watchlist.v1` / `gft.holdings.v1` / `gft.alerts.v1`），
  新增 `gft.settings.v1`（分类折叠/顺序、排序、只看收藏）；旧数据在读取时归一化，
  不删除不重置。

## 来源 / 状态 / 过期标注规则

每个行情块同时显示来源、更新时间、状态：

| 数据 | 来源 | 状态 | 过期阈值 |
|---|---|---|---|
| 汇率 | Yahoo Finance（刷新后更新；备用 Frankfurter / er-api） | 刷新后更新 / 日更（备用） | 36 小时（按源更新时间算） |
| 加密货币 | CoinGecko（或备用 Binance） | 近实时 | 5 分钟 |
| 黄金/白银 | gold-api.com | 近实时 | 10 分钟 |
| 股票/指数/原油 | TradingView | 实时/延迟以 TradingView 为准 | 不适用 |

过期数据显示“数据过期，请刷新”，不把过期价当现价；持仓估值过期时同样标注过期。

黄金在贵金属列表与详情页另显人民币价（元/克）：美元价（美元/盎司）÷ 31.1034768（1 金衡盎司 = 31.1034768 克）× USD/CNY（兑换区同一张汇率表，优先日内价），显示如“¥780/克”，并小字标注所用汇率与来源（“按 USD/CNY 6.6449 换算，黄金来源 gold-api”）；汇率取不到时显示“暂无人民币价”，金价取不到时整行按“不可用”处理。只加黄金，不动白银。

## 数据接口清单与限额

| 数据 | 接口 | Key | 限额 / 说明 |
|---|---|---|---|
| 汇率（主源） | Yahoo Finance chart API `query1.finance.yahoo.com/v8/finance/chart/{PAIR}=X` | 免 Key | 每次刷新重新请求，取 regularMarketPrice 与 regularMarketTime；核心货币对缺一不可，否则走备用 |
| 汇率备用 | Frankfurter `api.frankfurter.dev/v1/latest`（ECB 汇率，日更） | 免 Key | Yahoo 失败时回落，状态标“日更（备用）”；也可为 Yahoo 补全未覆盖货币 |
| 汇率备用 2 | open.er-api.com `open.er-api.com/v6/latest/USD` | 免 Key | Frankfurter 也失败时回落，状态标“日更（备用）” |
| 加密货币价格/涨跌 | CoinGecko `api/v3/simple/price` | 免 Key | 免费版约 5–15 次/分钟；超限会显示不可用，刷新间隔已设 60 秒 |
| 加密货币备用价格 | Binance `api/v3/ticker/price?symbol=BTCUSDT` 等（仅 BTC/ETH/SOL/BNB/XRP/DOGE） | 免 Key | 无 24h 涨跌，涨跌显示 `--`；2026-11-24 在本机网络下被地域限制拒绝，备用路径未实测通过，见 DETACHMENT-TEST.md |
| 加密货币排行 | CoinGecko `api/v3/coins/markets` | 免 Key | 同上，无备用 |
| 黄金/白银 | gold-api.com `api.gold-api.com/price/XAU`、`.../XAG` | 免 Key | 免费公开接口；限流/失败时显示不可用，无备用 |
| 股票/指数/原油/美元指数 | TradingView 免费 embed widgets（Ticker Tape / Advanced Chart / Symbol Overview） | 免 Key | 由 TradingView 提供行情；需能访问 tradingview.com / s3.tradingview.com |

所有接口超时 8 秒，HTTP 非 200 视为失败，失败返回不可用，绝不编造价格。
每次成功返回均带本次请求时间（fetchedAt）与接口更新时间（sourceUpdatedAt）。

## 已知限制（诚实说明）

1. **未用 XE**：XE 没有免费公开 API，故汇率用 Yahoo Finance（刷新后更新）为主、Frankfurter (ECB) + er-api（日更）为备用，未接入 XE。Yahoo 在本机 Node 实网测试两次成功（USD/CNY 6.6548，源更新时间 2026-11-24 01:10 UTC），但同机 curl 曾返回 429，Yahoo 可能按客户端限流，浏览器端仍需 Tom 确认；Yahoo 不可用时自动回落到日更备用并如实标注。
2. **美股/指数/中国股票/香港股票无免费免 Key 直连数字行情接口**：标普 500、纳斯达克、
   美元指数、原油及全部股票的价格与 K 线由 TradingView 免费 widget 展示；便携版列表行
   不显示这些标的的数字价格与涨跌幅（显示“图表查看”，点进详情页看图表）。排行榜用
   Yahoo Finance 日内价补全（指数与精选股票，现价与上一收盘价算涨跌幅；A50 与恒生科技
   无可靠 Yahoo 代码，不进榜），覆盖指数/外汇/美股/中国股票/香港股票/加密货币；
   贵金属 gold-api 无涨跌幅数据，不进榜。本页不伪造这些标的的数字价格，持仓估值也只对
   CoinGecko / gold-api 能取到价的标的生效。Space 版有“金融报价服务”直连报价源，不受此限制。
3. **产品目录只含主流标的**：共 262 条（指数 19、外汇 15、美股 64、中国股票 100、
   香港股票 50、加密货币 12、贵金属 2），不含全市场 A股（5000+ 只）；搜索不到的词明确
   显示“目录中无此产品”。搜索支持代码/中文名/拼音（全拼、去空格、首字母）/英文名/
   交易所中文名，支持部分输入模糊匹配。
4. **金价接口可能限流**：gold-api 失败时黄金/白银显示“不可用”+原因，不用模拟价代替。
5. **CoinGecko 免费版有频率限制**：频繁手动刷新可能触发限流，页面会显示不可用，请等 1 分钟再试。
6. **Binance 备用未实测通过**：2026-11-24 在本机网络下被地域限制拒绝
   （HTTP 451 `Service unavailable from a restricted location`）；用户浏览器所在地未必受同一限制，
   但本次测试无法证明备用可用，见 DETACHMENT-TEST.md。
7. **预警只在页面打开时生效**：关闭页面/浏览器后不监控；纯静态站点无法后台监控，
   如需后台监控需另加后端、定时任务或第三方监控服务。
8. **市场时钟为粗算**：按常规交易时段与周一至周五判断，未计入午休、节假日与夏令时调整。
9. **TradingView 依赖外网**：如无法访问 TradingView，图表会显示加载失败，汇率/加密货币功能不受影响。
10. **线上部署未实测**：尚未在 GitHub Pages / Vercel / Netlify / Cloudflare Pages
    任一平台真实部署过，推送与验证步骤见 `projects/README.md`。

## Git 版本

本地仓库 `~/workspace/projects`（分支 main），提交见 `git log`，含：

- `v1: finance terminal portable`
- `v2: shared finance-core, export/import, freshness, fallback`
- `GFT v3: portable 7-category + detail page + search`
- `GFT v3.1: FX refresh-on-update + vertical tabs`
- `GFT v3.2: horizontal tabs + Chinese-only leaderboard names`
- `GFT v3.3: XE color scheme, de-AI look`
- `GFT v3.5: converter search + offline FX cache`（本版）
- `GFT v3.5.1: gold CNY per gram`
- `GFT v3.5.1 fix: converter shows cached FX on entry`
- `GFT v3.5.2: add SPCX, ANT, SKHY, BSP to catalog`
- `GFT v3.5.3: offline open + two-line product names`（本版）

尚未推 GitHub（本机未登录 GitHub，无远程仓库），推送步骤见 `projects/README.md`。
不增加付费 API，不产生服务器费用。

## 后续扩展：统一门户如何接入

只需把本项目文件夹作为子路径挂到门户下，例如门户根目录放：

```
portal/
  index.html            门户首页（链接到各工具）
  finance/              ← 把 global-finance-terminal/ 整个文件夹复制/改名为 finance/
  shared/               ← 共享组件保持与各项目同级，或按方式 B 复制进各项目
  <其他工具>/
```

- 门户首页加一个卡片链接到 `/finance/` 即可，无需改本项目代码。
- 多个工具共享 `../shared/`（base.css / utils.js），新工具按 `shared/README.md` 引用即可。
- 如需统一导航栏/页脚，后续可在 `shared/` 增加 `nav.html` / `header.js` 再由各项目引用。

## 界面风格（v3.3，XE 色系）

- 浅色扁平：白底 + 浅灰分区，按 XE.com 官网配色——XE 主蓝 #0533ff（按钮/链接/
  选中态）、深藏青 #09104e（标题）、正文 #09090a、次要文字 #6c6d70、分隔线 #edeff3、
  涨 #009256、跌 #d60009。色值从 xe.com 官网 CSS 实测提取，见
  `assets/css/style.css` 顶部注释与规范 v2 第 12 节。
- 去 AI 感：无渐变、无玻璃拟态、无发光、无大圆角气泡卡、无 emoji 装饰；圆角
  ≤8px；字号四档（标题/价格 20px、正文 15px、次要 12px）。
- 只改了便携版样式；`shared/css/base.css` 未动（其他项目仍用深色主题）。
