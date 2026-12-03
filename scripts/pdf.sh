#!/bin/bash
# pdf.sh — 一次导出两个 PDF：无出血（自己打印/校对）＋ 3mm 出血（送印厂）
#
# 用法：bash pdf.sh <html路径> [输出目录]
#   产物：<名称>_无出血.pdf、<名称>_出血3mm.pdf
#
# 说明：出血版不是另做一套版面——HTML 里所有内缩量都写成 calc(.. + var(--bleed))，
#       pdf.sh 只在临时副本里注入 `:root{--bleed:3mm}` 和 @page 尺寸即可。
set -e
CHROME="${CHROME_BIN:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
HTML="$1"
[ -z "$HTML" ] && { echo "用法: bash pdf.sh <html> [outdir]"; exit 2; }
DIR="${2:-$(dirname "$HTML")}"
BASE="$(basename "$HTML" .html)"
mkdir -p "$DIR"

echo "→ 无出血"
"$CHROME" --headless=new --no-sandbox --disable-setuid-sandbox --disable-gpu \
  --no-pdf-header-footer --virtual-time-budget=9000 \
  --print-to-pdf="$DIR/${BASE}_无出血.pdf" "file://$(cd "$(dirname "$HTML")" && pwd)/$(basename "$HTML")" 2>/dev/null

echo "→ 3mm 出血"
TMP="$(mktemp -d)/${BASE}_bleed.html"
python3 - "$HTML" "$TMP" <<'PY'
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
inject = '<style>@page{size:216mm 303mm;margin:0} :root{--bleed:3mm}</style>\n</head>'
s = s.replace('</head>', inject, 1)
open(dst, 'w', encoding='utf-8').write(s)
PY
# 出血副本要和 assets 同目录才能取到图
cp -R "$(dirname "$HTML")/assets" "$(dirname "$TMP")/" 2>/dev/null || true
"$CHROME" --headless=new --no-sandbox --disable-setuid-sandbox --disable-gpu \
  --no-pdf-header-footer --virtual-time-budget=9000 \
  --print-to-pdf="$DIR/${BASE}_出血3mm.pdf" "file://$TMP" 2>/dev/null

echo "→ 自检（页数 / 纸张尺寸 / 图片分辨率）"
python3 - "$DIR/${BASE}_无出血.pdf" "$DIR/${BASE}_出血3mm.pdf" <<'PY'
import re, sys
from collections import Counter
for f in sys.argv[1:]:
    d = open(f, 'rb').read()
    pages = d.count(b'/Type /Page') - d.count(b'/Type /Pages')
    box = sorted(set(re.findall(rb'/MediaBox\s*\[[^\]]*\]', d)))[:2]
    imgs = []
    for m in re.finditer(rb'/Subtype\s*/Image', d):
        seg = d[max(0, m.start() - 1400):m.start() + 400]
        w = re.findall(rb'/Width (\d+)', seg); h = re.findall(rb'/Height (\d+)', seg)
        if w and h: imgs.append((int(w[-1]), int(h[-1])))
    print(f"  {f.split('/')[-1]}: {len(d)//1024}KB  页数={pages}  {box}")
    for k, v in Counter(imgs).most_common():
        print(f"     image {k[0]}x{k[1]} ×{v}")
    bad = [k for k in imgs if k[0] < 1000 and k[0] > 400]
    if bad:
        print("     ⚠️ 出现约 595×842 的全页位图 = CSS 渐变被降采样成 72dpi，"
              "把渐变全部烘成 300dpi 底图再导！")
PY
