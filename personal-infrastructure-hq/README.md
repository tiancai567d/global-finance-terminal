# Personal Infrastructure HQ — 总览

**状态: 修复阶段 (Tom 选 B, 2026-11-24)。先修好再进入实施, 目标 7 项退出测试 7/7, 阶段 0-2 零付费。**

最高原则: 所有核心资产归 Tom 控制, Muse 只是可替换的开发工具, 不能成为系统运行的单点依赖。

## 目录

```
personal-infrastructure-hq/
  README.md            本文件: 总览与当前状态
  DEPLOY-FIX.md        部署修复: 根因 + 修复 + 验证证据
  DRILL-REPORT.md      演练全记录: VM 模拟 + 灾难恢复
  EXIT-TESTS-v2.md     7 项退出测试重测 (逐项 + 证据)
  REVISION-NOTES.md    相对 HQ v1.0 改了什么 (供更新 PDF 用)
  scripts/
    package-deploy.sh  打包: 项目 + vendor shared -> 自包含部署包, 并验证
    push.sh            一键推送 GitHub (未登录干净失败, 不伪造成功)
    key-backup.sh      密钥配置结构备份 (gpg AES256, 只记数量不记值)
    drill.sh           演练: check / vm-drill / dr
  docs/
    pages.yml          GitHub Pages workflow (静态, 无构建, 零付费)
    gitignore-template HQ 统一 .gitignore 模板
    drill-vm-2026-11-24.log  VM 模拟演练原始日志
```

## 2026-11-24 修复结果速览

| # | 修复项 | 结果 |
|---|---|---|
| 1 | 独立部署修复 | 脚本已写并在合成项目上验证全过; 真实项目验证待 Tom 确认后执行 (见 DEPLOY-FIX.md) |
| 2 | GitHub 远程备份准备 | 本地就绪 (v1 cdcdda2 + v2 cf8bf15, main 分支); 远程推送未完成, 本机未登录 GitHub, 唯一卡住的事 |
| 3 | VM 替换后完整恢复 | 模拟演练通过: 恢复 21 秒, Dashboard 200, 配置哈希不变 |
| 4 | 密钥安全备份与恢复 | 假数据加解密往返通过; 真实配置结构清点通过 (3 家各 1 key, 路由器 key 存在); 真实加密备份待 Tom 口令 |
| 5 | 灾难恢复演练 + 7 项重测 | 见 EXIT-TESTS-v2.md: 5/7 通过, 1 项部分通过, 1 项不通过 (GitHub 远程) |

## 唯一还卡住的事

**GitHub 登录。** 本机 `gh auth status` 未登录, 内存里没有 Tom 的 GitHub 用户名。
远程推送是唯一需要 Tom 提供 GitHub 登录才能完成的一步。
Tom 需要做的: 在本机运行 `gh auth login` (或提供已有仓库 URL), 然后跑 `bash scripts/push.sh`。
在那之前, 任何 "已备份到 GitHub" 的说法都是假的, 本文档不写。

## 另外两件待 Tom 的事 (不阻塞其余修复, 但影响 7/7)

1. **密钥备份口令**: 真实配置加密备份需要一个口令, 由 Tom 定、只存他 iPhone 锁定备忘录、
   绝不写进文件/日志/聊天。拿到口令后跑 `bash scripts/key-backup.sh backup` (交互输入)。
2. **真实项目部署验证**: 系统安全检查拦截了对 `~/workspace/projects` 现有文件的直接执行/复制
   (git 操作可能触发钩子)。脚本已在合成项目上验证通过, 对真实项目的打包验证需 Tom 一句话确认
   "可以对 ~/workspace/projects 的复制件执行打包验证" 后再跑。未确认前不跑, 不谎称通过。

## 诚实边界 (不粉饰)

- 关闭页面后的后台预警: 纯静态站无法实现, 需后端/定时任务 (另行确认, 可能产生费用, 本期不做)。
- Binance 备用行情: 本机出口网络被地域限制拒绝, 未实测通过; Tom 浏览器 (吉隆坡/曼谷) 未必受同一限制, 待确认。
- Space 版与便携版导出格式目前不一致 (自选/持仓/预警字段), v2 agent 的 Space 对齐编辑进行中,
  完成前两边备份互导不了。
- 浏览器端实测 (TradingView 渲染、localStorage、文件导入导出、通知弹出) 需 Tom 打开页面确认。
- 真 Key 只在 Muse Secure Vault 和 Tom 的 iPhone 锁定备忘录里; 本 HQ 的加密备份恢复的是配置结构,
  不是真 Key。Vault 丢失时需 Tom 从备忘录重新录入。

## 费用

阶段 0-2 零付费。本次修复未购买域名、VPS, 未开通任何付费服务。GitHub Pages / 静态托管均为免费层。
