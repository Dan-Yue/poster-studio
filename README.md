# Poster Studio

把「文案 + 照片」变成**能直接送印**的 A4 海报：用 HTML + CSS 排版，再用 Chrome 导出矢量文字 PDF 与 300dpi 位图。

文字始终是文字，中文字形不会变形，改一个字只需三十秒。

想先看效果：跳到[示例成品](#示例成品)，那是一份真实付印的 A4 横版价目表。

---

## 为什么不用生图模型直接出图

| | 生图模型直出整页 | 本方案 |
| --- | --- | --- |
| 中文字形 | 容易缺笔、变形、造字 | 浏览器排版，字形正确 |
| 改一个字 | 整张重画，结果不可控 | 改一行 HTML，重导出即可 |
| 放大看 | 位图，边缘发虚 | PDF 内文字为矢量，可选中、可搜索 |
| 印厂要求 | 出血、CMYK、300dpi 都难满足 | 内置 3mm 出血与分辨率自检 |
| 二维码 | 无法生成，画出来也扫不动 | 脚本生成，并从成图逆解码验证 |

生图模型仍然有用：**只用来做底纹、氛围图**，不要用来画字。

---

## 交付物

一次完整产出六个文件加一份说明：

| 文件 | 用途 |
| --- | --- |
| `<名称>_印刷A4_出血3mm.pdf` | 给印厂（四边各 3mm 出血） |
| `<名称>_印刷A4.pdf` | 自己打印、屏幕校对（无出血） |
| `01_正面_300dpi.png`、`02_背面_300dpi.png` | 2480×3508 备用图 |
| `01_正面_微信转发.jpg`、`02_背面_微信转发.jpg` | 1500px，发微信 |
| `<名称>.html` | 母版源文件，后续改字改价 |
| `说明_先看这个.md` | 印刷参数、改动清单、合规自查、改字方法 |

---

## 示例成品

下面这份 A4 横版价目表（煦纾 · 项目价格表，31 个项目）是真实付印的成品，全程只用了本仓库的模板、脚本与流程：

[![煦纾 · 项目价格表 整页预览](examples/xushu-price-list/preview.jpg)](examples/xushu-price-list/README.md)

**300dpi 成图的 100% 裁切**（原图 3508 × 2480，不放大、不重采样）：

![字体与线条细节](examples/xushu-price-list/detail-type.jpg)

![会员条细节](examples/xushu-price-list/detail-footer.jpg)

标题是宋体大字，「PRICE LIST」是加宽字距的无衬线，金额用 Didot —— 三族字体全部矢量，PDF 里可选中、可搜索；那条 0.22 mm 的橄榄细线在 300dpi 下依然是干净的实线。

| 项目 | 这份成品的规格 |
| --- | --- |
| 成品尺寸 | A4 横版 297 × 210 mm，单面 |
| 出血版 | 303 × 216 mm，四边各 3 mm |
| 版式结构 | 双栏 · 四块分组 · 31 项 · 底部会员卡条 |
| 字体 | Songti SC / Hiragino Sans GB / Didot，全矢量 |
| 底纹处理 | 烘成 600 dpi JPEG 作 `background-image`，PDF 内无全页位图 |
| 自检结果 | 版面无溢出（`content-h` 794/794）、中文全角标点、无 emoji、出血四角无露白 |

母版与素材在 [`examples/xushu-price-list/`](examples/xushu-price-list/)：`price-list.html` 就是源文件，改一行字、重跑一次 `render.js` 即可出新图。为控制仓库体积，300dpi PNG 与出血 PDF 没有入库，按流程可随时重新导出。

---

## 安装

本仓库是一个技能（skill）目录，克隆到任意位置即可，不需要构建。

```bash
git clone <仓库地址> poster-studio
```

技能宿主（Agent Skills、DSH 等）通常约定一个技能目录，把本目录放入或软链过去即可，例如：

```bash
ln -s "$(pwd)/poster-studio" ~/.agents/skills/poster-studio   # 按你的宿主实际路径调整
```

首次使用需装三个小依赖（二维码生成与解码校验）：

```bash
cd poster-studio/scripts && npm install
```

---

## 使用

对助手说清楚三件事即可：成品形式、文案、照片位置。

> 做一张 A4 双面海报，文案在 文案.txt，照片在 照片/ 目录，要能直接送印。

助手会依次完成：读需求 → 选版面配方 → 排版 → 版面体检（溢出、对齐）→ 二维码从成图逆解码 → 合规词扫描 → 导出六件套与说明文档。

**交付前你只需要做两件事**：

1. 把占位二维码换成真实的（微信加好友码只能从手机端导出，助手无法代劳）；
2. 核对说明文档里的「文案改动清单」。

---

## 目录结构

```
poster-studio/
├── SKILL.md                       主流程，助手工作时读的就是它
├── README.md                      本文件
├── templates/
│   └── poster-double-sided.html   A4 双面骨架，改文案即可用
├── references/
│   ├── design-system.md           配色、字号、组件 CSS
│   ├── layout-recipes.md          三种版面配方与文案公式
│   ├── print-pitfalls.md          印刷排错手册
│   └── delivery-doc.md            交付说明模板
├── scripts/
│   ├── render.js                  多页高清导出 + 版面体检
│   ├── crop.js                    局部放大，验收圆角与细线
│   ├── qr.js                      生成二维码
│   ├── qrcheck.js                 从成图解回二维码，证明可扫
│   ├── pdf.sh                     一次出无出血与带出血两版 PDF
│   └── bake.html                  纸纹、暖光底图烘焙模板
├── examples/
│   └── xushu-price-list/          示例成品：A4 横版价目表（图 + 母版 HTML）
└── assets/                        纸纹、暖光底、占位二维码
```

模板中的照片位默认是 CSS 占位框，换成自己的图片后即可付印，替换方法写在 `templates/poster-double-sided.html` 顶部的注释里。

---

## 五条核心经验

1. **文字交给浏览器排版**，不要交给生图模型；
2. **背景渐变与纸纹必须先烘成 300dpi 图片**，否则 Chrome 导出 PDF 时会压成 72dpi 全页位图；
3. **emoji 一律换成 inline SVG 图标**，否则印刷会掉字或印成彩色方块；
4. **二维码必须从成图逆解码验证**后才能交付；
5. **一页只允许一个重色块**，金线只做线、不做面。

---

## 平台要求

- Node.js 18 及以上
- Google Chrome（脚本通过 CDP 调用，路径可用 `CHROME_BIN` 指定）
- 图片压缩在 macOS 用 `sips`，Linux / Windows 请改用 ImageMagick（详见 `SKILL.md` 的「平台前提」）
- 字体：macOS 用 `Songti SC` 与 `Hiragino Sans GB`；其他平台建议 `Source Han Serif SC` 与 `Source Han Sans SC`

---

## 许可

MIT，见 `LICENSE`。