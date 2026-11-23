# projects — 个人网站门户项目源码（本地 Git 仓库）

所有独立工具项目的便携版源码都在这里：每个项目可独立运行、独立部署，
最终整合为统一的个人网站门户（门户首页链接到各项目子路径，如 `/finance/`）。

## 目录

```
projects/
  README.md                  本文件
  .git/                      本地 Git 仓库（分支 main）
  global-finance-terminal/   全球金融终端（便携版）
  shared/                    共享组件：css/base.css、js/utils.js、
                             js/finance-core.js、specs/finance-terminal-v1.md
```

## Git 版本（本地已有，未推远程）

```bash
git log --oneline
v1: finance terminal portable
v2: shared finance-core, export/import, freshness, fallback
（以 `git log --oneline` 的实际哈希为准）
```

- 本地仓库已建立，分支 `main`，v1/v2 两次提交均已完成。
- **尚未推 GitHub**：本机未登录 GitHub，无远程仓库，未创建任何远程账号，
  未虚构已推送。以下推送步骤需 Tom（或有 GitHub 账号的操作者）在有账号的机器上执行。

## 推到 GitHub 的步骤（约 5 分钟，免费）

```bash
cd ~/workspace/projects
# 1. 在 GitHub 网页上新建一个空仓库，例如 finance-terminal（不要勾选 README/.gitignore）
# 2. 关联远程仓库（把 <用户名> 换成你的 GitHub 用户名）：
git remote add origin https://github.com/<用户名>/finance-terminal.git
# 3. 推送：
git push -u origin main
```

推送后部署见 `global-finance-terminal/README.md`（GitHub Pages / Vercel /
Netlify / Cloudflare Pages 四选一，均免费）。更新时只需改代码、commit、再 push，
静态托管会自动重新部署，无数据库迁移、无服务器费用。

## 约定

- 每个项目：前端 / 数据接口 / 业务逻辑分离；核心逻辑放 `shared/`，各项目共用；
  不依赖 Muse 登录、数据库或内部 API；不使用付费 API，不产生服务器费用。
- 每完成一个阶段提交一次 Git，提交信息写清版本与改动。
- 新项目按同样结构新建文件夹，并引用 `shared/` 的通用组件。
