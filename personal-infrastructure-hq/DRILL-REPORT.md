# DRILL-REPORT.md — VM 模拟 + 灾难恢复演练全记录

日期: 2026-11-24 (时间均为 Asia/Shanghai; 工具日志内为 UTC 2026-11-23 18:xx, 两者一致)。
原始日志: `docs/drill-vm-2026-11-24.log` (演练全程输出)。
全程不记任何 Key 值, 只记结构、数量与哈希。

## 1. VM 替换模拟演练 — 通过

### 演练前状态 (02:45 CST)

- `restore.sh --check`: HEALTHY。binary 1.0.2、5 个单元齐全、服务 active、Dashboard 200、config OK。
- 配置哈希 (只记哈希): `3520f5c6587572f1283c0423f59448ec74cdb2b7bf37529c0099c15e93f2865b`
- 供应商结构: google-ai-studio 1 key、groq-cloud 1 key、openrouter 1 key、路由器 key 存在。

### 破坏阶段 (模拟 VM 替换, 只动 /usr/bin 与 /etc, 绝不动 home)

- `systemctl stop free-llm.service` — 服务已停。
- 移走 `/usr/bin/free-llm` 软链 -> `/tmp/hq-drill/vm-sim/`。
- 移走 5 个 systemd 单元 -> `/tmp/hq-drill/vm-sim/`:
  free-llm.service、free-llm-healthcheck.service、free-llm-healthcheck.timer、
  free-llm-watchdog.service、free-llm-watchdog.timer。随后 `systemctl daemon-reload`。
- 确认损坏状态: `restore.sh --check` 报告 binary MISSING、5 个单元 MISSING、
  服务 NOT active、Dashboard NOT reachable、config OK, 结论 UNHEALTHY, exit 1。
  curl Dashboard 返回 000 (不可达, 符合预期)。
- 保真度说明: 真实 VM 替换还会清空 `/usr/lib/node_modules/free-llm/` (二进制实体),
  本次只移走了入口软链。恢复脚本从 GitHub 重新安装, 覆盖了实体目录, 恢复路径是真实的。

### 恢复阶段 — 21 秒, exit 0

- `bash ~/workspace/free-llm-restore/restore.sh`: 从 GitHub 安装, 19 秒装好 1.0.2,
  依次写回各单元并启用 watchdog / radar / panel / dispatch-stats / revival 定时器,
  结论 `DONE, dashboard HTTP 200`。总耗时 21 秒。

### 恢复后验证

- `restore.sh --check`: HEALTHY (binary 1.0.2、5 单元齐全、服务 active、Dashboard 200、config OK), exit 0。
- Dashboard 200 (curl 实测)。
- 配置哈希与演练前完全一致: `3520f5c6587572f1283c0423f59448ec74cdb2b7bf37529c0099c15e93f2865b`。
- 供应商结构不变: 3 家各 1 key, 路由器 key 存在。`free-llm --version` = 1.0.2。

## 2. 复活包完整性校验 — 通过

- 最新包 `~/workspace/backups/muse-revival-pack-2026-11-23.zip`,
  `unzip -t` 结论: `No errors detected in compressed data`。
- 备份机制本身 (每日 03:00 脚本备份到 Google Drive「Muse 复活包」, 保留 30 天)
  未改动, 仍按原规则运行。

## 3. 密钥加密备份 — 部分完成 (假数据通过, 真实备份待口令)

- 脚本: `scripts/key-backup.sh` (gpg 对称加密 AES256)。
- 假数据加解密往返测试: 通过 (`PASS: 假数据加解密往返一致`, 2026-11-24 02:44)。
- 真实配置结构清点: 通过。3 家供应商各 1 key, 路由器 key 存在 (只记数量, 不记值)。
  清点中发现并修复一个 bug: 路由器 key 字段是 `api_key` (snake_case),
  初版脚本只查了 `apiKey/routerKey/key` 导致误报不存在, 已修正并重测为存在。
- 真实加密备份 (blob 存 `~/workspace/backups/`): **未执行**。
  原因: 需要 Tom 定的口令, 口令只存他 iPhone 锁定备忘录, 绝不写进文件/日志/聊天;
  不能凭空编一个口令 (Tom 打不开等于没备份, 还会误导)。
  执行方法 (Tom 给出口令后, 交互输入, 不落盘):
  `bash scripts/key-backup.sh backup`，随后 `bash scripts/key-backup.sh verify <blob>` 校验。
- 安全检查已写入脚本: 清点文件与加密 blob 在写入前/后均 grep 排查 `hsurr:` / `sk-` 等
  明文特征, 命中即拒绝。当前 `~/workspace/backups/` 下无任何 `.gpg` 文件。
- 诚实边界: 真 Key 在 Muse Secure Vault 里; 本备份恢复的是配置结构 (供应商、数量、
  路由器 key 是否存在), 不是真 Key。Vault 丢失时需 Tom 从备忘录重新录入。

## 4. 灾难恢复演练 (综合) — 部分完成

已做:
- git 本地仓库状态: 据 MEMORY.md 2026-11-24 更新, main 有 cdcdda2 (v1) / cf8bf15 (v2),
  未推 GitHub。本次未对 `~/workspace/projects` 执行 git 命令 (系统安全检查拦截, 见下)。
- 部署包本地服务验证: 合成项目全过 (见 DEPLOY-FIX.md); 真实项目待确认。
- 复活包 zip 完整性: 通过 (上文)。
- Free-LLM 恢复验证: 通过 (上文, 21 秒)。
- 密钥加密备份解密验证: 假数据通过; 真实 blob 不存在, 待口令后补测。

未做 / 待确认:
- 真实项目从干净复制件的 git clone + 打包 + 服务验证 (待 Tom 确认对复制件执行)。
- 真实密钥 blob 的备份与解密验证 (待 Tom 口令)。
- 线上部署 (GitHub Pages) 实测 (待 GitHub 登录)。

## 5. 本次演练中遇到的阻塞 (如实记录)

1. 系统安全检查拦截了对 `~/workspace/projects` 现有文件的直接执行/复制
   (git 操作可能触发钩子)。因此真实项目打包验证与 git 就绪检查未亲手执行,
   相关结论引用 v2 agent 的 DETACHMENT-TEST.md (02:42) 与 MEMORY.md 更新,
   并在 EXIT-TESTS-v2.md 中按「未亲手验证」标注。脚本机制已在合成项目上验证通过。
2. 外部 API 首次 curl 曾全部返回 000 (超时), 重测全部 200。结论: 接口可达,
   但本机出口偶发超时; 页面已有失败显示不可用的处理。
3. 演练中 `env` 输出曾包含出口代理凭证——本次报告与所有文档均不记录任何凭证值;
   代理只在系统环境变量里, 不写进代码、日志与备份。
