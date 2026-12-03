#!/usr/bin/env node
/**
 * qr.js — 生成二维码（PNG 1400px + SVG）
 *
 * 用法：node qr.js "<内容>" <输出前缀>
 *   例：node qr.js "扫码预约 000 0000 0000" assets/qr-wechat
 *   产物：assets/qr-wechat.png / assets/qr-wechat.svg
 *
 * 参数经验：
 *   - 纠错等级 M（脏污/反光留余量），margin 2 模块
 *   - 印在 25mm 见方的框里时，1400px 足够（≈1700dpi），模块约 0.63mm 可印
 *   - 二维码内容越短模块越少越大越好扫；别塞网址长参数
 * 依赖：npm i qrcode（见本目录 package.json）
 */
const QR = require('qrcode');
const [text, base] = process.argv.slice(2);
if (!text || !base) { console.error('用法: node qr.js "<内容>" <输出前缀>'); process.exit(2); }

(async () => {
  await QR.toFile(base + '.png', text, {
    errorCorrectionLevel: 'M', margin: 2, width: 1400,
    color: { dark: '#231f1cff', light: '#ffffffff' },   // 用暖黑不用纯黑，印出来更柔
  });
  const svg = await QR.toString(text, {
    errorCorrectionLevel: 'M', margin: 2, type: 'svg',
    color: { dark: '#231f1c', light: '#ffffff' },
  });
  require('fs').writeFileSync(base + '.svg', svg);
  const m = QR.create(text, { errorCorrectionLevel: 'M' });
  console.log(`ok ${base}.png / .svg  version=${m.version} modules=${m.modules.size} ec=M`);
})();
