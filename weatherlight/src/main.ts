import { createScene } from './scene';
import { defaultPlace, findPlace } from './location';
import { parseCoordinates, sunPosition, type Coordinates } from './solar';
import { describeWeather, fetchWeather, freshWeather, type Weather } from './weather';

type Properties = Record<string, { value: unknown } | undefined>;
declare global {
  interface Window {
    wallpaperPropertyListener?: {
      applyUserProperties?(properties: Properties): void;
      applyGeneralProperties?(properties: { fps?: number }): void;
      setPaused?(paused: boolean): void;
    };
  }
}

const canvas = document.querySelector('canvas')!;
const settings = document.querySelector<HTMLDetailsElement>('#settings')!;
const form = document.querySelector('form')!;
const cityInput = document.querySelector<HTMLInputElement>('#city')!;
const liveInput = document.querySelector<HTMLInputElement>('#liveweather')!;
const qualityInput = document.querySelector<HTMLSelectElement>('#quality')!;
const status = document.querySelector<HTMLElement>('#weather')!;
const conditions = document.querySelector<HTMLElement>('#conditions')!;
const daylightPreview = new URLSearchParams(location.search).get('preview') === 'day';
let updateAt = 0;
const scene = createScene(canvas, () => { updateAt = 0; });
const refreshInterval = 15 * 60_000;
let coordinates = defaultPlace.coordinates;
let manualCoordinates = coordinates;
let cityQuery = '';
let placeLabel = defaultPlace.label;
let lookup: AbortController | undefined;
let locationStatus = '';
let locationStatusUntil = 0;
let live = false;
let showStatus = true;
let fps = 24;
let weather: Weather | undefined;
let nextRefresh = 0;
let request: AbortController | undefined;
let weatherFailed = false;
let animation = 0;
let lastFrame = 0;
let lastTick = 0;
let frameBudget = 0;
let paused = false;
let lookupInterrupted = false;
let elapsed = 0;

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

function showLocation(message: string, expires = false) {
  locationStatus = message;
  locationStatusUntil = expires ? Date.now() + 8500 : Infinity;
  updateAt = 0;
}

function applyCity(query: string, delay: number) {
  lookup?.abort();
  lookup = undefined;
  if (!query) {
    placeLabel = manualCoordinates.latitude === defaultPlace.coordinates.latitude
      && manualCoordinates.longitude === defaultPlace.coordinates.longitude ? defaultPlace.label : '';
    showLocation('');
    applyLocation(manualCoordinates, live);
    return;
  }
  if (paused || document.hidden) {
    lookupInterrupted = true;
    return;
  }
  const pending = new AbortController();
  lookup = pending;
  showLocation(`Finding ${query}…`);
  const debounce = window.setTimeout(async () => {
    const timeout = window.setTimeout(() => pending.abort(), 8000);
    try {
      const place = await findPlace(query, pending.signal);
      if (lookup !== pending) return;
      if (place) {
        placeLabel = place.label;
        applyLocation(place.coordinates, live);
        showLocation(placeLabel, true);
      } else {
        showLocation(`City not found. Add a region or country. Using ${placeLabel || 'previous location'}.`);
      }
    } catch {
      if (lookup === pending) showLocation(`City lookup unavailable. Using ${placeLabel || 'previous location'}.`);
    } finally {
      window.clearTimeout(timeout);
      if (lookup === pending) lookup = undefined;
    }
  }, delay);
  pending.signal.addEventListener('abort', () => window.clearTimeout(debounce), { once: true });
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
  if (live && !lookup && !request && now >= nextRefresh) void refreshWeather(now);
  const current = freshWeather(weather, now);
  const message = now < locationStatusUntil ? locationStatus : '';
  status.hidden = !live && !message;
  conditions.hidden = !message && !showStatus;
  const weatherLabel = current
    ? describeWeather(current) + (weatherFailed ? ' · Last update' : '')
    : weatherFailed || weather ? 'Weather unavailable' : 'Checking weather…';
  const label = message || [placeLabel, weatherLabel].filter(Boolean).join(' · ');
  if (conditions.textContent !== label + ' · ') conditions.textContent = label + ' · ';
  // Preview the lighting independently of the local clock and weather timestamps.
  const sun = daylightPreview && !settings.hidden ? { altitude: 76, east: 0.17 } : sunPosition(now, coordinates);
  scene.setEnvironment(sun, current);
}

function frame(timestamp: number) {
  if (paused || document.hidden) return;
  animation = requestAnimationFrame(frame);
  const interval = fps > 0 ? 1000 / fps : 0;
  frameBudget += lastTick ? timestamp - lastTick : interval;
  lastTick = timestamp;
  if (frameBudget < interval) return;
  frameBudget = interval ? frameBudget % interval : 0;
  const delta = lastFrame ? Math.min((timestamp - lastFrame) / 1000, 1) : 0;
  elapsed += delta;
  lastFrame = timestamp;
  if (timestamp >= updateAt || !updateAt) {
    updateEnvironment(Date.now());
    updateAt = timestamp + 10_000;
  }
  scene.draw(elapsed, delta);
}

function resize() {
  scene?.resize();
  updateAt = 0;
}

const listener = window.wallpaperPropertyListener ??= {};
const previousUser = listener.applyUserProperties;
const previousGeneral = listener.applyGeneralProperties;
const previousPaused = listener.setPaused;
listener.applyUserProperties = function (properties) {
  previousUser?.call(this, properties);
  settings.hidden = true;
  const manual = parseCoordinates(properties.coordinates?.value);
  if (manual) manualCoordinates = manual;
  const city = properties.city?.value;
  const enabled = properties.liveweather?.value;
  const visible = properties.showstatus?.value;
  const quality = properties.quality?.value;
  if (quality === 'low' || quality === 'medium' || quality === 'high' || quality === 'ultra') {
    qualityInput.value = quality;
    scene.setQuality(quality);
  }
  if (typeof visible === 'boolean') showStatus = visible;
  if (!cityQuery && manual) {
    placeLabel = manual.latitude === defaultPlace.coordinates.latitude
      && manual.longitude === defaultPlace.coordinates.longitude ? defaultPlace.label : '';
  }
  applyLocation(cityQuery ? coordinates : manualCoordinates, typeof enabled === 'boolean' ? enabled : live);
  if (typeof city === 'string') {
    const query = city.trim().slice(0, 100);
    if (query !== cityQuery) {
      cityQuery = query;
      applyCity(query, 650);
    }
  }
  updateAt = 0;
};
listener.applyGeneralProperties = function (properties) {
  previousGeneral?.call(this, properties);
  settings.hidden = true;
  if (typeof properties.fps === 'number' && Number.isFinite(properties.fps)) {
    fps = Math.max(0, properties.fps);
    frameBudget = 0;
  }
};
listener.setPaused = function (value) {
  previousPaused?.call(this, value);
  if (typeof value !== 'boolean') return;
  paused = value;
  updatePlayback();
};

cityInput.value = 'Guilin, China';
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const query = cityInput.value.trim();
  if (!query) return;
  const manual = parseCoordinates(query);
  if (manual) manualCoordinates = manual;
  applyLocation(coordinates, liveInput.checked);
  scene.setQuality(qualityInput.value);
  cityQuery = manual ? '' : query;
  applyCity(cityQuery, 0);
  settings.open = false;
});

window.addEventListener('pointermove', (event) => {
  if (innerWidth <= 0 || innerHeight <= 0) return;
  scene?.setPointer((event.clientX / innerWidth - 0.5) * 2, (event.clientY / innerHeight - 0.5) * 2);
});
document.documentElement.addEventListener('pointerleave', () => {
  scene?.setPointer(0, 0);
});

function updatePlayback() {
  cancelAnimationFrame(animation);
  if (document.hidden || paused) {
    if (request) {
      request.abort();
      request = undefined;
      nextRefresh = 0;
    }
    if (lookup) {
      lookup.abort();
      lookup = undefined;
      lookupInterrupted = true;
    }
    return;
  }
  lastFrame = 0;
  lastTick = 0;
  frameBudget = 0;
  updateAt = 0;
  if (lookupInterrupted) {
    lookupInterrupted = false;
    applyCity(cityQuery, 0);
  }
  animation = requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', updatePlayback);
window.addEventListener('resize', resize);
resize();
if (!document.hidden) animation = requestAnimationFrame(frame);
