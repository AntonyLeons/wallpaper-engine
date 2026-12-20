import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const dist = new URL('../dist/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('project.json', dist), 'utf8'));
const browser = await puppeteer.launch(
  existsSync(await puppeteer.executablePath()) ? {} : { channel: 'chrome' }
);
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', request => {
    if (!request.url().startsWith(dist.href)) errors.push(request.url());
  });
  await page.setOfflineMode(true);
  await page.goto(new URL(manifest.file, dist).href);
  await page.waitForFunction(() => typeof window.wallpaperPropertyListener?.applyUserProperties === 'function');
  for (const [width, height, file] of [
    [1920, 1080, 'bay'], [1920, 1200, 'bay'], [3440, 1440, 'panorama'],
    [3840, 1080, 'panorama'], [1080, 1920, 'portrait'], [3840, 2160, 'bay'],
  ]) {
    await page.setViewport({ width, height });
    await page.waitForFunction(name => {
      const img = document.images[0];
      return img.complete && img.naturalWidth && img.currentSrc.endsWith(name + '.png');
    }, {}, file);
    const valid = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const root = document.documentElement;
      return root.scrollWidth === innerWidth && root.scrollHeight === innerHeight
        && canvas.width * canvas.height <= 2310000 && canvas.width > 300;
    });
    assert.ok(valid, width + 'x' + height);
  }

  await page.setViewport({ width: 1024, height: 1024 });
  if (process.argv.includes('--preview')) {
    await page.screenshot({
      path: fileURLToPath(new URL('../public/preview.jpg', import.meta.url)), quality: 92,
    });
  } else {
    assert.ok(existsSync(new URL(manifest.preview, dist)));
  }

  // Drive a second load with a deterministic 100 Hz display and a 20 FPS limit.
  await page.evaluateOnNewDocument(() => {
    window.wallpaperPropertyListener = { existing: true };
    const pending = new Map();
    let id = 0;
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    let now = 0;
    window.tick = () => {
      now += 10;
      const frames = [...pending.values()];
      pending.clear();
      for (const callback of frames) callback(now);
      return pending.size;
    };
  });
  await page.reload();
  const observed = await page.evaluate(() => {
    const api = window.wallpaperPropertyListener;
    api.applyGeneralProperties({ fps: 20 });
    api.applyUserProperties({ greeting: { value: 'ar' } });
    api.applyUserProperties({ sparks: { value: 999 }, glow: { value: NaN } });
    const ctx = document.querySelector('canvas').getContext('2d');
    const original = ctx.clearRect.bind(ctx);
    let paints = 0;
    ctx.clearRect = (...args) => { paints++; original(...args); };
    for (let i = 0; i <= 100; i++) window.tick();
    const count = paints;
    api.setPaused(true);
    const paused = window.tick();
    api.setPaused(false);
    const resumed = window.tick();
    api.applyUserProperties({ motion: { value: 0 } });
    return [api.existing, document.getElementById('greeting').textContent, count, paused, resumed, window.tick()];
  });
  assert.deepEqual(observed, [true, 'عيد مبارك', 20, 0, 1, 0]);
  assert.deepEqual(errors, []);
  console.log('Offline layouts, local assets, settings, frame pacing and pause/resume passed.');
} finally {
  await browser.close();
}
