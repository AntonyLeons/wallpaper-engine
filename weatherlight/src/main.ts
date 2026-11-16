import { createScene } from './scene';
import { defaultCoordinates, parseCoordinates, sunPosition, type Coordinates } from './solar';
import { describeWeather, fetchWeather, freshWeather, type Weather } from './weather';

type Properties = Record<string, { value: unknown } | undefined>;
declare global {
  interface Window {
    wallpaperPropertyListener?: {
      applyUserProperties?(properties: Properties): void;
      applyGeneralProperties?(properties: { fps?: number }): void;
    };
  }
}

const canvas = document.querySelector('canvas')!;
const settings = document.querySelector<HTMLDetailsElement>('#settings')!;
const form = document.querySelector('form')!;
const coordinatesInput = document.querySelector<HTMLInputElement>('#coordinates')!;
const liveInput = document.querySelector<HTMLInputElement>('#liveweather')!;
const status = document.querySelector<HTMLElement>('#weather')!;
const conditions = document.querySelector<HTMLElement>('#conditions')!;
const scene = createScene(canvas);
const refreshInterval = 15 * 60_000;
let coordinates = parseCoordinates(defaultCoordinates)!;
let live = false;
let showStatus = true;
let fps = 24;
let weather: Weather | undefined;
let nextRefresh = 0;
let request: AbortController | undefined;
let weatherFailed = false;
let animation = 0;
let lastFrame = 0;
let elapsed = 0;
let updateAt = 0;

function applyLocation(next: Coordinates, enabled: boolean) {
  if (next.latitude === coordinates.latitude && next.longitude === coordinates.longitude && enabled === live) return;
  request?.abort();
  request = undefined;
  coordinates = next;
  live = enabled;
  weather = undefined;
  weatherFailed = false;
  nextRefresh = 0;
  updateAt = 0;
}

async function refreshWeather(now: number) {
  const pending = new AbortController();
  request = pending;
  nextRefresh = now + refreshInterval;
  const timeout = window.setTimeout(() => pending.abort(), 8000);
  try {
    const result = await fetchWeather(coordinates, pending.signal);
    if (request === pending) {
      const current = freshWeather(result, Date.now());
      weather = current ?? weather;
      weatherFailed = !current;
    }
  } catch {
    if (request === pending) weatherFailed = true;
  } finally {
    window.clearTimeout(timeout);
    if (request === pending) {
      request = undefined;
      updateAt = 0;
    }
  }
}

function updateEnvironment(now: number) {
  if (live && !request && now >= nextRefresh) void refreshWeather(now);
  const current = freshWeather(weather, now);
  status.hidden = !live;
  conditions.hidden = !showStatus;
  const label = current
    ? describeWeather(current) + (weatherFailed ? ' · Last update' : '')
    : weatherFailed || weather ? 'Weather unavailable' : 'Checking weather…';
  if (conditions.textContent !== label + ' · ') conditions.textContent = label + ' · ';
  scene?.setEnvironment(sunPosition(now, coordinates), current);
}

function frame(timestamp: number) {
  animation = requestAnimationFrame(frame);
  const interval = 1000 / fps;
  if (lastFrame && timestamp - lastFrame < interval - 0.5) return;
  elapsed += lastFrame ? Math.min((timestamp - lastFrame) / 1000, 0.1) : 0;
  lastFrame = timestamp;
  if (timestamp >= updateAt || !updateAt) {
    updateEnvironment(Date.now());
    updateAt = timestamp + 10_000;
  }
  scene?.draw(elapsed);
}

function resize() {
  scene?.resize();
  updateAt = 0;
}

const listener = window.wallpaperPropertyListener ??= {};
const previousUser = listener.applyUserProperties;
const previousGeneral = listener.applyGeneralProperties;
listener.applyUserProperties = function (properties) {
  previousUser?.call(this, properties);
  settings.hidden = true;
  const next = parseCoordinates(properties.coordinates?.value) ?? coordinates;
  const enabled = properties.liveweather?.value;
  const visible = properties.showstatus?.value;
  if (typeof visible === 'boolean') showStatus = visible;
  applyLocation(next, typeof enabled === 'boolean' ? enabled : live);
  updateAt = 0;
};
listener.applyGeneralProperties = function (properties) {
  previousGeneral?.call(this, properties);
  settings.hidden = true;
  if (typeof properties.fps === 'number' && Number.isFinite(properties.fps)) {
    fps = properties.fps > 0 ? Math.min(properties.fps, 30) : 24;
  }
};

coordinatesInput.value = defaultCoordinates;
coordinatesInput.addEventListener('input', () => coordinatesInput.setCustomValidity(''));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const next = parseCoordinates(coordinatesInput.value);
  if (!next) {
    coordinatesInput.setCustomValidity('Enter latitude from −90 to 90 and longitude from −180 to 180.');
    coordinatesInput.reportValidity();
    return;
  }
  applyLocation(next, liveInput.checked);
  settings.open = false;
});

document.addEventListener('visibilitychange', () => {
  cancelAnimationFrame(animation);
  if (document.hidden) {
    if (request) {
      request.abort();
      request = undefined;
      nextRefresh = 0;
    }
    return;
  }
  lastFrame = 0;
  updateAt = 0;
  animation = requestAnimationFrame(frame);
});
window.addEventListener('resize', resize);
resize();
if (!document.hidden) animation = requestAnimationFrame(frame);
