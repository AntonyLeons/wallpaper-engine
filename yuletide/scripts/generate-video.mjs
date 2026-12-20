import puppeteer from 'puppeteer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.resolve(process.argv[2] || path.join(root, '.temp/yuletide-reddit.mp4'));
mkdirSync(path.dirname(output), { recursive: true });
const fps = 30, duration = 20, sampleRate = 48000;
const notes = [60, 67, 64, 72, 67, 76, 72, 67].map((midi, i) => ({
  frequency: 440 * 2 ** ((midi - 69) / 12), start: i * 2.5,
}));
const wav = Buffer.alloc(44 + sampleRate * duration * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
wav.writeUInt32LE(wav.length - 44, 40);
for (let i = 0; i < sampleRate * duration; i++) {
  const time = i / sampleRate;
  let value = (Math.sin(time * Math.PI * 261.63) + Math.sin(time * Math.PI * 392)) * 0.025;
  for (const note of notes) {
    const age = time - note.start;
    if (age < 0 || age > 9) continue;
    const envelope = (1 - Math.exp(-age * 14)) * Math.exp(-age / 2.6);
    value += (Math.sin(age * Math.PI * 2 * note.frequency) +
      Math.sin(age * Math.PI * 4 * note.frequency) * 0.18) * envelope * 0.2;
  }
  const fade = Math.min(1, time / 1.2, (duration - time) / 1.5);
  wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, value * fade)) * 32767), 44 + i * 2);
}
const audioPath = output.replace(/\.mp4$/i, '-soundtrack.wav');
writeFileSync(audioPath, wav);
const browser = await puppeteer.launch({ headless: true });
let encoder;
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    let seed = 76;
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    let time = 0, nextId = 0;
    const callbacks = new Map();
    const RealDate = Date;
    const fixed = new RealDate(2026, 11, 20, 21, 30, 0).getTime();
    window.Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [fixed + time])); }
      static now() { return fixed + time; }
    };
    Object.defineProperty(performance, 'now', { value: () => time });
    window.requestAnimationFrame = callback => { const id = ++nextId; callbacks.set(id, callback); return id; };
    window.cancelAnimationFrame = id => callbacks.delete(id);
    window.wallpaperRegisterAudioListener = callback => { window.previewAudio = callback; };
    window.stepPreview = (frame, samples) => {
      time = frame * 1000 / 30;
      window.previewAudio?.(samples);
      const pending = Array.from(callbacks.values());
      callbacks.clear();
      for (const callback of pending) callback(time);
    };
  });
  await page.goto(pathToFileURL(path.join(root, 'dist/index.html')).href, { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('clock-container') && window.previewAudio);
  await new Promise(resolve => setTimeout(resolve, 500));
  encoder = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(fps), '-i', 'pipe:0',
    '-i', audioPath, '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-t', String(duration),
    '-movflags', '+faststart', output], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  let encoderErrors = '';
  encoder.stderr.on('data', data => { encoderErrors = (encoderErrors + data).slice(-10000); });
  const finished = new Promise((resolve, reject) => {
    encoder.on('error', reject);
    encoder.on('close', code => code === 0 ? resolve() : reject(new Error(encoderErrors)));
    encoder.stdin.on('error', reject);
  });
  for (let frame = 0; frame < duration * fps; frame++) {
    const time = frame / fps, samples = Array.from({ length: 128 }, () => 0.015);
    const fade = Math.max(0, Math.min(1, time / 1.2, (duration - time) / 1.5));
    for (const note of notes) {
      const age = time - note.start;
      if (age < 0 || age > 9) continue;
      const level = (1 - Math.exp(-age * 14)) * Math.exp(-age / 2.6) * fade;
      for (let harmonic = 1; harmonic <= 2; harmonic++) {
        const bin = Math.log2(note.frequency * harmonic / 20) / Math.log2(1000) * 63;
        for (let i = 0; i < 64; i++) {
          const value = level * Math.exp(-(((i - bin) / 2.4) ** 2)) * (harmonic === 1 ? 0.75 : 0.2);
          samples[i] += value; samples[i + 64] += value;
        }
      }
    }
    await page.evaluate(({ frame, samples }) => window.stepPreview(frame, samples), { frame, samples });
    const image = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (frame === fps * 3) writeFileSync(output.replace(/\.mp4$/i, '-poster.jpg'), image);
    if (!encoder.stdin.write(image)) await once(encoder.stdin, 'drain');
    if (frame % (fps * 5) === 0) console.log(`Rendered ${frame / fps}/${duration} seconds`);
    if (errors.length) throw new Error(errors.join('\n'));
  }
  encoder.stdin.end();
  await finished;
  console.log(`Saved ${output}`);
} catch (error) {
  encoder?.kill();
  throw error;
} finally {
  await browser.close();
}
