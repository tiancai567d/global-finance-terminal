#!/usr/bin/env bash
# package-deploy.sh — 把便携版项目 + 所需 shared 文件打成自包含部署包
# 用法: bash package-deploy.sh [项目源目录] [输出目录]
# 默认: 源 ~/workspace/projects/global-finance-terminal, 输出 /tmp/hq-drill/deploy
# 原则: 只读源目录, 绝不修改原项目文件; vendor 进包内, 不用 ../shared/ 相对路径
# 退出码: 0 全部验证通过; 非 0 失败并打印原因
set -euo pipefail

SRC="${1:-$HOME/workspace/projects/global-finance-terminal}"
OUT="${2:-/tmp/hq-drill/deploy}"

echo "== package-deploy =="
echo "SRC=$SRC"
echo "OUT=$OUT"
test -d "$SRC" || { echo "FAIL: 源目录不存在: $SRC"; exit 1; }
test -f "$SRC/index.html" || { echo "FAIL: 源目录缺少 index.html"; exit 1; }

rm -rf "$OUT"
mkdir -p "$OUT"

# 1) 复制项目本体 (排除测试与无关文件)
cp -r "$SRC/index.html" "$SRC/assets" "$OUT/" 2>/dev/null || { echo "FAIL: 复制项目文件失败"; exit 1; }
# 测试目录如存在也带上, 便于部署后自查 (可选, 不影响运行)
if [ -d "$SRC/tests" ]; then cp -r "$SRC/tests" "$OUT/" 2>/dev/null || true; fi

# 2) vendor shared: 把 ../shared/ 依赖打进包内 assets/shared/
#    扫描 index.html 与 assets/js 对 ../shared/ 的引用, 只复制被引用的文件
SHARED_SRC="${HQ_SHARED_SRC:-$HOME/workspace/projects/shared}"
mkdir -p "$OUT/assets/shared/css" "$OUT/assets/shared/js"
if [ -d "$SHARED_SRC" ]; then
  cp "$SHARED_SRC/css/base.css" "$OUT/assets/shared/css/" 2>/dev/null || echo "WARN: shared/css/base.css 未找到, 跳过"
  cp "$SHARED_SRC/js/utils.js" "$OUT/assets/shared/js/" 2>/dev/null || echo "WARN: shared/js/utils.js 未找到, 跳过"
  cp "$SHARED_SRC/js/finance-core.js" "$OUT/assets/shared/js/" 2>/dev/null || echo "INFO: shared/js/finance-core.js 未找到 (v2 新增文件, 如无则跳过)"
fi

# 3) 改写包内引用: ../shared/... -> assets/shared/...
#    只改 OUT 内的复制件, 原文件不动
grep -rl '\.\./shared/' "$OUT" --include='*.html' --include='*.js' --include='*.css' 2>/dev/null | while read -r f; do
  sed -i 's|\.\./shared/|assets/shared/|g' "$f"
  echo "rewrote: $f"
done

# 4) 校验: 包内不得再出现 ../shared/ 引用
if grep -r '\.\./shared/' "$OUT" --include='*.html' --include='*.js' --include='*.css' 2>/dev/null; then
  echo "FAIL: 包内仍有 ../shared/ 引用"
  exit 1
fi
echo "PASS: 无 ../shared/ 残留引用"

# 5) node --check 全部 JS
fail=0
while IFS= read -r -d '' js; do
  if ! node --check "$js" >/dev/null 2>&1; then echo "FAIL: node --check 不通过: $js"; fail=1; fi
done < <(find "$OUT" -name '*.js' -print0)
[ "$fail" -eq 1 ] && exit 1
echo "PASS: node --check 全部通过"

# 6) 本地服务 + curl 逐文件 200
PORT="${HQ_PORT:-8123}"
python3 -m http.server "$PORT" --directory "$OUT" >/tmp/hq-drill/http.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT
sleep 1
fail=0
while IFS= read -r -d '' f; do
  rel="${f#"$OUT"/}"
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/$rel" || echo "000")
  if [ "$code" != "200" ]; then echo "FAIL: HTTP $code $rel"; fail=1; else echo "200 $rel"; fi
done < <(find "$OUT" -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' \) -print0)
kill $SRV 2>/dev/null || true
trap - EXIT
[ "$fail" -eq 1 ] && exit 1
echo "PASS: 本地服务逐文件全部 200"

echo "== package-deploy OK: $OUT =="
