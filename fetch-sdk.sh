#!/usr/bin/env bash
# 下载元宝 QIMEI SDK（公开 CDN 资源，不纳入版本控制）
set -euo pipefail

BASE="https://static.yuanbao.tencent.com/modern/_next/static/chunks"
FILE="yb_v2_vendor_qimei.3c5464cd8e69a5f9.js"
DEST="js/${FILE}"

mkdir -p js

if [ -f "$DEST" ]; then
  echo "已存在: $DEST"
  exit 0
fi

echo "下载 ${FILE} ..."
curl -fsSL --retry 3 -m 60 "${BASE}/${FILE}" -o "$DEST"

SIZE=$(wc -c < "$DEST")
if [ "$SIZE" -lt 100000 ]; then
  echo "下载异常，大小仅 ${SIZE} 字节" >&2
  rm -f "$DEST"
  exit 1
fi

echo "完成: $DEST (${SIZE} 字节)"
