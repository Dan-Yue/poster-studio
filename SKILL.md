---
name: poster-studio
description: 用 HTML+CSS 手排可印刷海报，并导出印刷级交付物（A4 单/双面、3mm 出血、300dpi PNG、矢量文字 PDF、二维码实测可扫）。Use when 用户要做海报、传单、价目卡、门店展示图、朋友圈图，给了文案和照片，且希望"印出来能用"，或抱怨"生图模型把中文字画歪了"。
---

# Poster Studio — 中文海报流水线

**一句话**：不用生图模型画字，用 HTML/CSS 排版 → Chrome 导出矢量 PDF + 300dpi PNG → 交印厂。
文字永远是文字，改一行字 30 秒，永远不会出现"诡异字形"。

---

## 交付物定义（缺一项都不算完成）

| 文件 | 用途 |
| --- | --- |
| `<名称>_印刷A4_出血3mm.pdf` | ✅ 给印厂（A4 + 四边 3mm 出血，双面 2 页） |
| `<名称>_印刷A4.pdf` | 自己打印 / 屏幕校对（无出血） |
| `01_正面_300dpi.png` `02_背面_300dpi.png` | 2480×3508 备用图 |
| `01_正面_微信转发.jpg` `02_背面_微信转发.jpg` | 1500px 发微信 |
| `<名称>.html` | 母版源文件（后续改字改价） |
| `assets/` | 照片、底纹、二维码 |
| `说明_先看这个.md` | 印刷参数、改动清单、合规自查、改字方法 |

---

## 0. 开工前先确认 4 件事（别急着写代码）

1. **尺寸/形式**：A4 竖版？单面还是双面？（默认：A4 竖版双面）
2. **出血**：印厂要 3mm 就看 `scripts/pdf.sh` 一键出两版，不用问
3. **二维码**：谁的真码？⚠️ **微信加好友码只能从用户手机导出，你生成不了** → 先用占位码，交付说明里红字标出
4. **照片**：几张、是否必须全用、有没有不能露的细节（人脸/价目表/门牌）

用户没说的，按默认走，最后在说明文档里逐条写"我替你定了什么"。

### 平台前提

本流程按 macOS 写成，脚本本身是 Node + Chrome，跨平台可用，但有几处需要替换：

| 用途 | macOS | Linux / Windows |
| --- | --- | --- |
| 压缩图片 | `sips -Z 1400 -s format jpeg ...` | ImageMagick：`magick 原图.jpg -resize 1400x1400\> -quality 92 out.jpg` |
| 中文字体 | `Songti SC` / `Hiragino Sans GB` | `Source Han Serif SC` / `Source Han Sans SC`（或思源黑体、Noto Serif CJK） |
| Chrome 路径 | `/Applications/Google Chrome.app/...` | 设环境变量 `CHROME_BIN` 指向可执行文件 |

Windows 上 `pdf.sh` 需要 Git Bash 或 WSL；若不可用，直接用 `render.js` 出 PNG，再交给印厂或自行转 PDF。

---

## 1. 建工作目录

```bash
SKILL=~/.agents/skills/poster-studio   # 技能安装目录；本地开发时指向仓库根即可
D=~/Desktop/海报_<项目名>; mkdir -p "$D/assets"

cp "$SKILL"/assets/paper-front.jpg "$SKILL"/assets/paper-back.jpg "$D/assets/"
cp "$SKILL"/assets/qr-placeholder.png "$D/assets/"
cp "$SKILL"/templates/poster-double-sided.html "$D/poster.html"

cd "$SKILL"/scripts && npm i --silent          # 首次：qrcode / jsqr / pngjs
```

---

## 2. 处理素材（顺序别乱）

```bash
# 照片压到 1400px 长边（84mm 宽印 300dpi 只需 ~1000px，1400 留余量；源图直接塞会让 PDF 爆到几十 MB）
sips -Z 1400 -s format jpeg -s formatOptions 92 原图.jpg --out "$D/assets/photo1.jpg"

# 二维码（29 模块、纠错 M、1400px）
node "$SKILL"/scripts/qr.js "扫码预约 000 0000 0000" "$D/assets/qr-wechat"
```

**客户给了微信名片截图**：不能整张上图（有头像/昵称/地区）。裁成纯码的步骤见
`references/print-pitfalls.md` §6.1；裁完必须用 `scripts/qrcheck.js` 验一遍
（它用 Chrome 原生 BarcodeDetector，jsQR 解不出带微信 LOGO 的码）。

要自定义纸纹/暖光：改 `scripts/bake.html`（注释写了每个光斑的作用）→ 用 render.js 导一张 300dpi 图 → `sips -s format jpeg -s formatOptions 97` 转成 `assets/paper-back.jpg`。

---

## 3. 排版

**先抄，再改**，不要从零想版式：

- 抄 `references/design-system.md` 的配色/字号/组件 CSS（这套"米白 + 香槟金 + 宋体大字 + 细线框 + 朱红印章"已实际付印验证，稳）
- 选 `references/layout-recipes.md` 里的配方：
  - **双面套餐单**（正面卖点 + 背面信任：品牌小叙 + 实景四宫格 + 预约须知）
  - **单页实景/环境展示**（大字标题 + 2×2 圆角照片）
  - **价格主视觉**（超大数字 + 竖排标签）

**三条硬规则（违反任意一条，印刷必翻车）**：

1. 尺寸一律用 `mm`；页面 `width:210mm;height:297mm`；所有内缩写成 `calc(9mm + var(--bleed))`（出血靠这个变量切换）
2. **背景渐变/纸纹必须烘成 300dpi 图片**，页面里只留纯色、文字、细线（原因见 `references/print-pitfalls.md` 第 2 条）
3. **emoji 全部换成 inline SVG 图标**（🎁📞📍 印刷会掉字或印成彩色方块）

---

## 4. 渲染 + 版面体检

```bash
node "$SKILL"/scripts/render.js poster.html . 1.9     # 182dpi 预览 + 体检
```

读两件事：

- `content-h A/B`：**A>B 就是溢出**，必须压（优先调照片高度 → 条目间距 → 字号，别动页边距）
- 各区块的 `y / bottom`：上下边距是否对称、区块间距是否均匀（差 2mm 以上就要调）

改完再跑 `3.125` 出 300dpi 成图。

---

## 5. 视觉迭代（至少 2 轮，别一次交付）

1. `read_image` 看整页 → 记下 3~4 处别扭
2. `node "$SKILL"/scripts/crop.js poster.html crop.png 0 <x> <y> <w> <h> 6` 放大 4~8 倍看细节
3. **必须逐个检查**：圆角是否同心、0.28mm 金线是否均匀、角标/印章位置、中文标点间距、中英文之间是否留空、照片裁切有没有切到人脸/招牌
4. 每轮只改 1~2 个变量，改完重渲染对比 —— 一次改十处，改坏了找不出是谁

---

## 6. 导出

```bash
bash "$SKILL"/scripts/pdf.sh poster.html
```

它会：出无出血 PDF + 出血 PDF（注入 `--bleed:3mm`）+ 自检页数/纸张/图片分辨率。
**自检里出现 595×842 的全页位图 = 有 CSS 渐变没烘掉，回去改，别交付。**

---

## 7. 终检清单（逐条打勾再回复用户）

- [ ] `content-h` 无溢出
- [ ] PDF：A4 = 595×842pt；出血 = 612×859pt；页数对
- [ ] PDF 图片：照片 ≥1400、底纹 2480、没有 595×842
- [ ] 二维码从**成图**里解码成功：`node scripts/qrcheck.js 01_正面_300dpi.png x0 y0 x1 y1`
- [ ] 合规词扫描（见下）
- [ ] emoji 已清零
- [ ] 占位二维码已在交付说明里红字标出

**中文健康/美容类合规扫描**（有就换词）：
`疏通 · 祛寒 · 祛湿 · 治疗 · 疗效 · 根治 · 康复 · 包治 · 无副作用 · 最好 · 第一 · 国家级`
换成 `舒缓 · 放松 · 拉伸 · 推揉 · 养生保健`，并保留一句 `所有项目均为养生保健舒缓，不属于医疗调理`。

---

## 8. 交付

照 `references/delivery-doc.md` 写 `说明_先看这个.md`：文件清单表 → 印前必做（二维码）→ 印刷参数 → 文案改动清单 → 合规自查 → 改字方法 → 设计说明。
**用户不需要看过程，只需要知道"这文件给谁、哪里要换、我怎么改"。**

---

## 十个坑（动手前先读）

1. **Chrome 必须加 `--no-sandbox`**：在受限/沙箱环境里不加，target 直接 `sandbox initialization failed` 崩溃，你会以为是网络或 CDP 的问题（症状：连接上了但 Page.enable 没响应、进程 exit 0 无输出）。
2. **`--print-to-pdf` 会把 CSS 渐变/遮罩压成 72dpi 全页位图**（595×842）。修法：所有渐变、纸纹、光晕先烘成 300dpi JPEG 当 `background-image`，页面里只留纯色和矢量线条。
3. `mask-image`、`filter: blur()`、`mix-blend-mode` 同样触发降采样 —— 只在"烘焙阶段"用，成品页面里不要用。
4. **macOS 上没有 PingFang 字体文件**（`/System/Library/Fonts` 里找不到），中文用 `Songti SC`（宋体，标题最有印刷感）＋ `Hiragino Sans GB`（说明字），数字用 `Didot`／`Georgia`。
5. 页脚贴底用 `margin-top:auto`；内容一多就会顶出页面，`content-h` 会立刻告警——这是好事，别改成固定定位把溢出藏起来。
6. 排完必须肉眼过一遍：中文标点前后不要多余空格，英文/数字与汉字之间要留 1/4 空（写成 `面部小 V 体验`、`000 0000 0000`）。
7. 二维码内容别塞长 URL；印出来模块小于 0.5mm 就扫不动（25mm 框放 29 模块 ≈ 0.63mm，安全）。
8. 双面印刷要提醒印厂**正反套准**，两页画框对称，套偏 2mm 就看得出来。
9. **永远不要把"生图模型直出的整张图"当最终稿**：中文字形会变形、无法改字、放大就糊。生图模型只用来做底纹/氛围素材。
10. **验证二维码别只用 jsQR**：微信个人码中央带 LOGO，jsQR 一律解不出，会让你误以为码坏了；
    用 `scripts/qrcheck.js`（走 Chrome BarcodeDetector），解出 `https://u.wechat.com/…` 才算通过。

---

## 目录说明

```
poster-studio/
├── SKILL.md                        ← 你现在读的（主流程）
├── README.md                       ← 面向使用者的项目说明
├── LICENSE                         ← MIT
├── templates/poster-double-sided.html  ← A4 双面骨架，改文案即可用
├── references/
│   ├── design-system.md            ← 配色/字号/组件 CSS（直接抄）
│   ├── layout-recipes.md           ← 三种版面配方 + 文案公式
│   ├── print-pitfalls.md           ← 印刷排错手册（含烘焙步骤）
│   └── delivery-doc.md             ← 交付说明模板
├── scripts/
│   ├── render.js                   ← 多页高分辨率导出 + 版面体检
│   ├── crop.js                     ← 局部放大 QA
│   ├── qr.js                       ← 生成二维码
│   ├── qrcheck.js                  ← 从成图解码验证
│   ├── pdf.sh                      ← 一次出「无出血 + 3mm 出血」两个 PDF + 自检
│   ├── bake.html                   ← 底纹/暖光烘焙模板
│   └── package.json                ← qrcode / jsqr / pngjs
├── examples/
│   └── xushu-price-list/           ← 真实付印成品：A4 横版价目表（图 + 母版 HTML，可对照抄）
└── assets/                         ← 纸纹、暖光底、占位二维码（照片位由模板占位框代替）
```