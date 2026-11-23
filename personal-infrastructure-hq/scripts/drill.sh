#!/usr/bin/env bash
# drill.sh — VM 替换模拟 + 灾难恢复演练 (受控, 只动 /usr/bin 与 /etc 单元, 绝不动 home 数据)
# 用法:
#   bash drill.sh check     # 只做健康检查: restore.sh --check + Dashboard + 供应商数
#   bash drill.sh vm-drill  # 停服务 -> 移走二进制与单元 -> restore.sh 恢复 -> 验证 (计时)
#   bash drill.sh dr        # 灾难恢复: 校验复活包 zip + 密钥 blob 解密验证 + 部署包验证 (需先有包)
# 所有输出应重定向到演练日志, 不记 Key。示例:
#   bash drill.sh vm-drill 2>&1 | tee ~/workspace/projects/personal-infrastructure-hq/docs/drill-vm-<date>.log
set -euo pipefail

RESTORE="$HOME/workspace/free-llm-restore/restore.sh"
BACKUP_DIR="$HOME/workspace/backups"

check() {
  echo "== Free-LLM 健康检查 $(date -Is) =="
  bash "$RESTORE" --check
  echo "--- Dashboard ---"
  curl -s -o /dev/null -w 'Dashboard HTTP %{http_code}\n' http://127.0.0.1:4000/ || echo "Dashboard 不可达"
  echo "--- 服务状态 ---"
  systemctl is-active free-llm.service 2>&1 || true
  free-llm --version 2>&1 | head -n 2 || echo "free-llm 二进制不可用"
}

vm_drill() {
  echo "== VM 替换模拟演练 $(date -Is) =="
  echo "--- 演练前状态 ---"
  check || true
  echo "--- 记录配置哈希结构 (只记文件哈希, 不记内容) ---"
  sha256sum "$HOME/.free-llm/config.json" 2>/dev/null || echo "config.json 不存在"
  START=$(date +%s)
  echo "--- 停服务 ---"
  sudo systemctl stop free-llm.service 2>/dev/null || systemctl --user stop free-llm.service 2>/dev/null || echo "WARN: 停服务命令未成功, 继续 (可能无 systemd 用户会话)"
  echo "--- 移走二进制与 systemd 单元 (模拟 VM 替换: 只动 /usr/bin 与 /etc, 绝不动 home) ---"
  sudo mv /usr/bin/free-llm /tmp/hq-drill/free-llm.bak 2>/dev/null || mv /usr/bin/free-llm /tmp/hq-drill/free-llm.bak 2>/dev/null || echo "WARN: /usr/bin/free-llm 移走失败或不存在"
  sudo mv /etc/systemd/system/free-llm.service /tmp/hq-drill/free-llm.service.bak 2>/dev/null || echo "WARN: 单元文件移走失败或不存在"
  echo "--- 确认模拟损坏状态: 服务应不可用 ---"
  curl -s -o /dev/null -w '演练中 Dashboard HTTP %{http_code}\n' --max-time 3 http://127.0.0.1:4000/ || echo "演练中 Dashboard 不可达 (符合预期)"
  echo "--- 执行 restore.sh 恢复 ---"
  bash "$RESTORE"
  END=$(date +%s)
  echo "恢复耗时: $((END-START)) 秒"
  echo "--- 演练后验证 ---"
  check
  echo "--- 配置未变验证 ---"
  sha256sum "$HOME/.free-llm/config.json" 2>/dev/null || echo "config.json 不存在"
  echo "== VM 模拟演练结束 $(date -Is) =="
}

dr() {
  echo "== 灾难恢复演练 $(date -Is) =="
  echo "--- 复活包 zip 完整性 ---"
  latest=$(ls -t "$BACKUP_DIR"/muse-revival-pack-*.zip 2>/dev/null | head -n 1)
  echo "最新复活包: $latest"
  unzip -t "$latest"
  echo "--- 密钥加密备份解密验证 (需口令, 见 key-backup.sh verify) ---"
  echo "请手动运行: bash scripts/key-backup.sh verify <blob路径>"
  echo "--- 部署包验证 ---"
  if [ -d /tmp/hq-drill/deploy ]; then
    echo "部署包存在: /tmp/hq-drill/deploy, 重新跑本地服务抽查 index.html"
    (cd /tmp/hq-drill/deploy && python3 -m http.server 8124 >/tmp/hq-drill/dr-http.log 2>&1 & echo $! > /tmp/hq-drill/dr-http.pid)
    sleep 1
    curl -s -o /dev/null -w '部署包 index.html HTTP %{http_code}\n' http://127.0.0.1:8124/index.html
    kill "$(cat /tmp/hq-drill/dr-http.pid)" 2>/dev/null || true
  else
    echo "部署包不存在 (package-deploy.sh 尚未对真实项目执行, 见 DEPLOY-FIX.md)"
  fi
  echo "== 灾难恢复演练结束 $(date -Is) =="
}

case "${1:-}" in
  check) check ;;
  vm-drill) vm_drill ;;
  dr) dr ;;
  *) echo "用法: bash drill.sh {check|vm-drill|dr}"; exit 1 ;;
esac
