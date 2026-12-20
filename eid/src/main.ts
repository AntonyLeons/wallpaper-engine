import { createEffects, settings } from './effects';
import { getScene } from './scene';

type Properties = Partial<Record<keyof typeof settings, { value: unknown }>>;

declare global {
  interface Window {
    wallpaperPropertyListener?: {
      applyGeneralProperties?(properties: { fps?: number }): void;
      applyUserProperties?(properties: Properties): void;
      setPaused?(paused: boolean): void;
    };
  }
}

const image = document.querySelector('img')!;
const canvas = document.querySelector('canvas')!;
const greeting = document.getElementById('greeting')!;
const ctx = canvas.getContext('2d');
const draw = ctx && createEffects(ctx);
let scene = getScene(image);
let fps = 30;
let paused = false;
let request = 0;
let elapsed = 0;
let previous = 0;
let budget = 0;

function paint() {
  draw?.(scene, image.naturalWidth, image.naturalHeight, elapsed);
}

function frame(now: number) {
  request = requestAnimationFrame(frame);
  const delta = previous ? Math.min(250, now - previous) : 0;
  previous = now;
  elapsed += (delta / 1000) * (settings.motion / 100);
  budget += delta;
  const interval = fps ? 1000 / fps : 0;
  if (budget < interval) return;
  budget = interval ? budget % interval : 0;
  paint();
}

function refresh() {
  cancelAnimationFrame(request);
  previous = budget = 0;
  if (!image.naturalWidth || !image.naturalHeight || !innerWidth || !innerHeight) return;
  scene = getScene(image);
  const scale = Math.max(innerWidth / image.naturalWidth, innerHeight / image.naturalHeight);
  const top = (innerHeight - image.naturalHeight * scale) / 2;
  const left = (innerWidth - image.naturalWidth * scale) / 2;
  const arabic = settings.greeting === 'ar';
  greeting.hidden = settings.greeting === 'off';
  greeting.lang = arabic ? 'ar' : 'en';
  greeting.dir = arabic ? 'rtl' : 'ltr';
  greeting.textContent = arabic ? 'عيد مبارك' : 'Eid Mubarak';
  greeting.style.top = (top + scene.greeting * scale) + 'px';
  greeting.style.fontSize = Math.min(innerWidth * 0.075, scene.unit * scale * (arabic ? 0.055 : 0.03)) + 'px';

  if (!ctx || !draw || paused || document.hidden) return;
  // Only the transparent effects layer is resolution limited.
  const ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(2304000 / (innerWidth * innerHeight)));
  const width = Math.round(innerWidth * ratio);
  const height = Math.round(innerHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  ctx.setTransform(scale * ratio, 0, 0, scale * ratio, left * ratio, top * ratio);
  paint();
  if (settings.motion && (settings.glow || settings.sparks || settings.water || settings.stars)) {
    request = requestAnimationFrame(frame);
  }
}

const listener = window.wallpaperPropertyListener ??= {};
listener.applyGeneralProperties = ({ fps: limit }) => {
  if (typeof limit === 'number' && Number.isFinite(limit)) fps = Math.max(0, limit);
};
listener.applyUserProperties = (properties) => {
  const language = properties.greeting?.value;
  if (language === 'ar' || language === 'en' || language === 'off') settings.greeting = language;
  for (const key of ['stars', 'water'] as const) {
    const value = properties[key]?.value;
    if (typeof value === 'boolean') settings[key] = value;
  }
  for (const key of ['motion', 'sparks', 'glow'] as const) {
    const value = properties[key]?.value;
    if (typeof value === 'number' && Number.isFinite(value)) {
      settings[key] = Math.max(0, Math.min(key === 'motion' ? 200 : 100, value));
    }
  }
  refresh();
};
listener.setPaused = (value) => {
  if (typeof value !== 'boolean') return;
  paused = value;
  refresh();
};

image.addEventListener('load', refresh);
window.addEventListener('resize', refresh);
document.addEventListener('visibilitychange', refresh);
refresh();
