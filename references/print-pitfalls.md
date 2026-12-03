# 印刷排错手册（踩过的坑 + 修法）

按"症状 → 原因 → 修法"排。遇到问题先来这里对号，别重新摸索。

---

## 1. Chrome 起不来 / 连上了却没反应

**症状**
- `Chrome CDP 未就绪`
- 或：连上 WS、`Target.createTarget` 成功，但 `Page.enable` 一直不返回，node 进程 `exit 0` **且无任何输出**
- Chrome stderr 里出现：`sandbox initialization failed: Operation not permitted` / `GPU process isn't usable. Goodbye.`

**原因**：受限环境（沙箱、CI、Codex/DSH 之类的执行沙箱）禁止 Chrome 自己再套一层 sandbox，渲染进程直接崩。

**修法**：所有 headless 调用都带上

```bash
--no-sandbox --disable-setuid-sandbox --disable-gpu --hide-scrollbars
```

`scripts/render.js`、`scripts/crop.js` 已经内置。

> 判断技巧：`console.log` 在脚本第一行能打出来、后面全静默 = WebSocket 被关（target 崩了），不是脚本 bug。

---

## 2. ⚠️ 最大的坑：PDF 里出现 595×842 的全页位图

**症状**：PDF 体积不大但打开后发现整页发糊；用脚本数一下：

```
/Subtype /Image  →  595x842  ×22   ← 灾难
```

595×842pt 就是 A4 在 **72dpi** 下的像素数 —— Chrome 把某些图层**整页降采样**成 72dpi 位图了。

**原因**：Chrome 的 print-to-pdf 后端遇到以下任意一项，就会把该图层光栅化（而不是画矢量）：

- `background: radial-gradient(...)` / `linear-gradient(...)`（尤其是多层叠加）
- `-webkit-mask-image` / `mask-image`
- `filter: blur()` / `mix-blend-mode`
- 透明叠加 + `overflow:hidden` 的合成层
- 大面积的 `box-shadow`

**修法（唯一解）：把背景"烘"成 300dpi 图片，页面里只留纯色**

1. 写一个 `bake.html`（见 `scripts/bake.html`），里面只有背景层（纸色渐变、纸纹、暖光斑、颗粒），尺寸仍是 `210mm×297mm`；
2. `node scripts/render.js bake.html . 3.125` → 得到 2480×3508 的 `b1.png`；
3. 转成高质量 JPEG：`sips -s format jpeg -s formatOptions 97 b1.png --out assets/paper-back.jpg`（约 0.7MB，比 7.7MB 的 PNG 好塞）；
4. 成品页里：

```css
.paper-bg{ position:absolute; inset:0; background:#F8F5EF url("assets/paper-back.jpg") center/100% 100% no-repeat; }
```

5. **其它所有渐变一律改纯色**：卡片底 `rgba(253,251,245,.6)`、竖线 `rgba(180,153,106,.45)`、光晕交给底图。

**验收标准**：PDF 里只剩你主动放进去的位图（照片 1400px、底纹 2480px、二维码 1400px），没有 595×842。

```python
# 一条命令自检（任何 PDF 都能用）
python3 - <<'PY'
import re
from collections import Counter
d=open('out.pdf','rb').read()
found=[]
for m in re.finditer(rb'/Subtype\s*/Image', d):
    seg=d[max(0,m.start()-1400):m.start()+400]
    w=re.findall(rb'/Width (\d+)',seg); h=re.findall(rb'/Height (\d+)',seg)
    if w and h: found.append((int(w[-1]),int(h[-1])))
for k,v in Counter(found).most_common(): print(k,v)
PY
```

---

## 3. 3mm 出血怎么做（不要另做一套版面）

页面尺寸和内缩量全部用变量：

```css
:root{ --bleed:0mm; }
.page{ width:calc(210mm + var(--bleed)*2); height:calc(297mm + var(--bleed)*2); }
.frame{ inset:calc(9mm + var(--bleed)); }
.content{ inset:var(--bleed); }
.tag{ top:calc(9mm + var(--bleed)); right:calc(9mm + var(--bleed)); }
.paper-bg{ inset:0; }        /* 底图要铺满出血区，别加 var */
```

出血版 = 在原 HTML 里注入一行：

```html
<style>@page{size:216mm 303mm;margin:0} :root{--bleed:3mm}</style>
```

`scripts/pdf.sh` 自动完成。校验：出血版 `/MediaBox [0 0 612 858.96]`（=216×303mm）。

---

## 4. 内容溢出 / 版面挤

**症状**：`content-h 1132/1123`（A>B），页脚被切掉。

**修法顺序**（从影响最小的开始改）：

1. 照片高度 `-2mm`（每行省 2mm，双行省 4mm）
2. 区块间距 `margin-top` 各减 0.5~1mm
3. 卡片 `padding` 减 0.3~0.5mm
4. 正文行高 `1.7 → 1.55`
5. 标题 `line-height 1.5 → 1.4`
6. 删一条装饰线/一句可删文案

**不要**用 `overflow:hidden` 或固定定位把溢出藏起来 —— 那是把废品交给用户。
**不要**先动页边距（17mm 是这套版式的呼吸，动了就闷）。

页脚贴底用 `.foot{ margin-top:auto }`：内容少时它自动贴底，内容多时它先被顶出页面，问题立刻暴露。

---

## 5. 字体

| 需求 | 用 | 备注 |
| --- | --- | --- |
| 中文标题/正文 | `Songti SC` | macOS 自带宋体，最有印刷感 |
| 中文说明/无衬线 | `Hiragino Sans GB` | **PingFang 在 `/System/Library/Fonts` 里没有字体文件**，别指望 |
| 数字/拉丁 | `Didot` / `Georgia` / `Baskerville` | Didot 最"贵" |
| 备选 | `Songti TC` `STSong` `Noto Serif SC` | 换机器兜底 |

- 排版前务必 `await document.fonts.ready` 再截图，否则可能截到回退字体（`scripts/render.js` 已处理）。
- PDF 会**嵌入字体子集**，换机器不影响印厂；但用户的机器若没有同款字体，重新用 Chrome 打印时会掉字形 —— 所以交付说明里要写一句。

---

## 6. 二维码

| 事项 | 做法 |
| --- | --- |
| 生成 | `node scripts/qr.js "<内容>" assets/qr-wechat`（纠错 M、margin 2、1400px） |
| 尺寸 | 成品不小于 **20×20mm**；25mm 框放 29 模块 ≈ 0.63mm/模块，安全 |
| 内容 | 越短越好：电话、短句。别塞长 URL 带参数 |
| 颜色 | 深色用 `#231f1c` 而非纯黑；反白（深底白码）要谨慎，很多扫码器不认 |
| 验证 | **必须从成图逆解码**：`node scripts/qrcheck.js 01_正面_300dpi.png x0 y0 x1 y1` |
| 占位码 | 微信加好友码**只能用户自己导出**，先用占位码并在说明里红字标出 |

定位二维码像素坐标：`render.js` 的体检数据给的是 mm；300dpi 换算 `px = mm × 11.811`。
（84mm×25mm 的框 → x≈225, y≈2995 … 给裁切区域留 20px 余量，别切掉白边。）

### 6.1 微信/支付宝名片图 → 纯码（客户常直接甩一张名片截图）

名片截图里有头像、昵称、地区、底部提示字，**不能整张放上海报**（难看，还把个人信息印在传单上）。
裁成纯码，四步：

1. **找边界**：用 pngjs 扫下半部分近黑像素的 bbox（排除头像和文字），得到码的 `x0,y0,size`；
2. **量模块**：沿贯穿某个定位图形的水平线量 run，`找长度≈3 倍最小 run 的那段 ÷ 3 = 模块 px`
   （标准是 1:1:3:1:1）；`模块数 = size / 模块px`，微信个人码通常是 **37×37**；
3. **裁切**：按 bbox 裁，四周各补 **1.5 个模块**的白边（静区），输出 PNG；
4. **验证**：见 6.2。

实测数据（一张 880×1375 的名片截图）：码 666×666px、模块 18px、37 模块 →
裁成 720×720 放进 20.9mm 的图框后：模块 **0.52mm**（>0.4 安全线）、静区 ≈5 模块，
从 300dpi 成图逆解码通过。

### 6.2 ⚠️ jsQR 解不出带 LOGO 的微信码 —— 这不是码坏了

微信个人码中间有微信 LOGO，`jsqr`（纯 JS）基本一律 FAIL。
**验证这类码必须用 Chrome 原生 `BarcodeDetector`**（macOS 走 Vision，识别率极高）：

```js
const det = new BarcodeDetector({ formats: ['qr_code'] });
const hits = await det.detect(canvasOrImage);   // → [{ rawValue: 'https://u.wechat.com/...' }]
```

`scripts/qrcheck.js` 已实现：优先 BarcodeDetector（整图或指定像素区域都行），jsQR 只作兜底。
headless 下记得带 `--no-sandbox --allow-file-access-from-files`，否则 canvas 取不到 file:// 的图。

> 判据：解出来是 `https://u.wechat.com/xxxx` 这类短链 = 真·加好友码；
> 如果解出的是自己写的占位文字，说明还没换码。

---

## 7. 照片

```bash
sips -Z 1400 -s format jpeg -s formatOptions 92 原图.jpg --out assets/photo1.jpg
```

- 84mm 宽的格子，300dpi 只需 ~1000px，用 1400 留余量；**原图直接进 HTML 会让 PDF 涨到几十 MB**
- 用 `object-fit:cover` 铺满，用 `object-position` 单独调取景
- 竖图塞进横格会裁掉两端 —— 要么换格子比例，要么找横向构图
- 圆角裁切时**三层半径必须同心**（见 design-system 4.2）
- 别给照片加 `filter`（会触发 72dpi 光栅化，见第 2 条）

---

## 8. 视觉自检（放大看什么）

| 部位 | 看什么 | 常见毛病 |
| --- | --- | --- |
| 圆角 | 三层是否同心、有没有"方肩" | 半径不匹配、只给 img 加了圆角 |
| 金线 | 0.28-0.32mm 是否均匀 | 用 px 写的会随缩放变粗 |
| 竖排文字 | 字序、字距、有没有被 flex 挤到隔壁栏 | `display:flex` + `writing-mode` 混用 |
| 小字 | <2.3mm 已不可读 | 图注、免责声明最容易踩 |
| 中英混排 | 英文/数字两侧留 1/4 空 | `面部小V体验` → `面部小 V 体验` |
| 标点 | 中文逗号句号不要出现在行首 | 窄容器里断行导致 |
| 边距 | 上下是否对称、画框到内容 5mm | 视觉上"顶天立地" |

放大命令：`node scripts/crop.js poster.html crop.png 0 16 84 46 40 6`

---

## 9. 交印厂前的三句话

1. "A4 双面，出血 3mm，正反套准。"（双面必须说套准）
2. "文字矢量的，照片 445dpi，底纹 300dpi，RGB 直接转 CMYK。"
3. "建议 200-250g 米白触感纸，别用光面铜版纸。"

---

## 10. 烘焙底纹模板怎么用

`scripts/bake.html` 里已经放好：纸色渐变、纸纹图、暖光斑、颗粒。
- 想换背景色：改 `.page{background}` 和 `.paper-bg::before` 里的 `linear-gradient`
- 想要"店内暖光"：把 `assets/bg-light.jpg` 当 `.bg` 图（虚化 26-30px）再叠暖光斑
- 光斑位置按版面调：光要落在**标题/照片区**，别落在页脚
- 烘完记得 `sips` 转 JPEG，并把成品页里的渐变全删掉

**顺序**：先定版面 → 再按版面位置烘光 → 最后替换背景图（反过来会来回改）。