import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer';

const themeRoot = fileURLToPath(new URL('../', import.meta.url));
const distRoot = path.join(themeRoot, 'dist');
const inspectDir = process.env.YULETIDE_INSPECT_DIR || '';

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const server = http.createServer((req, res) => {
  if (req.url === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }
  const relative = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.resolve(distRoot, relative);
  if (!file.startsWith(distRoot) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
  });
  fs.createReadStream(file).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}/index.html`;
const fileUrl = pathToFileURL(path.join(distRoot, 'index.html')).href;
const problems = [];

const browser = await puppeteer.launch({ headless: true });
try {
  const cases = [
    { name: '16:9 1080p', file: 'desktop-16x9.jpg', width: 1920, height: 1080, query: '' },
    { name: '16:10 1440p', file: 'nordic-16x10.jpg', width: 2560, height: 1600, query: '?preset=nordic&visualizer=aurora&snow=80' },
    { name: '21:9', file: 'ultrawide-21x9.jpg', width: 3440, height: 1440, query: '?preset=gingerbread&visualizer=garland' },
    { name: '32:9', file: 'superwide-32x9.jpg', width: 3840, height: 1080, query: '?preset=silentnight&visualizer=off&pos=custom&x=20&y=80' },
    { name: 'portrait', file: 'portrait-9x16.jpg', width: 1080, height: 1920, query: '?preset=classic&pos=top_center' },
    { name: '4K', file: 'desktop-4k.jpg', width: 3840, height: 2160, query: '' },
    { name: '4K at 200%', file: '', width: 1920, height: 1080, dpr: 2, query: '' },
    { name: 'small', file: '', width: 640, height: 360, query: '?clock=1&seconds=0&format=12h' },
  ];

  for (const testCase of cases) {
    const page = await browser.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`${testCase.name}: ${message.text()}`);
    });
    page.on('pageerror', (error) => problems.push(`${testCase.name}: ${String(error)}`));
    await page.setViewport({ width: testCase.width, height: testCase.height, deviceScaleFactor: testCase.dpr ?? 1 });
    await page.goto(base + testCase.query, { waitUntil: 'load' });
    await new Promise((resolve) => setTimeout(resolve, 450));
    const failed = await page.evaluate(() => {
      const canvas = document.getElementById('wallpaper-canvas');
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return 'missing canvas';
      if (document.documentElement.scrollWidth > window.innerWidth || document.documentElement.scrollHeight > window.innerHeight) {
        return 'overflow detected';
      }
      return canvas.width === window.innerWidth * window.devicePixelRatio &&
        canvas.height === window.innerHeight * window.devicePixelRatio ? '' : 'unexpected backing resolution';
    });
    if (failed) problems.push(`${testCase.name}: ${failed}`);
    if (inspectDir && testCase.file) {
      fs.mkdirSync(inspectDir, { recursive: true });
      await page.screenshot({
        path: path.join(inspectDir, testCase.file),
        type: 'jpeg',
        quality: 88,
      });
    }
    await page.close();
  }

  // Test opening dist/index.html directly via file://
  const filePage = await browser.newPage();
  filePage.on('console', (message) => {
    if (message.type() === 'error') problems.push(`file://: ${message.text()}`);
  });
  filePage.on('pageerror', (error) => problems.push(`file://: ${String(error)}`));
  await filePage.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  filePage.on('request', request => {
    if (/^https?:/.test(request.url())) problems.push('file://: unexpected network request');
  });
  // A non-default grade exercises pixel access to the embedded art on file://.
  await filePage.goto(fileUrl + '?preset=nordic&snow=0', { waitUntil: 'load' });
  await new Promise((resolve) => setTimeout(resolve, 350));
  const fileCheck = await filePage.evaluate(() => {
    const canvas = document.getElementById('wallpaper-canvas');
    if (!canvas || canvas.width !== 1280 || canvas.height !== 720) return false;
    // The warm lights across the middle of the frame distinguish the painted
    // landscape from the sky fallback if the artwork failed to decode.
    const pixels = canvas.getContext('2d').getImageData(320, 340, 640, 160).data;
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 200 && pixels[i] > pixels[i + 2] + 70) lit++;
    }
    return lit > 500;
  });
  if (!fileCheck) problems.push('file://: painted scene failed to render');
  await filePage.close();

  // Test Wallpaper Engine property callback preservation & edge-case clamping
  const propertyPage = await browser.newPage();
  propertyPage.on('console', (message) => {
    if (message.type() === 'error') problems.push(`properties: ${message.text()}`);
  });
  propertyPage.on('pageerror', (error) => problems.push(`properties: ${String(error)}`));
  await propertyPage.evaluateOnNewDocument(() => {
    window.__weCalls = { user: 0, general: 0 };
    window.wallpaperPropertyListener = {
      applyUserProperties() {
        window.__weCalls.user++;
      },
      applyGeneralProperties() {
        window.__weCalls.general++;
      },
    };
  });
  await propertyPage.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await propertyPage.goto(base, { waitUntil: 'load' });
  await propertyPage.evaluate(() => {
    window.wallpaperPropertyListener.applyUserProperties({
      themepreset: { value: 'nordic' },
      snowdensity: { value: 999 },
      snowspeed: { value: -5 },
      windstrength: { value: 'invalid' },
      showaurora: { value: false },
      showsleigh: { value: true },
      twinklespeed: { value: 1.8 },
      audioreactive: { value: true },
      audiosensitivity: { value: 2.0 },
      visualizerstyle: { value: 'aurora' },
      mouseinteraction: { value: false },
      showclock: { value: false },
      showseconds: { value: false },
      showcountdown: { value: false },
      clockformat: { value: '12h' },
      clockposition: { value: 'custom' },
      clockpositionx: { value: 25 },
      clockpositiony: { value: 75 },
      taskbaroffset: { value: 80 },
      primarycolor: { value: '0.9 0.7 0.2' },
      secondarycolor: { value: '#ff4455' },
    });
    window.wallpaperPropertyListener.applyGeneralProperties({ fps: 30 });
  });
  await new Promise((resolve) => setTimeout(resolve, 350));
  const state = await propertyPage.evaluate(() => ({
    calls: window.__weCalls,
    clockHidden: document.getElementById('clock-container')?.style.opacity === '0',
  }));
  if (state.calls.user !== 1 || state.calls.general !== 1) {
    problems.push('properties: existing Wallpaper Engine callbacks were not preserved');
  }
  if (!state.clockHidden) {
    problems.push('properties: showclock=false did not hide the clock');
  }
  await propertyPage.close();

  // Generate 1024x1024 Workshop preview.jpg with simulated festive audio & Dec 20 date
  const previewPage = await browser.newPage();
  previewPage.on('console', (message) => {
    if (message.type() === 'error') problems.push(`preview: ${message.text()}`);
  });
  previewPage.on('pageerror', (error) => problems.push(`preview: ${String(error)}`));
  await previewPage.setViewport({ width: 1024, height: 1024, deviceScaleFactor: 1 });
  await previewPage.evaluateOnNewDocument(() => {
    const RealDate = Date;
    const fixed = new RealDate(2026, 11, 20, 21, 30, 0).getTime();
    class FixedDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(fixed);
        else super(...args);
      }
      static now() {
        return fixed;
      }
    }
    window.Date = FixedDate;

    window.wallpaperRegisterAudioListener = (callback) => {
      const values = Array.from({ length: 128 }, (_, i) =>
        0.12 + Math.pow(Math.sin(i * 0.21 + 0.5), 2) * 0.58 * (1 - (i % 64) / 88)
      );
      setInterval(() => callback(values), 90);
    };
  });
  await previewPage.goto(base + '?preset=classic&visualizer=garland&pos=bottom_left', {
    waitUntil: 'load',
  });
  await new Promise((resolve) => setTimeout(resolve, 1400));
  await previewPage.screenshot({
    path: path.join(themeRoot, 'preview.jpg'),
    type: 'jpeg',
    quality: 92,
  });
  fs.copyFileSync(path.join(themeRoot, 'preview.jpg'), path.join(distRoot, 'preview.jpg'));
  await previewPage.close();
  console.log('Saved yuletide/preview.jpg (1024 x 1024) and copied to dist/preview.jpg');
} finally {
  await browser.close();
  server.close();
}

if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  process.exitCode = 1;
} else {
  console.log('Browser checks passed: 8 viewports, file:// offline load, property callbacks, no console errors.');
}
