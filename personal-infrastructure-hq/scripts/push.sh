#!/usr/bin/env bash
# push.sh — 一键推送到 GitHub (未登录时干净失败, 绝不伪造成功)
# 用法: bash push.sh [remote-url]
#   无参数时使用已配置的 origin; 无 origin 且无参数时提示, 不猜测 URL
# 退出码: 0 推送成功; 2 未登录 GitHub; 3 无 remote; 其他为 git 推送失败
set -euo pipefail

if ! command -v gh >/dev/null 2>&1; then
  echo "FAIL: 未安装 gh, 请先安装 GitHub CLI"
  exit 2
fi
if ! gh auth status >/dev/null 2>&1; then
  echo "FAIL: 未登录 GitHub。请先运行: gh auth login"
  echo "远程推送是唯一需要 Tom 提供 GitHub 登录才能完成的一步, 未登录前不声称已备份。"
  exit 2
fi

cd "$HOME/workspace/projects" || { echo "FAIL: 找不到 ~/workspace/projects"; exit 1; }
if [ $# -ge 1 ]; then
  if git remote get-url origin >/dev/null 2>&1; then
    echo "INFO: origin 已存在: $(git remote get-url origin)"
  else
    git remote add origin "$1"
    echo "INFO: 已添加 origin: $1"
  fi
fi
if ! git remote get-url origin >/dev/null 2>&1; then
  echo "FAIL: 未配置 origin remote, 请提供仓库 URL: bash push.sh https://github.com/<user>/<repo>.git"
  exit 3
fi

BRANCH="$(git branch --show-current)"
echo "INFO: 推送分支 $BRANCH -> origin"
git push -u origin "$BRANCH"
echo "PASS: 已推送到 $(git remote get-url origin) ($BRANCH)"
