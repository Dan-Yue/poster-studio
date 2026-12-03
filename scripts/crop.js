#!/usr/bin/env node
/**
 * crop.js — 把某一页的某个区域放大导出，用来做细节验收（圆角、金线、印章、角标）
 *
 * 用法：
 *   node crop.js <40x.html> <out.png> <页序号(0起)> <x mm> <y mm> <宽 mm> <高 mm> [放大倍数]
 *
 * 例：看第一页左上 40×40mm 区域，放大 6 倍
 *   node crop.js poster.html corner.png 0 10 10 40 40 6
 *
 * 为什么要它：整页缩略图看不出「0.28mm 金线是否均匀」「圆角是否同心」，
 * 印刷级的美丑差距都在 3mm 见方里，必须放大到 4~8 倍逐个看。
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [HTML, OUT, PI, X, Y, W, H, S] = process.argv.slice(2);
if (!H) { console.error('用法: node crop.js <html> <out.png> <页序号> <x> <y> <w> <h> [scale]'); process.exit(2); }

const URL_ = 'file://' + encodeURI(path.resolve(HTML));
const PORT = 9400 + Math.floor(Math.random() * 400);
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'poster-crop-'));
const SCALE = parseFloat(S || '5');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
    '--hide-scrollbars', '--disable-gpu', '--no-first-run',
    '--no-sandbox', '--disable-setuid-sandbox', '--allow-file-access-from-files',
    '--force-color-profile=srgb', 'about:blank',
  ], { stdio: 'ignore' });

  let version;
  for (let i = 0; i < 200; i++) {
    try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; }
    catch { await sleep(150); }
  }
  if (!version) throw new Error('Chrome CDP 未就绪');

  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id); pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = ++seq; pending.set(id, { res, rej });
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
  await send('Runtime.evaluate', { expression: 'document.fonts.ready.then(()=>1)', awaitPromise: true, returnByValue: true }, sessionId);
  await sleep(400);

  const clip = JSON.parse((await send('Runtime.evaluate', {
    expression: `(() => { const k = 3.7795275591;
      const el = document.querySelectorAll('.page')[${Number(PI) || 0}];
      const b = el.getBoundingClientRect();
      return JSON.stringify({ x: b.x + window.scrollX + ${Number(X) || 0} * k,
                              y: b.y + window.scrollY + ${Number(Y) || 0} * k,
                              w: ${Number(W) || 40} * k, h: ${Number(H) || 40} * k }); })()`,
    returnByValue: true,
  }, sessionId)).result.value);

  const shot = await send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: true,
    clip: { x: clip.x, y: clip.y, width: clip.w, height: clip.h, scale: SCALE },
  }, sessionId);
  fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
  console.log('ok', OUT);
  ws.close(); chrome.kill('SIGKILL');
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {}
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });