import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const root = new URL('../', import.meta.url);
const output = new URL('../../.temp/weatherlight/', import.meta.url);
await mkdir(output, { recursive: true });
const html = await readFile(new URL('dist/index.html', root), 'utf8');
assert.equal(html.match(/data:image\/webp;base64,/g)?.length, 2, 'Both layers must be embedded');
assert(!/<script[^>]+src=/.test(html), 'Production must run directly from file://');
assert(!/https?:\/\/localhost|["']\/assets\//.test(html), 'Production assets must be relative');
const sourceProject = JSON.parse(await readFile(new URL('project.json', root), 'utf8'));
assert.deepEqual(JSON.parse(await readFile(new URL('dist/project.json', root), 'utf8')), sourceProject);

const browser = await puppeteer.launch({
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=d3d11'],
});
const errors = [];
const external = [];
async function open(mode = 'webgl') {
  const page = await browser.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && mode !== 'broken-sky') errors.push(message.text());
  });
  await page.setViewport({ width: 1920, height: 1080 });
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) {
      external.push(request.url());
      if (request.url().includes('api.open-meteo.com/v1/forecast')) {
        void request.respond({ status: 200, contentType: 'application/json',
          headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({
          current: { time: Date.parse('2026-06-21T11:20:00Z') / 1000,
            weather_code: 63, cloud_cover: 82, precipitation: 3, wind_speed_10m: 12, temperature_2m: 21 },
        }) });
      } else void request.abort();
    } else void request.continue();
  });
  await page.evaluateOnNewDocument((mode) => {
    window.__now = Date.parse('2026-06-21T11:20:00Z');
    Date.now = () => window.__now;
    const callbacks = new Map();
    let id = 0;
    window.requestAnimationFrame = (callback) => { callbacks.set(++id, callback); return id; };
    window.cancelAnimationFrame = (key) => callbacks.delete(key);
    window.__draws = 0;
    window.__advance = (time) => {
      window.__time = time;
      const pending = [...callbacks.values()];
      callbacks.clear();
      pending.forEach((callback) => callback(time));
      return window.__draws;
    };
    window.__step = (delta = 1000) => window.__advance(window.__time + delta);
    window.__queued = () => callbacks.size;
    const draw = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      window.__draws++;
      return draw.apply(this, args);
    };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (mode === 'fallback' && type === 'webgl') return null;
      return getContext.call(this, type, ...args);
    };
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    window.__backdropDraws = 0;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (this.canvas.isConnected) window.__draws++;
      else window.__backdropDraws++;
      return drawImage.apply(this, args);
    };
    if (mode === 'broken-sky') {
      const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      let count = 0;
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        ...src, set(value) { src.set.call(this, ++count === 2 ? 'data:image/webp;base64,broken' : value); },
      });
    }
    window.__previous = 0;
    window.wallpaperPropertyListener = { applyUserProperties() { window.__previous++; } };
  }, mode);
  await page.goto(new URL('dist/index.html', root).href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.wallpaperPropertyListener?.setPaused, { polling: 50 });
  await page.evaluate(() => window.__advance(1000));
  return page;
}

try {
  const page = await open();
  console.log('Checking offline rendering, frame pacing, and pause/resume…');
  assert.equal(external.length, 0, 'Default wallpaper must not request the network');
  assert(await page.evaluate(() => document.querySelector('canvas').getContext('webgl')), 'WebGL must initialize');
  assert(await page.evaluate(() => window.__draws > 0), 'Shader must draw');

  const frames = await page.evaluate(() => {
    window.wallpaperPropertyListener.applyGeneralProperties({ fps: 24 });
    const before = window.__draws;
    for (let frame = 1; frame <= 120; frame++) window.__advance(1000 + frame * 1000 / 60);
    return window.__draws - before;
  });
  assert(frames >= 47 && frames <= 49, `24 FPS should produce 48 frames in two seconds, got ${frames}`);
  await page.evaluate(() => window.wallpaperPropertyListener.setPaused(true));
  assert.equal(await page.evaluate(() => window.__queued()), 0, 'Pause must cancel rendering');
  await page.evaluate(() => window.wallpaperPropertyListener.setPaused(false));
  assert.equal(await page.evaluate(() => window.__queued()), 1, 'Resume must schedule exactly one frame');
  await page.evaluate(() => window.__advance(4000));

  for (const [name, width, height] of [
    ['desktop', 1920, 1080], ['16-10', 1920, 1200], ['ultrawide', 2520, 1080],
    ['superwide', 3840, 1080], ['portrait', 1080, 1920], ['4k', 3840, 2160],
  ]) {
    console.log(`Checking ${name}…`);
    await page.setViewport({ width, height });
    const dimensions = await page.evaluate(() => {
      window.dispatchEvent(new Event('resize'));
      window.__step();
      const canvas = document.querySelector('canvas');
      return [canvas.width, canvas.height, document.documentElement.scrollWidth, innerWidth];
    });
    assert(Math.max(...dimensions.slice(0, 2)) <= 2560, `${name}: render resolution must be capped`);
    assert.equal(dimensions[2], dimensions[3], `${name}: no horizontal overflow`);
    if (['desktop', 'ultrawide', 'portrait'].includes(name)) {
      const screenshot = await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, output)) });
      assert(screenshot.length > 100_000, `${name}: preview must contain the landscape`);
    }
  }

  for (const [quality, maximum] of [['low', 1280], ['medium', 1920], ['high', 2560], ['ultra', 3840]]) {
    const resolution = await page.evaluate((quality) => {
      window.wallpaperPropertyListener.applyUserProperties({ quality: { value: quality } });
      return document.querySelector('canvas').width;
    }, quality);
    assert(resolution === maximum, `${quality}: quality must bound resolution`);
  }
  assert.equal(await page.evaluate(() => window.__previous), 4, 'Existing listeners must be preserved');

  await page.evaluate(() => {
    window.__now = Date.parse('2026-06-21T04:00:00Z');
    window.__step(11000);
  });
  await page.screenshot({ path: fileURLToPath(new URL('day-4k.png', output)) });
  await page.setViewport({ width: 1920, height: 1080 });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const glError = await page.evaluate(() => {
    window.__step();
    return document.querySelector('canvas').getContext('webgl').getError();
  });
  assert.equal(glError, 0, 'WebGL must not report errors');
  for (const [name, time] of [['day', '2026-06-21T04:00:00Z'], ['night', '2026-06-21T16:00:00Z']]) {
    await page.evaluate((time) => {
      window.__now = Date.parse(time);
      window.__step(11000);
    }, time);
    await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, output)) });
  }
  await page.evaluate(() => {
    window.__now = Date.parse('2026-06-21T11:20:00Z');
    window.__step(11000);
  });
  const lossSupported = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas.getContext('webgl');
    canvas.addEventListener('webglcontextlost', () => { window.__lost = true; }, { once: true });
    canvas.addEventListener('webglcontextrestored', () => { window.__restored = true; }, { once: true });
    window.__loss = gl.getExtension('WEBGL_lose_context');
    window.__loss?.loseContext();
    return !!window.__loss;
  });
  if (lossSupported) {
    console.log('Checking WebGL context restoration…');
    await page.waitForFunction(() => window.__lost, { polling: 50 });
    await page.evaluate(() => window.__loss.restoreContext());
    await page.waitForFunction(() => window.__restored, { polling: 50 });
    await page.evaluate(() => window.__step());
    assert.equal(await page.evaluate(() => document.querySelector('canvas').getContext('webgl').getError()), 0);
  }

  console.log('Checking intercepted weather response…');
  await page.evaluate(() => {
    window.wallpaperPropertyListener.applyUserProperties({ liveweather: { value: true } });
    window.__step();
  });
  await page.waitForNetworkIdle({ idleTime: 100 });
  await page.evaluate(() => window.__step());
  console.log('Weather status:', await page.$eval('#conditions', (element) => element.textContent));
  await page.waitForFunction(() => document.querySelector('#conditions').textContent.includes('Rain'), { polling: 50 });
  assert.equal(external.length, 1, 'Only one weather request should be made');
  await page.evaluate(() => window.__step());
  await page.screenshot({ path: fileURLToPath(new URL('rain.png', output)) });
  await page.close();

  for (const mode of ['fallback', 'broken-sky']) {
    console.log(`Checking ${mode}…`);
    const fallback = await open(mode);
    assert(await fallback.evaluate(() => !!document.querySelector('canvas').getContext('2d')), `${mode}: 2D fallback must work`);
    const redraws = await fallback.evaluate(() => {
      const before = window.__backdropDraws;
      for (let i = 1; i <= 10; i++) window.__advance(1000 + i * 50);
      return window.__backdropDraws - before;
    });
    assert.equal(redraws, 0, `${mode}: static photo grading should be cached`);
    await fallback.screenshot({ path: fileURLToPath(new URL(`${mode}.png`, output)) });
    await fallback.close();
  }
  assert.deepEqual(errors, [], 'Browser console and runtime must be free of errors');
  console.log('PASS: file:// build, offline startup, shader, FPS, pause/resume, six aspect ratios, quality, listeners, context recovery, weather, Canvas fallback, failed image, cached grading.');
  console.log(`Previews: ${fileURLToPath(output)}`);
} catch (error) {
  console.error('Browser errors:', errors);
  throw error;
} finally {
  await browser.close();
}
