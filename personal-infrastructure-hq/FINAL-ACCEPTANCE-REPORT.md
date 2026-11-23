# Global Finance Terminal — 最终验收报告

**验收范围（本阶段）**：只做 Global Finance Terminal 的完整独立化与脱离 Muse 测试。
iPhone 库存雷达、外部算力监控面板、Free-LLM 服务本身保持原状，不删除、不修改、不纳入本阶段验收。
继续双轨方案，不重新设计，不开发新 Space。
**验收时间**：2026-11-24 02:55–03:00 CST（北京时间 2026-11-24 02:55–03:00）
**执行纪律**：未购买域名、未购买 VPS、未开通任何付费服务、未删除现有项目和数据、未覆盖正在开发的文件、未把未测试功能标记为已完成。
**分级**：只用 已完成 / 部分完成 / 未完成。未测试的绝不写已完成。

---

## 一、7 项退出测试逐项结果

**总分：3 通过 / 2 部分通过 / 2 不通过，未达成 7/7。**
与上轮（5 通过 / 1 部分通过 / 1 不通过）相比，第 3 项由通过降为部分通过——本轮验收实测发现 Space 侧 v1 格式重复导入会重复添加自选（去重缺陷，见第 3 项），此前未发现。

| # | 测试 | 结果 | 证据与卡点 |
|---|---|---|---|
| 1 | 不使用 Muse，能否独立运行？ | 通过 | 便携版为纯静态 HTML/CSS/JS，不依赖 Muse 登录、数据库或内部 API。打包脚本对真实项目验证通过：10 个文件本地服务全部 200，无 `../shared/` 残留，`node --check` 全过。灾难恢复演练中全新 clone 仅用源码重建部署包并通过验证。Free-LLM Router 独立运行在 VM 上，不依赖 Muse 推理。 |
| 2 | 不使用 Muse，能否修改代码？ | 通过 | 完整源码在本地 git（`~/workspace/projects`，main 分支，4 次提交：cdcdda2 v1 / cf8bf15 v2 / 7929d3b HQ / c20ae32 GitHub 准备），任何编辑器可改。HQ 脚本与文档均为纯文本。 |
| 3 | 不使用 Muse，能否更新数据？ | 部分通过 | 便携版：JSON/CSV 导出导入往返与坏文件拒绝，33 组 Node 测试全过；Space 导出经便携版 `parseBackup` 校验 ok。**缺陷（本轮新发现）**：Space 侧 `importdata` 重复导入同一份 v1 备份时，自选被重复添加（实测：5 条变 10 条，`imported:5, skipped:0`），“跳过完全重复项”未兑现。旧格式导入去重正常（`imported:0, skipped:1`）。验收中已删除 5 个重复项并经导出确认恢复原状（5 条，分类还原）。该缺陷需修复，未修复前本项为部分通过。另：便携版“bitcoin”等符号与 Space“BTC-USD”符号命名空间不同，跨命名空间导入未验证。 |
| 4 | 不使用 Muse，能否维护 API？ | 部分通过 | 主接口本轮实测可达：Frankfurter 200（首次 000 超时，重测 200，属偶发）、CoinGecko 200、gold-api 200、er-api 200。Space 换算与便携版完全一致：100 USD → 666.47 CNY（汇率 6.6647，Frankfurter/ECB）。未通过部分：Binance 备用接口在本机网络下返回 451 地域限制拒绝，备用路径未实测通过（Tom 浏览器在吉隆坡/曼谷未必受同一限制，待确认）；Space 侧 EURUSD/USDTHB 走“金融报价服务”（链接指向 finnhub.io），便携版走 Frankfurter/er-api，两边来源不同（均有标注）；USDTHB 的状态文案为“实时/延迟以 TradingView 为准”，与实际来源不符，属标注小瑕疵。 |
| 5 | 不使用 Muse，能否恢复备份？ | 通过（附条件） | 复活包最新 `muse-revival-pack-2026-11-23.zip` 经 `unzip -t` 无错；Free-LLM 模拟演练 21 秒恢复且配置哈希不变；密钥结构清点通过，假数据 gpg 加解密往返通过。附条件：真实配置加密备份尚未生成（待 Tom 定口令，`~/workspace/backups/` 下无 `.gpg` 文件）。在此之前，密钥恢复依赖 Secure Vault + Tom 的 iPhone 锁定备忘录，这条路本身是通的。 |
| 6 | 不使用 Muse，能否重新部署？ | 不通过 | 无 GitHub 远程，线上部署未实测。`push.sh` 本轮再次验证：未登录时干净失败 exit 2，提示需 `gh auth login`。已修好的部分：打包脚本在真实项目上验证通过；GitHub Pages workflow 已就绪（静态、无构建、零付费）；私有仓库本地准备完成（见第三节）。唯一卡住的事：Tom 登录 GitHub 后推送并线上实测。 |
| 7 | 是否存在只有 Muse 才能访问的核心资源？ | 不通过 | 有，见第五节。便携版本身已无 Muse 依赖，但 Space 版的 `app.db` 数据、Muse 定时任务/钩子、Secure Vault 中的真 Key 仍只有 Muse 能访问。GFT 达到 7/7 的前提是 GitHub 远程推送 + 线上部署实测 + Space 重复导入去重修复完成；届时便携版轨道可独立，Space 轨道仍依赖 Muse（这是 Space 的固有属性）。 |

---

## 二、VM 恢复演练结果

**结论：通过。未重复破坏性演练，引用 2026-11-24 02:44 演练日志（`HQ/docs/drill-vm-2026-11-24.log`），本轮以只读检查复核。**

- 演练前 `restore.sh --check`：HEALTHY（Free-LLM 1.0.2、Dashboard 200、3 个供应商）。
- 破坏模拟：停服务，移走 `/usr/bin/free-llm` 入口软链与 5 个 systemd 单元（只动 `/usr/bin` 与 `/etc` 单元，绝不动 home 数据）。检查报告 binary MISSING、5 单元 MISSING、服务停、Dashboard 不可达（HTTP 000），UNHEALTHY exit 1，配置文件完好。
- 恢复：跑 `~/workspace/free-llm-restore/restore.sh`，**21 秒**，exit 0，Dashboard 回 200，检查恢复 HEALTHY，配置哈希前后完全一致（`3520f5c6…e93f2865b`），3 家供应商各 1 把 key。
- 保真度说明：真实 VM 替换还会清空 `/usr/lib/node_modules/free-llm/`，本次只移走入口软链；但恢复是从 GitHub 重装的真实路径，结论可信。
- 本轮复核（2026-11-24 约 03:00）：`restore.sh --check` 仍为 HEALTHY，Dashboard 200，配置 OK。

### 完整恢复操作步骤（Free-LLM / VM 替换后）

1. 确认 home 持久盘还在：`ls ~/workspace/free-llm-restore/restore.sh` 与 `~/.free-llm/config.json` 存在（home 在 `/dev/mapper/rv` 独立持久盘，VM 替换不丢）。
2. 只检查，不改动：`bash ~/workspace/free-llm-restore/restore.sh --check`（exit 0 健康，exit 1 不健康并列出缺失项）。
3. 恢复：`bash ~/workspace/free-llm-restore/restore.sh`（幂等，可反复跑）。它会：校验配置（JSON 可解析、有路由器 key、3 个供应商各至少 1 把 key），配置缺失/损坏时从 `~/workspace/free-llm-restore/backups/` 的最新备份恢复；从 GitHub 重装 Free-LLM；重建全部 systemd 单元（含 VM 出口代理环境与 CA bundle，单元权限 600）；启动并验证 Dashboard 200。
4. 验证：`restore.sh --check` 应为 HEALTHY；Dashboard `http://127.0.0.1:4000/` 返回 200；3 个供应商（groq-cloud / google-ai-studio / openrouter）各至少 1 把 key；配置哈希与演练前一致。
5. 密钥恢复流程：真 Key 在 Muse Secure Vault（VM 之外），配置里的只是 `hsurr:` 替身。Vault 丢失时，需 Tom 从 iPhone 锁定备忘录取出真 Key 重新录入；加密备份（待口令生成后）恢复的是配置结构，不是真 Key。
6. 依赖：Node.js、npm、Git、systemd、VM 出口代理。恢复脚本在 home 中，VM 替换后仍在；看门狗每 15 分钟自查，连续 2 次失败自动恢复；4 小时 AI 兜底检查作为后备。

---

## 三、GitHub 私有仓库准备情况

**结论：本地准备完成，远程未推送（待 Tom 登录）。**

- 本地 git：`~/workspace/projects`，main 分支，4 次提交——cdcdda2（v1 便携版）、cf8bf15（v2 共享核心+导出导入+新鲜度+备用）、7929d3b（HQ 修复与演练）、c20ae32（GitHub 准备）。v1、v2 保留独立版本记录。
- 仓库内容：项目源码（`global-finance-terminal/`）、shared 组件（`shared/`）、HQ 文档与脚本（`personal-infrastructure-hq/`）、部署包（`deploy/`，由打包脚本生成，自包含）、`.gitignore`、`.github/workflows/pages.yml`。
- `.gitignore` 已按 HQ 模板放入仓库根目录，覆盖：`.env*`、`*.key`、`*.pem`、`*.p12`、`*.pfx`、`id_rsa*`、`config.json`、`.free-llm/`、`app.db*`、`*.sqlite*`、`node_modules/`、`dist/`、`build/`、`.space-build/`、`*.log`。
- 敏感信息扫描：全仓库扫描密钥模式（`sk-`、AWS key、GitHub token、`api_key = "..."` 等）**0 命中**；不存在 `.env`、`.pem`、`.key`、私钥、凭证文件；仅有两处文档文件提到 `.env`/密钥字样（`.gitignore` 模板本身与说明文档），非真实密钥。
- `push.sh` 已验证：未登录时干净失败 exit 2，不伪造成功。
- Pages workflow（`docs/pages.yml`，已放入 `.github/workflows/pages.yml`）：静态部署、无构建命令、零付费，推送到 main 即部署 `deploy/` 目录。
- 创建私有仓库命令（待 Tom 登录后执行，不代为执行）：
  ```bash
  gh auth login
  cd ~/workspace/projects
  gh repo create <仓库名> --private --source=. --remote=origin --push
  # 或已有空私有仓库时：
  bash ~/workspace/projects/personal-infrastructure-hq/scripts/push.sh https://github.com/<用户名>/<仓库名>.git
  ```
  仓库名建议：`global-finance-terminal`（单项目私有仓；HQ 总仓以后另议）。**不要用公开仓库**，避免暴露个人项目结构。

---

## 四、已完成 / 部分完成 / 未完成清单

### 已完成

- 独立网站打包修复：`shared/` vendor 进部署包，改写引用，真实项目验证通过（10 文件 200，无 `../shared/` 残留，`node --check` 全过）。
- 33 组 Node 测试全过（换算/持仓/预警/新鲜度/备份 JSON 往返/CSV 往返/坏文件拒绝）。
- 计算一致性实测：Space `convertfx` 100 USD → 666.47 CNY，与 `finance-core.convertCurrency` 完全一致；持仓 0.5 BTC @60,000、现价 61,307 → 市值 30,653.5、盈亏 +653.5、收益率 +2.18%；预警边界（等于目标触发）一致。
- Space 导出已是严格 v1 格式：含 `exportedAt`、`app`、自选字符串数组、`watchlistMeta`、持仓 `qty/cost`、预警 `target/done`、`settings` + 两份 CSV；Space 导出经便携版 `parseBackup` 校验 ok。
- Space 导入双向兼容：v1 格式与旧格式（`quantity/costPrice`、`targetPrice/active`、自选对象）均接受并归一化；旧格式去重正常。
- 过期检测已按数据源自身更新时间判定：EURUSD 源时间 11/22 正确标 `stale:true`“数据过期，请刷新”；BTC（CoinGecko 61,307，近实时）、黄金（gold-api 3,652.9，近实时）、USDCNY（Frankfurter/ECB 6.6647，日更）新鲜显示。
- VM 恢复模拟演练通过（21 秒，配置哈希不变），本轮只读复核仍健康。
- 灾难恢复演练通过：全新 clone 仅用源码 + 文档，约 2 秒完成 clone、重建部署包、服务验证、33 组测试、示例备份导入与持仓估值。
- GitHub 私有仓库本地准备完成（4 提交、`.gitignore`、Pages workflow、`deploy/` 包、推送脚本）。
- 密钥备份脚本完成，假数据加解密往返通过；全仓库敏感信息扫描通过（0 命中）。
- 手机端静态检查：viewport meta（`width=device-width, initial-scale=1, viewport-fit=cover`）、768px 响应式断点、max-width 1100px + 网格/弹性布局、无表格横向溢出源。

### 部分完成

- 获取行情：主接口全通；Binance 备用在本机网络下被地域限制拒绝（451），备用路径未实测通过。
- 保存和恢复自选列表：核心往返已验证；Space 侧 v1 重复导入会重复添加自选（去重缺陷，待修复）；浏览器 localStorage 持久化未在实机上验证。
- 设置和触发预警：页面打开时触发已实现；关闭页面后无法触发（纯静态站结构限制，需后端/定时任务才行）。
- 独立部署和更新：静态文件 + Git 就绪；线上部署未实测（待 GitHub 登录后）。
- 手机 Safari 访问：静态检查通过；实机 Safari 未测试（无实机环境，需 Tom 亲自打开线上地址验证）。
- 维护 API：主接口可维护；Space 侧部分外汇走“金融报价服务”而非 Frankfurter，来源口径未完全统一；USDTHB 状态文案小瑕疵。

### 未完成

- GitHub 远程推送与线上部署实测（待 Tom 登录）。
- 密钥真实加密备份（待 Tom 定口令；`~/workspace/backups/` 下无 `.gpg`）。
- Space 重复导入去重修复（本轮新发现的缺陷）。
- 实机手机 Safari 访问验证（待 Tom）。
- 关闭页面后的预警后台监控（纯静态站无法实现，需另行确认方案与费用）。
- iPhone 库存雷达、外部算力监控面板的便携版（本阶段明确搁置，不纳入验收）。

---

## 五、当前仍然依赖 Muse 的内容

| 内容 | 依赖情况 | 替代 / 状态 |
|---|---|---|
| Global Finance Terminal Space 本身及 `app.db` 数据（自选/持仓/预警的 Space 版数据） | 是，只有 Muse 能访问 | 便携版源码是替代；Space 版数据可导出为 v1 JSON，但重复导入有去重缺陷待修；符号命名空间与便携版不同（`BTC-USD` vs `bitcoin`），跨轨道导入未验证 |
| Muse 定时任务 / 钩子（健康检查、每日汇总、复活包定时器、面板刷新等） | 是（Muse 调度） | Free-LLM 侧已有 systemd 定时器（watchdog/healthcheck/radar/panel）；复活包已有 systemd 定时器；其余 Muse cron 需逐项迁出，未完成 |
| Secure Vault 中的真 Key | 是（Muse 代理读取） | 真 Key 同时在 Tom 的 iPhone 锁定备忘录里；Vault 本身无导出，丢失需手动重录 |
| 聊天记录与长期记忆（MEMORY.md、每日记忆） | 部分是 | 复活包每日备份到 Tom 的 Google Drive，可独立读取；但记忆的增量同步依赖 Muse |
| Muse 账号 / 订阅 | 是 | 与项目运行无关；停用 Muse 不影响已部署的独立项目 |

**验收测试中一次数据变动的说明**：为验证 Space 导入，我导入了 Space 自己导出的备份，触发去重缺陷导致自选由 5 条变为 10 条。随后我删除了 5 条重复项（分类为“默认”的后加项），并经导出确认恢复原状（5 条，原始分类还原）。Space 数据现与验收前一致。

---

## 六、所有第三方服务及免费额度限制

| 服务 | 用途 | 费用 / 额度 | 备注 |
|---|---|---|---|
| Frankfurter（ECB 汇率） | 汇率主接口 | 免费，免 Key，日更 | 本轮实测 200（一次 000 超时属偶发，重测 200） |
| open.er-api.com | 汇率备用 | 免费，免 Key | 本轮实测 200 |
| CoinGecko | 加密货币行情 | 免费，免 Key，有频率限制 | 60 秒自动刷新为保守间隔；频繁手动刷新可能触发限流，届时显示不可用 |
| gold-api.com | 黄金/白银 | 免费，免 Key | 本轮实测 200 |
| Binance 公开价 | 加密备用（仅主流币） | 免费，免 Key | 本机网络返回 451 地域限制拒绝；Tom 所在地可能不受限，待确认；成功时不带 24h 涨跌 |
| TradingView 免费 widget | 美股/指数/原油图表与行情 | 免费 | 无免费免 Key 直连实时行情接口，故用 widget 展示；实时/延迟以 TradingView 为准 |
| 金融报价服务（Space 侧部分外汇，链接指向 finnhub.io） | Space 侧 EURUSD/USDTHB 等报价 | 免费额度 / Key 情况未核实 | 待确认；便携版不走此服务 |
| GitHub Pages | 静态网站托管 | 免费（私有仓库也可启用） | 无构建、无服务器费用；自定义域名以后可选 |
| GitHub 仓库 | 源码与版本控制 | 免费（私有仓） | 无费用 |
| Google Drive（复活包） | Muse 侧备份 | 现有免费额度内 | 与独立轨道无关，保留作 Muse 侧备份 |

**无付费 API、无服务器费用。** XE 无免费公开 API，未使用。所有行情拿不到时显示不可用，绝不编造。

---

## 七、后续需要 Tom 亲自操作的步骤

按顺序：

1. **GitHub 登录与远程备份（唯一卡住第 6 项的事）**
   - 在本机跑 `gh auth login`（按提示在浏览器里授权）。
   - 跑 `bash ~/workspace/projects/personal-infrastructure-hq/scripts/push.sh`（或先 `gh repo create global-finance-terminal --private --source=. --remote=origin --push`）。
   - 在 GitHub 上确认私有仓库已建、Pages 已启用并部署成功。
2. **线上实测（手机 Safari）**
   - 在手机 Safari 打开 Pages 线上地址，验证：行情显示、汇率换算、持仓盈亏、自选添加/删除、JSON 导入导出、预警设置；确认无横向溢出、按钮可点。
   - 如发现问题，把截图/现象发回来，不要只说“不行”。
3. **密钥备份口令**
   - 定一个口令，只存 iPhone 锁定备忘录（绝不发在聊天里）。
   - 跑 `bash ~/workspace/projects/personal-infrastructure-hq/scripts/key-backup.sh backup`，再跑 `verify` 校验一次。
4. **决定是否修 Space 重复导入去重缺陷**
   - 缺陷：Space 侧重复导入同一份 v1 备份会重复添加自选。修不修、什么时候修，由 Tom 定（在 GFT 对话里修，不在本阶段追加）。
5. **域名 / VPS（本阶段不做）**
   - 如以后想要独立域名再单独确认购买；VPS 不需要（纯静态站）。

---

## 八、预计未来运行成本

- **当前：0 元/月。** 静态托管（GitHub Pages）免费，所有数据 API 免费免 Key，Git 私有仓库免费。
- **可选（以后、购买前单独确认）**：独立域名约 USD 10–15/年；VPS 不需要；如需关闭页面后的预警后台监控，需后端或定时任务，可能产生费用，方案与费用另行确认后再定。
- **不会产生的费用**：本阶段未开通任何付费服务；Space 与便携版均不产生服务器费用。

---

## 附：验收证据索引

- 退出测试 v2：`~/workspace/projects/personal-infrastructure-hq/EXIT-TESTS-v2.md`
- VM 演练日志：`~/workspace/projects/personal-infrastructure-hq/docs/drill-vm-2026-11-24.log`
- 部署修复说明：`~/workspace/projects/personal-infrastructure-hq/DEPLOY-FIX.md`
- 灾难恢复记录：`~/workspace/projects/personal-infrastructure-hq/DRILL-REPORT.md`
- 便携版脱离测试：`~/workspace/projects/global-finance-terminal/DETACHMENT-TEST.md`
- 共享规范：`~/workspace/projects/shared/specs/finance-terminal-v1.md`；共享核心：`~/workspace/projects/shared/js/finance-core.js`；测试：`~/workspace/projects/global-finance-terminal/tests/finance-core.test.js`（33 组全过）
- 本轮验收后本地 git：`c20ae32 GFT: GitHub 私有仓库准备`（共 4 提交，未推远程）
- 灾难恢复演练临时目录已验证通过（`/tmp/dr-clean`，clone 0.115 秒，全流程约 2 秒），演练后可删除，不影响原仓库。

**验收结论**：本阶段 GFT 独立化核心工作已完成并通过实测，但 7 项退出测试为 **3 通过 / 2 部分通过 / 2 不通过**，未达成 7/7。剩余卡点全部是需要 Tom 亲自操作的事（GitHub 登录、密钥口令、实机 Safari）加一个待修复的 Space 去重缺陷。按 Tom 要求，完成后暂停，不进入下一阶段，等 Tom 审核确认。
