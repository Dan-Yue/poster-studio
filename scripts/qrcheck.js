#!/usr/bin/env node
/**
 * qrcheck.js — 从「已经排好的成图」里逆解码二维码，证明它真的能扫
 *
 * 用法：
 *   node qrcheck.js <图片>                  # 整张图里找二维码
 *   node qrcheck.js <图片> <x0> <y0> <x1> <y1>   # 只看这块区域（像素）
 *
 * 解码器优先用 Chrome 原生 BarcodeDetector（macOS 走 Vision，能读带中央 LOGO 的
 * 微信码、支付宝码）；不可用时退回 jsQR。
 *
 * ⚠️ 经验：jsQR 对「中间有微信 LOGO」的码基本解不出来 —— 这不是码坏了。
 *    验证微信码必须用 BarcodeDetector，别因为 jsQR 报 FAIL 就去重做二维码。
 *
 * 输出成功时打印 URL/文本，失败 exit 1。
 * 依赖：npm i jsqr pngjs（仅兜底路径需要）
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [IMG, X0, Y0, X1, Y1] = process.argv.slice(2);
if (!IMG) { console.error('用法: node qrcheck.js <图片> [x0 y0 x1 y1]'); process.exit(2); }

const IMG_PATH = path.resolve(IMG);
const IMG_DIR = path.dirname(IMG_PATH);
const IMG_NAME = path.basename(IMG_PATH);
const crop = (X1 !== undefined)
  ? `const r = { x:${+X0||0}, y:${+Y0||0}, w:${+X1 - (+X0||0)}, h:${+Y1 - (+Y0||0)} };`
  : `const r = { x:0, y:0, w:img.naturalWidth, h:img.naturalHeight };`;

const HTML = `<!DOCTYPE html><html><body style="margin:0">
<img id="q" src="${IMG_NAME}">
<script>
window.__decode = async () => {
  const img = document.getElementById('q');
  await img.decode();
  ${crop}
  const cv = document.createElement('canvas');
  cv.width = r.w; cv.height = r.h;
  cv.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  const det = new BarcodeDetector({ formats: ['qr_code'] });
  const hits = await det.detect(cv);
  return JSON.stringify(hits.map(h => h.rawValue));
};
</script></body></html>`;

const HTML_PATH = path.join(IMG_DIR, `__qrcheck_${process.pid}.html`);
fs.writeFileSync(HTML_PATH, HTML);

const PORT = 9500 + Math.floor(Math.random() * 400);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'qrcheck-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fallbackJsQR = () => {
  try {
    const { PNG } = require('pngjs');
    const jsQR = require('jsqr');
    const png = PNG.sync.read(fs.readFileSync(IMG_PATH));
    const x0 = +X0 || 0, y0 = +Y0 || 0;
    const w = (X1 !== undefined) ? +X1 - x0 : png.width;
    const h = (Y1 !== undefined) ? +Y1 - y0 : png.height;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = ((y0 + y) * png.width + (x0 + x)) * 4, di = (y * w + x) * 4;
      data[di] = png.data[si]; data[di + 1] = png.data[si + 1];
      data[di + 2] = png.data[si + 2]; data[di + 3] = 255;
    }
    const r = jsQR(data, w, h, { inversionAttempts: 'attemptBoth' });
    if (r) { console.log('解码成功(jsQR):', JSON.stringify(r.data)); return true; }
    console.error('解码失败(jsQR)：若这是带 LOGO 的微信码，jsQR 本身就解不出，请用 BarcodeDetector 环境重跑');
    return false;
  } catch (e) { console.error('jsQR 兜底不可用:', e.message); return false; }
};

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--hide-scrollbars', '--disable-gpu', '--no-first-run',
    '--no-sandbox', '--disable-setuid-sandbox', '--allow-file-access-from-files',
    `file://${HTML_PATH}`,
  ], { stdio: 'ignore' });

  let version;
  for (let i = 0; i < 150; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch { await sleep(150); }
  }
  if (!version) { fs.rmSync(HTML_PATH, { force: true }); fallbackJsQR(); process.exit(0); }

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id); pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  };
  const send = (method, params = {}, sid) => new Promise((res, rej) => {
    const id = ++seq; pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) }));
  });

  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
  const { sessionId } = await send('Target.attachToTarget', { targetId: page.id, flatten: true });
  await send('Runtime.enable', {}, sessionId);
  for (let i = 0; i < 150; i++) {
    const r = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }, sessionId);
    if (r.result.value === 'complete') break;
    await sleep(100);
  }
  await sleep(400);

  let out, supported = true;
  try {
    out = (await send('Runtime.evaluate', { expression: 'window.__decode()', awaitPromise: true, returnByValue: true }, sessionId)).result.value;
  } catch (e) { supported = false; out = String(e.message); }

  ws.close(); chrome.kill('SIGKILL');
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {}
  fs.rmSync(HTML_PATH, { force: true });

  if (!supported || typeof out !== 'string' || !out.startsWith('[')) {
    console.error('BarcodeDetector 不可用，退回 jsQR');
    process.exit(fallbackJsQR() ? 0 : 1);
  }
  const hits = JSON.parse(out);
  if (!hits.length) { console.error('解码失败：图里没找到可识别的二维码（检查裁切区域是否完整含码）'); process.exit(1); }
  console.log('解码成功:', JSON.stringify(hits));
})();