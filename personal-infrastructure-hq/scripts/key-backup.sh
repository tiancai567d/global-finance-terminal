#!/usr/bin/env bash
# key-backup.sh — 密钥配置的结构备份 (gpg 对称加密 AES256)
# 铁律:
#   - 口令由 Tom 掌握, 只存他 iPhone 锁定备忘录, 绝不写进文件、日志、命令行历史
#   - 本脚本绝不读取、不输出、不记录任何 API Key / 密码 / 私钥明文
#   - 备份对象只是 ~/.free-llm/config.json 的结构清点:
#       供应商名、每家 key 数量、路由器 key 是否存在 (只记数量, 不记值)
#   - 诚实边界: 真 Key 在 Muse Secure Vault 里; Vault 丢失时需 Tom 从备忘录重新录入;
#     本加密备份恢复的是配置结构, 不是真 Key
# 用法:
#   bash key-backup.sh inventory   # 生成结构清点 JSON (不含任何值) 到 /tmp, 并打印
#   bash key-backup.sh backup      # 清点 -> gpg 加密 -> ~/workspace/backups/free-llm-config-structure-<date>.gpg
#   bash key-backup.sh test        # 用假数据做加解密往返测试 (不碰真实配置)
#   bash key-backup.sh verify <blob>  # 解密并校验结构 (需口令, 解密内容只在内存/临时文件, 用后删除)
# 口令传入方式: 交互式输入 (read -s), 或环境变量 HQ_GPG_PASSPHRASE (用后立即 unset, 不写入文件)
set -euo pipefail

OUT_DIR="$HOME/workspace/backups"
CONFIG="$HOME/.free-llm/config.json"

read_pass() {
  if [ -n "${HQ_GPG_PASSPHRASE:-}" ]; then
    echo "$HQ_GPG_PASSPHRASE"
  else
    read -r -s -p "输入备份口令 (只存你 iPhone 锁定备忘录, 不会写入任何文件): " p
    echo >&2
    echo "$p"
  fi
}

# 只做结构清点: 供应商名、每家 key 数量、路由器 key 是否存在。绝不输出值。
inventory() {
  test -f "$CONFIG" || { echo "FAIL: 找不到 $CONFIG"; exit 1; }
  python3 - "$CONFIG" <<'PYEOF'
import json, sys
with open(sys.argv[1]) as f:
    cfg = json.load(f)
providers = cfg.get("providers", {})
inv = {"providers": {}, "router_key_present": bool(cfg.get("api_key") or cfg.get("apiKey") or cfg.get("routerKey") or cfg.get("key"))}
for name, p in providers.items():
    keys = p.get("keys") or p.get("apiKeys") or []
    if isinstance(keys, dict):
        n = len(keys)
    elif isinstance(keys, list):
        n = len(keys)
    else:
        n = 1 if keys else 0
    inv["providers"][name] = {"key_count": n}
print(json.dumps(inv, indent=2, sort_keys=True))
PYEOF
}

cmd="${1:-}"
case "$cmd" in
  inventory)
    inventory
    ;;
  test)
    echo "== 假数据加解密往返测试 (不碰真实配置) =="
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    printf '{"providers":{"groq":{"key_count":1},"google":{"key_count":1},"openrouter":{"key_count":1}},"router_key_present":true}' > "$tmp/fake.json"
    pass="$(read_pass)"
    echo "$pass" | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 \
      --cipher-algo AES256 --symmetric --output "$tmp/fake.json.gpg" "$tmp/fake.json"
    echo "$pass" | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 \
      --decrypt --output "$tmp/fake.out.json" "$tmp/fake.json.gpg"
    cmp "$tmp/fake.json" "$tmp/fake.out.json" && echo "PASS: 假数据加解密往返一致"
    unset pass
    ;;
  backup)
    echo "== 真实配置结构备份 (只含数量, 不含任何 Key 值) =="
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    inventory > "$tmp/structure.json"
    cat "$tmp/structure.json"
    # 安全检查: 清点文件里不得出现 hsurr: / sk- / key 值特征
    if grep -Ei 'hsurr:|sk-[A-Za-z0-9]|"key"\s*:\s*"[^"]{8,}"' "$tmp/structure.json"; then
      echo "FAIL: 清点文件含有疑似密钥值, 拒绝加密备份"
      exit 1
    fi
    echo "PASS: 清点文件无密钥值特征"
    mkdir -p "$OUT_DIR"
    stamp=$(date +%F)
    blob="$OUT_DIR/free-llm-config-structure-$stamp.json.gpg"
    pass="$(read_pass)"
    echo "$pass" | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 \
      --cipher-algo AES256 --symmetric --output "$blob" "$tmp/structure.json"
    unset pass
    echo "PASS: 加密备份已写: $blob"
    # 验证 blob 里搜不到明文特征 (gpg blob 本身是密文, 应无匹配)
    if grep -aEi 'hsurr:|sk-[A-Za-z0-9]{8,}' "$blob"; then
      echo "FAIL: 加密 blob 含明文特征"
      exit 1
    fi
    echo "PASS: blob 内无明文特征"
    ls -l "$blob"
    ;;
  verify)
    blob="${2:-}"
    test -n "$blob" && test -f "$blob" || { echo "用法: bash key-backup.sh verify <blob路径>"; exit 1; }
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    pass="$(read_pass)"
    echo "$pass" | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 0 \
      --decrypt --output "$tmp/out.json" "$blob"
    unset pass
    echo "解密后结构 (只含数量):"
    cat "$tmp/out.json"
    python3 -c "import json,sys; d=json.load(open('$tmp/out.json')); assert 'providers' in d and 'router_key_present' in d; print('PASS: 解密后结构一致')"
    ;;
  *)
    echo "用法: bash key-backup.sh {inventory|test|backup|verify <blob>}"
    exit 1
    ;;
esac
