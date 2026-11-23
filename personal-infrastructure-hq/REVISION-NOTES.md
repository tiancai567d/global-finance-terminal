# REVISION-NOTES.md — 相对 HQ v1.0 的改动 (供之后更新 PDF 用)

HQ v1.0: `~/workspace/your_files/personal-infrastructure-hq-architecture/personal-infrastructure-hq-architecture.pdf`
(15 页, 2026-11-24 02:38)。本次修复 (Tom 选 B) 后需更新的内容如下。

## 要改的结论

1. **第 6 项「能否重新部署」仍不通过, 但根因已拆解并部分修好。**
   v1 只写了不通过; v2 补充: 根因是 (a) `../shared/` 相对路径、(b) 无 remote 与 Pages 配置、
   (c) 全栈 Space 不能导出。修复: 打包脚本已写并在合成项目验证全过、Pages workflow 已写、
   push.sh 已写并实测干净失败。仍缺: GitHub 登录 + 线上部署实测。
2. **第 7 项从「未逐项打分」改为「不通过, 附依赖清单」。**
   新增一张表: Space 数据与 app.db、Muse cron/钩子、Secure Vault、聊天记录与记忆、
   Muse 账号, 逐项写是否只有 Muse 能访问及替代方案。
3. **第 4 项「维护 API」降为部分通过。**
   新增两点: Binance 备用在本机网络被地域限制拒绝; Space 导出格式与便携版未对齐
   (对齐编辑进行中, 完成前备份互导不了)。
4. **新增「关闭页面后预警无法实现」为永久性限制。**
   纯静态站无后端/定时任务, 关闭页面后无人监控价格。如需后台监控, 需另加后端或第三方
   监控服务 (会产生费用, 需 Tom 另行确认, 本期不做)。不要在更新版中写成「待实现」。

## 要新增的章节/附录

- **部署打包规范**: vendor shared 进包、改写 `../shared/` -> `assets/shared/`、
  `node --check` + 本地服务逐文件 200 验收 (脚本 `scripts/package-deploy.sh`)。
- **GitHub 推送规范**: `scripts/push.sh` (未登录 exit 2)、`docs/pages.yml`
  (静态、无构建、零付费)、`docs/gitignore-template`。
- **密钥备份规范**: gpg AES256 对称加密、口令只存 Tom 的 iPhone 锁定备忘录、
  只备份结构 (供应商名、key 数量、路由器 key 是否存在)、真 Key 仍在 Secure Vault、
  加密备份恢复的是结构不是真 Key (脚本 `scripts/key-backup.sh`)。
- **演练制度**: VM 模拟 (停服务、移走二进制与单元、restore.sh 恢复、计时、配置哈希比对)
  与灾难恢复演练 (复活包 `unzip -t`、部署包验证、密钥 blob 解密验证),
  本次实测恢复 21 秒、配置哈希不变。演练日志存 `docs/drill-vm-2026-11-24.log`。
- **费用重申**: 阶段 0-2 零付费; 本次未买域名/VPS、未开通付费服务。

## 要修正的事实

- 本地 git 现有两次提交: cdcdda2 (v1) / cf8bf15 (v2), main 分支, 未推 GitHub
  (v1 写的是 "1 个提交 cdcdda2 (v1)", 已过时; 来源: MEMORY.md 2026-11-24 更新)。
- GFT 便携版 v2 已完成: `shared/js/finance-core.js` + `shared/specs/finance-terminal-v1.md`,
  33 组 Node 测试全过; 脱离测试 DETACHMENT-TEST.md (2026-11-24 02:42) 已出,
  正常打开/换算/持仓盈亏已实现, 其余部分实现。
- Free-LLM 版本 1.0.2, Dashboard 200, 3 供应商 (本次演练前后一致)。
- 外部 API 实测: Frankfurter / CoinGecko / gold-api / er-api 全部 200 (经出口代理);
  首次尝试曾出现 000 超时, 重测通过, 出口偶发超时已记录。

## 不改的内容

- 最高原则、统一架构、技术栈默认选型、备份 3-2-1 (RPO 24h / RTO 4h)、阶段 0-4 实施计划框架:
  本次只修了第 6 项的部分根因与演练证据, 架构本身未变, 不需要重写。
- PDF 更新时机: 等 Tom 完成 GitHub 登录 + 口令两步、线上部署实测通过后,
  再出 v2.0 PDF (目标 7/7), 避免为中间态反复出版本。
