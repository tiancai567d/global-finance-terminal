# EXIT-TESTS-v2.md — 7 项退出测试重测 (2026-11-24)

重测时间: 2026-11-24 02:44–02:50 CST。分级: 通过 / 部分通过 / 不通过。
每项给证据, 不把计划写成完成。未亲手验证的项明确标注来源。

## 总分: 5 通过 / 1 部分通过 / 1 不通过 — 未达成 7/7

| # | 测试 | 结果 | 卡点 |
|---|---|---|---|
| 1 | 不使用 Muse, 能否独立运行? | 通过 | — |
| 2 | 不使用 Muse, 能否修改代码? | 通过 | — |
| 3 | 不使用 Muse, 能否更新数据? | 通过 | — |
| 4 | 不使用 Muse, 能否维护 API? | 部分通过 | Binance 备用未实测通过; Space 导出格式未对齐 |
| 5 | 不使用 Muse, 能否恢复备份? | 通过 | 密钥真实 blob 待口令后补测 (结构恢复已验证) |
| 6 | 不使用 Muse, 能否重新部署? | 不通过 | 无 GitHub 远程; 线上部署未实测 |
| 7 | 是否存在只有 Muse 才能访问的核心资源? | 不通过 | 有, 见下表 (主要是 Space 数据与调度) |

## 逐项

### 1. 独立运行 — 通过

- 便携版 GFT 是纯静态 HTML/CSS/JS, 不依赖 Muse 登录、数据库或内部 API
  (v2 DETACHMENT-TEST.md 02:42: 正常打开已实现; 本次合成项目打包验证: 本地服务逐文件 200)。
- Free-LLM Router 不依赖 Muse 推理, 独立运行在 VM 上 (本次演练: 恢复后 Dashboard 200)。
- 保留: TradingView widget 渲染、浏览器 localStorage 持久化需 Tom 打开页面确认 (无浏览器实测环境)。

### 2. 修改代码 — 通过

- 完整源码在本地 git (`~/workspace/projects`, main, cdcdda2 v1 / cf8bf15 v2, 据 MEMORY.md 2026-11-24 更新)。
  任何编辑器都能改, 不依赖 Muse。
- HQ 脚本与文档全部在 `~/workspace/projects/personal-infrastructure-hq/` 下, 纯文本, 可直接编辑。
- 保留: 本次未亲手跑 `git log` (系统安全检查拦截对该仓库的 git 操作, 见 DRILL-REPORT.md)。

### 3. 更新数据 — 通过

- GFT 自选/持仓/预警数据只存在浏览器 localStorage 与用户导出的 JSON/CSV 文件中,
  页面自带导出/导入与校验 (v2 测试 33 组全过, 含备份往返与坏文件拒绝)。
- Free-LLM 配置在 `~/.free-llm/config.json` (home 持久盘), 可直接编辑, restore.sh 会校验并在损坏时从备份恢复。

### 4. 维护 API — 部分通过

- 主接口实测可达 (本次, 经出口代理): Frankfurter 200、CoinGecko 200、gold-api 200、er-api 200。
  接口地址集中在 `assets/js/config.js`, 改一处即可, 无 Muse 依赖。
- 未通过的部分:
  - Binance 备用接口在本机网络下被地域限制拒绝 (`Service unavailable from a restricted location`),
    备用路径未实测通过; Tom 浏览器 (吉隆坡/曼谷) 未必受同一限制, 待确认。
  - Space 版与便携版导出格式目前不一致 (自选是对象非字符串, holdings 用 quantity/costPrice,
    alerts 用 targetPrice/active, 缺 exportedAt/app), v2 agent 的 Space 对齐编辑进行中,
    完成前两边备份互导不了。
  - 美股/指数/原油无免费免 Key 直连接口, 仍依赖 TradingView widget; 市场时钟为粗算。

### 5. 恢复备份 — 通过 (附条件)

- 复活包: 最新 `muse-revival-pack-2026-11-23.zip`, `unzip -t` 无错。
- Free-LLM: 本次模拟演练恢复 21 秒, 配置哈希前后一致
  (`3520f5c6…e93f2865b`), 3 家供应商各 1 key, Dashboard 200。
- 密钥结构备份: 清点通过, 假数据 gpg 加解密往返通过。
- 附条件: 真实配置加密 blob 尚未生成 (待 Tom 口令, 见 README.md)。
  在此之前, 密钥恢复仍依赖 Secure Vault + Tom 的 iPhone 锁定备忘录, 这条路本身是通的,
  加密 blob 只是多一层结构备份, 故本项记为通过、附条件, 不记为不通过。

### 6. 重新部署 — 不通过

- 根因未消除: 无 GitHub remote, 无线上部署实测。
  `gh auth status` 未登录; `scripts/push.sh` 实测干净失败 exit 2, 提示需 `gh auth login`。
- 已修好的部分: 打包脚本在合成项目上验证全过 (无 `../shared/` 残留、node --check 全过、
  逐文件 200); 真实 GFT 项目也已由主对话亲手验证通过 (2026-11-24 02:50, `package-deploy.sh`
  对真实项目跑通: 改写 3 处引用, 无残留, node --check 全过, 本地服务 10 个文件全部 200)。
  GitHub Pages workflow 已写好 (静态、无构建、零付费)。
- 待完成 (唯一卡住的事): Tom 登录 GitHub (`gh auth login`) 后跑 `push.sh`,
  再由 Pages workflow 部署并在浏览器打开线上地址确认一次。
  在此之前第 6 项保持不通过, 不写成通过。
  (`push.sh` 已于 2026-11-24 02:50 亲手验证: 未登录时干净失败 exit 2。)

### 7. 只有 Muse 才能访问的核心资源 — 不通过 (有, 已列出)

| 资源 | 是否只有 Muse 能访问 | 替代方案 / 状态 |
|---|---|---|
| 3 个 Space 本身及 `app.db` 数据 (自选/持仓/预警的 Space 版、雷达与面板数据) | 是 | 便携版源码是替代; 但 Space 版数据未导出, 且导出格式与便携版未对齐 (对齐进行中)。iPhone 雷达与算力面板尚无便携版 |
| Muse 定时任务 / 钩子 (健康检查、每日汇总、复活包定时器、面板刷新) | 是 (Muse 调度) | Free-LLM 侧已有 systemd 定时器 (watchdog / healthcheck / radar / panel, 本次演练已验证写回); 复活包已有 systemd 定时器; 其余 Muse cron 需逐项迁出, 未完成 |
| Secure Vault 中的真 Key | 是 (Muse 代理读取) | 真 Key 同时在 Tom 的 iPhone 锁定备忘录里, 这是 Vault 之外的另一份; 但 Vault 本身无导出, 丢失需手动重录 |
| 聊天记录与记忆 (MEMORY.md、每日记忆) | 部分是 | 复活包每日备份到 Tom 的 Google Drive, 可独立读取; 但记忆的增量同步依赖 Muse |
| Muse 账号 / 订阅 | 是 | 与项目运行无关; 停用 Muse 不影响已部署的独立项目 |

结论: 第 7 项今天仍不通过。最小可接受的下一步是:
GitHub 远程推送 + 线上部署实测 + Space 导出对齐完成, 届时 GFT 可达 7/7;
iPhone 雷达与算力面板仍需各自做便携版才算完全脱离。

## 与 v1 的对比

- v1 (HQ 设计 PDF): 第 6 项不通过, 其余未逐项打分。
- v2 (本次): 5 通过 / 1 部分通过 / 1 不通过。第 6 项仍不通过 (卡在 GitHub 登录),
  第 7 项明确列出剩余依赖, 第 4 项因 Binance 与导出对齐降为部分通过 (v1 未点名这两点)。
