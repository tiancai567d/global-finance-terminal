# Shared — 个人网站门户共享组件

所有 Spaces / 独立工具项目共用的最小组件库。目标：以后每个项目不重复造轮子，统一门户挂载时风格一致。

## 目录

```
shared/
  README.md          本说明
  css/base.css       共享基础样式（深色主题变量、按钮、卡片、表单、响应式断点）
  js/utils.js        共享工具（数字/时间格式化、带超时 fetch、localStorage 封装）
  js/finance-core.js 共享金融核心逻辑（纯函数：换算/持仓/预警/新鲜度/备份/CSV，无 DOM、无 fetch、无 localStorage；浏览器 window.FinanceCore，Node 可 require）
  specs/finance-terminal-v1.md  Space 版与独立网站版共用的数据结构 / API / 标注规范
```

## 如何复用（两种方式，任选其一）

### 方式 A：相对路径引用（推荐，同一仓库/同一门户内）

项目与 `shared/` 放在同一父目录时，例如：

```
projects/
  shared/
  global-finance-terminal/
    index.html
```

在 `index.html` 中：

```html
<link rel="stylesheet" href="../shared/css/base.css">
<script src="../shared/js/utils.js"></script>
```

注意：GitHub Pages 等静态托管上，相对路径 `../shared/` 只有在 `shared/` 也一起部署时才有效。
如果只单独部署某一个项目文件夹，请用方式 B。

### 方式 B：复制进项目（单独部署时）

把需要的文件复制到项目内，并改成本地路径：

```bash
cp -r ../shared/css assets/shared-css/
cp ../shared/js/utils.js assets/js/shared-utils.js
```

```html
<link rel="stylesheet" href="assets/shared-css/base.css">
<script src="assets/js/shared-utils.js"></script>
```

Global Finance Terminal 当前采用方式 A（引用 `../shared/`），
并在 README 的部署说明中写明：单独部署时需把 `shared/` 一起上传，
或改用方式 B 复制。

## 约定

- 不依赖任何框架、不依赖构建工具，纯 HTML/CSS/JS，可直接用静态托管部署。
- 所有工具函数挂在全局 `window.SharedUtils` 下，避免命名冲突。
- 不写任何业务数据、不写任何假价格；只提供格式化与请求工具。
- 新增共享组件时，先更新本文件，再让引用它的项目回归验证。
