#!/usr/bin/env node
/**
 * render.js — 用 Chrome CDP 把 HTML 逐页导出为高分辨率 PNG，并打印版面体检数据
 *
 * 用法：
 *   node render.js <40x.html> <输出目录> [缩放倍数]
 *
 * 缩放倍数：3.125 = 300dpi（A4 → 2480×3508）；1.9 ≈ 182dpi（快速预览）；6 = 局部超清
 * 输出：<输出目录>/<section 的 id>.png（所以每个 .page 一定要有 id="p1"/"p2"…）
 *
 * 体检数据：每个顶层子元素的 y/高度/底边（mm）+ 内容是否溢出（scrollHeight vs clientHeight）
 *   → 溢出一行 "content-h A/B"，A>B 就是溢出，必须改版面。
 *
 * 依赖：本机 Google Chrome；沙箱/受限环境下必须带 --no-sandbox，否则 target 直接崩。
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const HTML = process.argv[2];
const OUT = process.argv[3] || '.';
const SCALE = parseFloat(process.argv[4] || '3.125');
if (!HTML) { console.error('用法: node render.js <html> <outdir> [scale]'); process.exit(2); }

const URL_ = 'file://' + encodeURI(path.resolve(HTML));
const PORT = 9300 + Math.floor(Math.random() * 500);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'poster-chrome-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--hide-scrollbars',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--no-sandbox',              // ← 关键：不加会被 macOS 沙箱挡住，target 崩溃
    '--disable-setuid-sandbox',
    '--allow-file-access-from-files',
    '--force-color-profile=srgb',
    '--window-size=1600,3000',
    'about:blank',
  ], { stdio: 'ignore' });

  // 等 CDP 端口就绪
  let version;
  for (let i = 0; i < 200; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; }
    catch { await sleep(150); }
  }
  if (!version) throw new Error(`Chrome CDP 未就绪（${CHROME} 是否存在？端口 ${PORT} 是否被占？）`);

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let seq = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  const { targetId } = await send('Target.createTarget', { url: URL_ });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);

  for (let i = 0; i < 200; i++) {
    const r = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }, sessionId);
    if (r.result.value === 'complete') break;
    await sleep(100);
  }
  // 等字体真正加载完（宋体/自定义字体没加载就直接截图会掉字形）
  await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(()=>1)', awaitPromise: true, returnByValue: true }, sessionId);
  await sleep(600);

  const pages = JSON.parse((await send('Runtime.evaluate', {
    expression: `JSON.stringify([...document.querySelectorAll('.page')].map(el => {
      const r = el.getBoundingClientRect();
      return { id: el.id || 'page', x: r.x + window.scrollX, y: r.y + window.scrollY, w: r.width, h: r.height };
    }))`, returnByValue: true,
  }, sessionId)).result.value);

  console.log(`页面数 ${pages.length}：` + pages.map((p) => p.id).join(', '));

  for (const p of pages) {
    const shot = await send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true, fromSurface: true,
      clip: { x: p.x, y: p.y, width: p.w, height: p.h, scale: SCALE },
    }, sessionId);
    const file = path.join(OUT, `${p.id}.png`);
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    console.log(`写出 ${file}  ${(fs.statSync(file).size / 1048576).toFixed(2)}MB`);
  }

  // —— 版面体检 ——
  const diag = (await send('Runtime.evaluate', {
    expression: `(() => {
      const k = 3.7795275591, out = [];
      document.querySelectorAll('.page').forEach((page, i) => {
        out.push('--- page' + (i + 1) + ' (' + (page.id || '') + ')');
        const pr = page.getBoundingClientRect();
        page.querySelectorAll('.content > *').forEach((el) => {
          const r = el.getBoundingClientRect();
          const mm = (v) => (v / k).toFixed(1);
          out.push('  ' + (el.className || el.tagName) + '  y=' + mm(r.top - pr.top) +
                   '  h=' + mm(r.height) + '  bottom=' + mm(r.bottom - pr.top));
        });
      });
      const d = document.querySelector('.content');
      out.push('content-h ' + d.scrollHeight + '/' + d.clientHeight +
               (d.scrollHeight > d.clientHeight ? '  ← 溢出，必须压缩版面' : '  OK'));
      return out.join('\\n');
    })()`, returnByValue: true,
  }, sessionId)).result.value;
  console.log(diag);

  ws.close();
  chrome.kill('SIGKILL');
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.error('渲染失败:', e.message); process.exit(1); });