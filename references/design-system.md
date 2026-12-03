# 设计系统（直接抄进 `<style>`）

一套"米白 + 香槟金 + 宋体大字 + 细线框 + 朱红印章"的低饱和东方疗愈风。
适合：养生/按摩/美容/茶室/医美（合规前提下）/手作/独立店。

## 1. 设计令牌

```css
:root{
  --paper:   #F8F5EF;   /* 米白纸底 */
  --ink:     #24211D;   /* 墨（标题/正文） */
  --ink-2:   #5E564D;   /* 次级文字 */
  --ink-3:   #8B8279;   /* 注释/图注 */
  --gold:    #B4996A;   /* 香槟金：线框、编号 */
  --gold-d:  #8C7342;   /* 深金：小字标签 */
  --gold-l:  #DCCBA8;   /* 浅金：深底上的文字 */
  --red:     #96382F;   /* 印泥红：角标、印章（低饱和，不要正红） */
  --bleed:   0mm;       /* 出血：印刷版由 pdf.sh 注入 3mm */

  --serif: "Songti SC","Songti TC","STSong","Source Han Serif SC","Noto Serif SC",serif;
  --sans:  "Hiragino Sans GB","PingFang SC","Heiti SC","Microsoft YaHei",sans-serif;
  --num:   "Didot","Baskerville","Georgia","Times New Roman",serif;
}
```

> macOS 上**没有 PingFang 字体文件**，`Hiragino Sans GB`（冬青黑体）是可靠的替代。
> 数字想要高级感用 `Didot`（高价感衬线数字），要稳一点用 `Georgia`。

## 2. 字号刻度（A4 竖版 210×297mm，单位 mm）

| 用途 | 字号 | 字体 | 字距 |
| --- | --- | --- | --- |
| 主标题（品牌名） | 30–34 | serif 700 | `.10em` |
| 一级标题（一句话） | 9–12.4 | serif 700 | `.08–.13em` |
| 副标/口号 | 5–5.4 | serif 400 | `.30–.34em` |
| 价格数字 | 24–27 | num | `-.005em` |
| 小项标题 | 4.8–4.9 | serif 700 | `.10em` |
| 正文/描述 | 3.2–3.7 | sans 400 | `.02–.06em` |
| 图注/脚注 | 2.3–2.6 | sans | `.16–.22em` |
| 英文小标（全大写） | 2.4–2.5 | num | `.40–.42em` |

经验：**字距比字号更决定"高级感"**。中文标题字距 `.08–.14em`，拉丁全大写 `.4em` 起步。
小字（<3mm）不要小于 2.3mm，印出来会糊成一团。

## 3. 版面骨架（每页必须有）

```css
.frame{ position:absolute; inset:calc(9mm + var(--bleed));
        border:.32mm solid rgba(180,153,106,.62); }
.frame::after{ content:""; position:absolute; inset:1.5mm;
        border:.14mm solid rgba(180,153,106,.38); }

/* 四角十字，印刷装帧感（不占版面） */
.ticks span{ position:absolute; font-family:var(--num); font-size:4mm;
             color:rgba(180,153,106,.72); }
.t1{left:5.2mm;top:4.9mm} .t2{right:5.2mm;top:4.9mm}
.t3{left:5.2mm;bottom:4.3mm} .t4{right:5.2mm;bottom:4.3mm}

.content{ position:absolute; inset:var(--bleed); padding:14mm 17mm 15mm;
          display:flex; flex-direction:column; }   /* 页脚用 margin-top:auto 贴底 */
```

**边距常识**：A4 用 14~17mm 边距；画框内缩 9mm；内容与画框留 5mm 呼吸。
上下边距要对称（差 2mm 以上肉眼可辨）。

## 4. 常用组件

### 4.1 金色细框卡片（三项/步骤列表）

```css
.item{ position:relative; display:flex; align-items:center; gap:4.6mm;
       padding:4mm 4.6mm; border:.28mm solid rgba(180,153,106,.66);
       background:rgba(253,251,245,.6); }
.item::after{ content:""; position:absolute; inset:1.1mm;       /* 内圈细线 */
       border:.1mm solid rgba(180,153,106,.26); }
.idx{ width:10mm; text-align:center; font-family:var(--serif); font-size:9.4mm;
      color:var(--gold); border-right:.12mm solid rgba(180,153,106,.42); }
```

### 4.2 照片卡（圆角 + 卡纸边 + 金线，三层同心）

```css
.shot{ position:relative; padding:2mm;                             /* 卡纸边 */
       border:.28mm solid rgba(180,153,106,.72);
       border-radius:7.6mm; background:rgba(255,253,248,.5); }
.shot::after{ content:""; position:absolute; inset:1mm;
       border-radius:6.8mm; border:.1mm solid rgba(180,153,106,.26); }
.shot img{ display:block; width:100%; height:43mm;
       object-fit:cover; border-radius:5.7mm; }                    /* 裁切圆角 */
```

**三层圆角必须同心**：外框 ≈ 内线 + 0.8mm，内线 ≈ 照片 + 1.1mm。乱配会看出"不圆"。
"大圆角"经验值：圆角 ≈ 卡片短边的 12%~18%（43mm 高用 7.6mm，85mm 高用 10mm）。

照片取景用 `object-position` 单独调：
`换图/想露天花板 → style="object-position:50% 30%"`；露地面 → `50% 70%`。

### 4.3 价格块（比价签更贵气）

```css
.amount{ display:flex; align-items:baseline; gap:.7mm; }
.only  { font-family:var(--serif); font-size:4.4mm; color:var(--ink-2); }
.num   { font-family:var(--num);  font-size:24mm; line-height:1; }
.yuan  { font-family:var(--serif); font-size:5.2mm; color:var(--ink-2); }
.pill  { width:10.5mm; height:24mm; border:.3mm solid var(--gold);
         display:flex; align-items:center; justify-content:center; }
.pill span{ writing-mode:vertical-rl; text-orientation:upright;
         font-family:var(--serif); font-size:5.2mm; letter-spacing:.34em; }
```

价格块上下各一条 `.rule`（0.14mm 金线）包住，比加边框高级。

### 4.4 深色承诺条（全页唯一重色，视觉锚点）

```css
.promise{ background:var(--ink); color:#F6EFE0; padding:4.4mm 8mm;
          display:flex; align-items:center; justify-content:center; gap:5mm; }
.promise::before{ content:""; position:absolute; inset:1.2mm;
          border:.1mm solid rgba(214,196,158,.4); }
.promise .body{ font-family:var(--serif); color:var(--gold-l); letter-spacing:.14em; }
```

一页只允许一个重色块，用于"承诺/底线/价格"，多了就是噪音。

### 4.5 朱红印章

```css
.seal{ width:15mm; height:15mm; border:.5mm solid rgba(150,56,47,.85);
       display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr;
       place-items:center; color:rgba(150,56,47,.92);
       font-family:var(--serif); font-weight:700; font-size:5.6mm; }
/* 三字印：弹(左上) 指(右上) 间(左下)，右下留白 —— 传统三字印的排法 */
```

### 4.6 红色垂挂角标

```css
.tag{ position:absolute; top:calc(9mm + var(--bleed)); right:calc(9mm + var(--bleed));
      width:12mm; height:48mm; background:var(--red); color:#FBF6EC;
      clip-path:polygon(0 0,100% 0,100% calc(100% - 2.6mm),50% 100%,0 calc(100% - 2.6mm)); }
.tag-in{ writing-mode:vertical-rl; text-orientation:upright;
      font-family:var(--serif); font-weight:700; font-size:5.3mm; letter-spacing:.26em; }
```

⚠️ 竖排里**不要**再塞第二行小字（flex 会把小字挤到左侧栏外），要加就在下面放一颗 1.1mm 旋转 45° 的浅金菱形。

## 5. 装饰语法（少即是多）

- 细分隔线 + 45° 小菱形：`<i class="hair"></i><i class="dia"></i>` —— 比 emoji 和图标高级得多
- 竖排竖线收尾：一根 0.16mm 金线（20~52mm）＋ 末端空心菱形，做版面"书脊"
- 瞳孔式光晕：整页背景中央一团极淡暖光（烘进底图，别用 CSS）

## 6. 配色纪律

1. 全页只允许 **1 个重色块** + **1 个红色点**（角标或印章，二选一或都很小）
2. 金色只用于**线**和**小字**，不要大面积填金（印刷会脏）
3. 正文颜色别用纯黑 `#000`，用 `#24211D`，印刷更柔和
4. 底色不要纯白 `#FFF`，用 `#F8F5EF`，留出"纸感"