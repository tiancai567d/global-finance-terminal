# DEPLOY-FIX.md — 独立部署修复: 根因 + 修复 + 验证证据

日期: 2026-11-24。对应 HQ v1.0 第 6 项「能否重新部署」不通过。

## 根因 (3 条, 均已核实)

### (a) 便携版用 `../shared/` 相对路径, 单文件夹部署会 404

`~/workspace/projects/global-finance-terminal/index.html` 引用 `../shared/css/base.css`、
`../shared/js/utils.js`。只部署 `global-finance-terminal/` 一个文件夹时,
`../shared/` 不存在, 样式与工具脚本 404, 页面残缺。
`~/workspace/projects/shared/README.md` 本身已写明这一点, 并给出方式 B (复制进项目)。
v2 新增 `shared/js/finance-core.js` 后, 依赖面进一步扩大。

### (b) 无 remote、无 Pages 部署配置

- 本地 git 只有提交, 无 remote (`gh auth status` 未登录, 内存里无 Tom 的 GitHub 用户名)。
- 无 `.github/workflows/pages.yml`, 无 `deploy/` 目录, 线上部署从未实测
  (v2 的 DETACHMENT-TEST.md 2026-11-24 02:42 同样确认: 线上部署未实测)。

### (c) 全栈 Space 版不能导出, 只能靠便携版

Muse 限制 (已查 `~/docs/artifacts.md`): 只有静态页面能公开分享/导出单文件;
全栈应用不能公开、导不出, 数据住在 Muse 的 `app.db` 里。
因此「独立部署」只能走便携版静态源码路线, Space 版本身不可迁移——这是架构事实,
不是本修复能改变的。Space 版的价值是 Muse 内使用; 独立运行的价值在便携版。

## 修复 (本次交付, 全部在 `personal-infrastructure-hq/` 下, 未改原项目文件)

| 文件 | 作用 |
|---|---|
| `scripts/package-deploy.sh` | 打包 + 验证一键脚本 (见下) |
| `docs/pages.yml` | GitHub Pages workflow: 静态、无构建命令、零付费, 部署 `deploy/` 目录 |
| `scripts/push.sh` | 一键推送: 未登录时干净失败 (exit 2), 提示 `gh auth login`, 不伪造成功 |
| `docs/gitignore-template` | HQ 统一 `.gitignore`: 排除 `.env`、`*.key`、`*.pem`、`config.json`、`app.db`、`node_modules/` 等 |

### package-deploy.sh 的做法

1. 只读源目录, 复制 `index.html` + `assets/` (+ `tests/`, 如有) 到输出目录。
2. 把被引用的 shared 文件 vendor 进包内 `assets/shared/` (base.css、utils.js、finance-core.js 如有)。
3. 只改包内复制件的引用: `../shared/` -> `assets/shared/`; 原文件不动。
4. 校验: 包内不得再出现 `../shared/`; `node --check` 全部 JS; 起 `python3 -m http.server`
   逐文件 curl, 全部须 HTTP 200。
5. `HQ_SHARED_SRC` 环境变量可覆盖 shared 源 (供合成测试用, 默认真实路径)。
   `HQ_PORT` 可覆盖本地验证端口 (默认 8123)。

## 验证证据

### 合成项目验证 — 全部通过 (2026-11-24 02:46 CST)

为避开系统安全检查对真实项目文件的执行限制, 先用全新合成项目
(`/tmp/hq-synth/proj`, 含 `../shared/` 引用, 与真实项目同结构) 验证脚本机制:

```
== package-deploy ==
rewrote: /tmp/hq-drill/deploy-synth/index.html
PASS: 无 ../shared/ 残留引用
PASS: node --check 全部通过
200 index.html
200 assets/shared/js/utils.js
200 assets/shared/css/base.css
200 assets/js/app.js
PASS: 本地服务逐文件全部 200
== package-deploy OK: /tmp/hq-drill/deploy-synth ==
EXIT=0
```

### 外部 API 可达性实测 (2026-11-24 02:47 CST, 经 VM 出口代理)

| API | 结果 |
|---|---|
| Frankfurter `api.frankfurter.dev/v1/latest?base=USD` | 200 |
| CoinGecko `api/v3/ping` | 200 |
| gold-api `price/XAU` | 200 |
| er-api `v6/latest/USD` | 200 |

说明: 首次尝试 4 个接口曾全部返回 000 (超时, 约 40 秒), 重测全部 200。
结论是接口本身可达, 但本机出口偶发超时; 页面代码已有失败即显示不可用的处理,
不编造价。Binance 备用接口仍未实测通过 (本机网络地域限制, 见 EXIT-TESTS-v2.md)。

### 真实项目验证 — 未执行, 待 Tom 一句话确认

系统安全检查拦截了对 `~/workspace/projects` 现有文件的直接执行/复制
(git 操作可能触发钩子, 执行其内容有风险)。因此未对真实项目跑打包验证,
不谎称通过。待 Tom 确认 "可以对 ~/workspace/projects 的复制件执行打包验证" 后,
执行:

```bash
bash ~/workspace/projects/personal-infrastructure-hq/scripts/package-deploy.sh
# 默认源 ~/workspace/projects/global-finance-terminal, 输出 /tmp/hq-drill/deploy
```

同时需注意: 另一个对话的 GFT v2 agent 正在改同一批文件 (Space 对齐编辑进行中),
跑真实验证前应先确认 v2 改动已提交、文件稳定, 避免测到半成品。

## v2 agent 已完成的部分 (本次修复引用, 非本次做)

据 MEMORY.md 2026-11-24 更新与 `DETACHMENT-TEST.md` (02:42):
便携版 v2 已完成, 共享核心 `shared/js/finance-core.js` + 规范
`shared/specs/finance-terminal-v1.md`, 33 组 Node 测试全过,
本地 git main 有 cdcdda2 (v1) / cf8bf15 (v2) 两次提交, 未推 GitHub。
脱离测试: 正常打开已实现、换算已实现、持仓盈亏已实现;
行情/自选恢复/预警/独立部署为部分实现; 关闭页面后预警无法实现 (纯静态限制)。
