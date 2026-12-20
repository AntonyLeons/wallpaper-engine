import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import puppeteer from 'puppeteer';

const wallpaper = new URL('../dist/index.html', import.meta.url).href;

test('Aetheris keeps a single animation loop across pauses and canvas recovery', async (t) => {
  const browser = await puppeteer.launch(
    existsSync(await puppeteer.executablePath()) ? {} : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setOfflineMode(true);
  await page.evaluateOnNewDocument(() => {
    // Hold pending frames across visibility changes, as a suspended tab can do.
    let id = 0;
    const pending = new Map();
    window.requestAnimationFrame = (callback) => {
      pending.set(id, callback);
      return id++;
    };
    window.cancelAnimationFrame = (key) => pending.delete(key);
    window.expectFrames = (count) => {
      if (pending.size !== count) throw new Error(`Expected ${count} frames, got ${pending.size}`);
    };
    window.step = (time) => {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback(time);
    };
    window.wallpaperRegisterAudioListener = (listener) => { window.audio = listener; };
    window.wallpaperRegisterMediaPropertiesListener = (listener) => { window.media = listener; };
  });
  await page.goto(wallpaper);
  const clock = await page.evaluate(() => {
    const api = window.wallpaperPropertyListener;
    const canvas = document.querySelector('canvas');
    const hide = (hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    for (const fps of [0, 30]) {
      api.applyGeneralProperties({ fps });
      for (let i = 0; i < 100; i++) {
        window.expectFrames(1);
        hide(true);
        window.expectFrames(0);
        hide(false);
        api.setPaused(true);
        hide(true);
        hide(false);
        window.expectFrames(0);
        api.setPaused(false);
        api.setPaused(false);
        window.expectFrames(1);
        window.step(performance.now() + 1);
        window.expectFrames(1);
      }
    }
    canvas.dispatchEvent(new Event('contextlost'));
    api.setPaused(true);
    canvas.dispatchEvent(new Event('contextrestored'));
    window.expectFrames(0);
    api.setPaused(false);
    window.expectFrames(1);

    api.applyUserProperties({ primarycolor: { value: '#zzzzzz' } });
    window.audio([NaN, Infinity, 'bad', ...Array(125).fill(0.5)]);
    window.media(null);
    window.step(performance.now() + 40);
    window.expectFrames(1);
    return document.querySelector('#clock-time').textContent;
  });
  assert.match(clock, /^\d\d:\d\d:\d\d$/);
  assert.deepEqual(errors, []);
});
