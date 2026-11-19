import type { sunPosition } from './solar';
import type { Weather } from './weather';

type Sun = ReturnType<typeof sunPosition>;
type Color = readonly [number, number, number];
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (a: number, b: number, amount: number) => a + (b - a) * amount;
const color = (a: Color, b: Color, amount: number) =>
  `rgb(${Math.round(mix(a[0], b[0], amount))},${Math.round(mix(a[1], b[1], amount))},${Math.round(mix(a[2], b[2], amount))})`;
const skyNight: Color = [9, 17, 35];
const skyDay: Color = [66, 132, 168];
const skyStorm: Color = [86, 100, 112];
const dawn: Color = [255, 156, 103];
const horizonNight: Color = [39, 54, 81];
const horizonDay: Color = [208, 230, 217];
const waterNight: Color = [8, 23, 35];
const waterDay: Color = [27, 77, 85];

export function createScene(canvas: HTMLCanvasElement, photo: HTMLImageElement) {
  const context = canvas.getContext('2d', { alpha: false });
  const landscape = document.createElement('canvas');
  const landscapeContext = landscape.getContext('2d', { alpha: false });
  if (!context || !landscapeContext) return;
  const ctx = context;
  const land = landscapeContext;

  let seed = 451;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const stars = Array.from({ length: 145 }, () => [random(), random(), random()]);
  const streaks = Array.from({ length: 64 }, () => [random(), random(), random()]);
  const particles = Array.from({ length: 240 }, () => [random(), random(), random()]);
  const clouds = Array.from({ length: 18 }, () => [random(), random(), random()]);
  const ridges = Array.from({ length: 5 }, () => Array.from({ length: 161 }, () => random()));
  const trees = Array.from({ length: 190 }, () => [random(), random(), random()]);
  let width = 1;
  let height = 1;
  let horizon = 1;
  let photographic = false;
  let sunlight = 0;
  let rain = 0;
  let snow = false;
  let wind = 0;
  let thunder = false;

  function resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 1.25, 2200 / Math.max(innerWidth, innerHeight, 1));
    width = canvas.width = landscape.width = Math.max(1, Math.round(innerWidth * scale));
    height = canvas.height = landscape.height = Math.max(1, Math.round(innerHeight * scale));
    horizon = Math.round(height * 0.64);
  }

  function setEnvironment(sun: Sun, weather?: Weather) {
    const cloud = clamp((weather?.cloud ?? 15) / 100);
    const code = weather?.code ?? 0;
    const fog = code === 45 || code === 48;
    snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
    thunder = code >= 95;
    rain = code >= 51 ? clamp(0.19 + (weather?.precipitation ?? 0) * 1.1) : 0;
    wind = clamp((weather?.wind ?? 8) / 45);
    const day = clamp((sun.altitude + 8) / 18);
    const twilight = clamp(1 - Math.abs(sun.altitude + 1) / 12);
    sunlight = day * (1 - cloud * 0.58);
    photographic = photo.complete && photo.naturalWidth > 0;
    if (photographic) {
      drawPhoto(sun, day, twilight, cloud, fog);
      return;
    }
    horizon = Math.round(height * 0.64);
    const sky = land.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, color(skyNight, cloud > 0.76 ? skyStorm : skyDay, sunlight));
    sky.addColorStop(0.69, color(horizonNight, horizonDay, sunlight));
    const warmHorizon = color(horizonNight, dawn, twilight * (1 - cloud * 0.68));
    sky.addColorStop(1, color(horizonNight, horizonDay, sunlight));
    land.fillStyle = sky;
    land.fillRect(0, 0, width, height);
    if (twilight > 0) {
      const afterglow = land.createLinearGradient(0, horizon * 0.52, 0, horizon);
      afterglow.addColorStop(0, 'transparent');
      afterglow.addColorStop(1, warmHorizon);
      land.globalAlpha = twilight;
      land.fillStyle = afterglow;
      land.fillRect(0, 0, width, horizon);
      land.globalAlpha = 1;
    }

    land.fillStyle = '#ecf4ff';
    for (const [x, y, size] of stars) {
      land.globalAlpha = (1 - clamp((sun.altitude + 16) / 10)) * (1 - cloud) * (0.22 + size * 0.57);
      land.fillRect(x * width, y * horizon * 0.7, 0.6 + size * 1.2, 0.6 + size * 1.2);
    }
    land.globalAlpha = 1;

    if (sun.altitude > -1 && cloud < 0.9) {
      const x = width * (0.5 - sun.east * 0.39);
      const y = horizon - Math.max(0, sun.altitude) / 90 * horizon * 0.9;
      const size = Math.min(width, height);
      const glow = land.createRadialGradient(x, y, 0, x, y, size * 0.23);
      glow.addColorStop(0, '#fff5c9ba');
      glow.addColorStop(0.19, '#ffda9e4d');
      glow.addColorStop(1, '#ffb57900');
      land.globalAlpha = 1 - cloud;
      land.fillStyle = glow;
      land.fillRect(0, 0, width, horizon);
      land.fillStyle = '#fff3cf';
      land.beginPath();
      land.arc(x, y, size * 0.014, 0, Math.PI * 2);
      land.fill();
      land.globalAlpha = 1;
    }

    for (const [x, y, size] of clouds) {
      if (size > cloud) continue;
      const cx = x * width;
      const cy = (0.12 + y * 0.70) * horizon;
      const radius = Math.max(20, width * (0.11 + size * 0.22));
      const vapor = land.createRadialGradient(0, 0, 0, 0, 0, radius);
      vapor.addColorStop(0, color([46, 54, 76], cloud > 0.75 ? [144, 154, 162] : [238, 237, 219], day));
      vapor.addColorStop(1, 'transparent');
      land.save();
      land.translate(cx, cy);
      land.scale(1, Math.min(0.28, height / width * 0.22));
      land.globalAlpha = cloud * 0.42;
      land.fillStyle = vapor;
      land.fillRect(-radius, -radius, radius * 2, radius * 2);
      land.restore();
    }

    const relief = Math.min(height * 0.43, width * 0.56);
    for (const [index, ridge] of ridges.entries()) {
      const base = horizon - relief * (0.24 - index * 0.036);
      const depth = relief * (1 - index * 0.09);
      const points = ridge.map((noise, i) => {
        const x = i / (ridge.length - 1);
        const peak = Math.exp(-((x - (0.40 - index * 0.055)) ** 2) / 0.043);
        const profile = Math.sin(x * 20 + index * 2) * 0.13
          + Math.sin(x * 49 - index * 2) * 0.055 + noise * 0.045;
        return base - depth * (0.13 + peak * (0.56 - index * 0.053) + profile) * (1 - index * 0.08);
      });
      const mountain = land.createLinearGradient(0, base - depth * 0.78, 0, horizon);
      mountain.addColorStop(0, color([27, 43, 65], [153 - index * 15, 173 - index * 14, 170 - index * 13], sunlight));
      mountain.addColorStop(1, color([12, 26, 40], [91 - index * 13, 131 - index * 14, 130 - index * 15], sunlight));
      land.fillStyle = mountain;
      land.beginPath();
      for (const [i, y] of points.entries()) land.lineTo(i * width / (points.length - 1), y);
      land.lineTo(width, horizon);
      land.lineTo(0, horizon);
      land.fill();
      if (index < 3) {
        land.fillStyle = color([44, 60, 80], [223, 232, 223], sunlight);
        land.globalAlpha = (1 - index * 0.23) * (1 - cloud * 0.4);
        for (let i = 1; i < points.length - 2; i += 2) {
          if (points[i] > base - depth * 0.47) continue;
          const step = width / (points.length - 1);
          land.beginPath();
          land.moveTo(i * step, points[i]);
          land.lineTo((i + 1) * step, points[i + 1]);
          land.lineTo((i + 2.8) * step, points[i] + relief * (0.018 + ridge[i] * 0.16));
          land.fill();
        }
        land.globalAlpha = 1;
      }
    }

    land.fillStyle = color([9, 22, 32], [29, 64, 61], sunlight);
    land.fillRect(0, horizon - 2, width, 2);
    land.beginPath();
    for (const [x, shape, lean] of trees) {
      const treeHeight = height * (0.005 + shape * shape * 0.058 * Math.abs(x - 0.55) * 2);
      const px = x * width;
      land.moveTo(px - treeHeight * 0.27, horizon);
      land.lineTo(px + (lean - 0.5) * treeHeight * 0.24, horizon - treeHeight);
      land.lineTo(px + treeHeight * 0.28, horizon);
    }
    land.fill();

    if (fog) {
      const mist = land.createLinearGradient(0, horizon * 0.35, 0, horizon);
      mist.addColorStop(0, 'transparent');
      mist.addColorStop(1, color([55, 70, 83], [194, 206, 203], day));
      land.globalAlpha = 0.82;
      land.fillStyle = mist;
      land.fillRect(0, horizon * 0.35, width, horizon * 0.65);
      land.globalAlpha = 1;
    }

    const waterHeight = height - horizon;
    if (waterHeight > 0) {
      land.save();
      land.translate(0, 2 * horizon);
      land.scale(1, -1);
      land.drawImage(landscape, 0, horizon - waterHeight, width, waterHeight,
        0, horizon - waterHeight, width, waterHeight);
      land.restore();
      land.fillStyle = color(waterNight, waterDay, sunlight);
      land.globalAlpha = 0.55;
      land.fillRect(0, horizon, width, waterHeight);
      land.globalAlpha = 1;
    }
  }

  function drawPhoto(sun: Sun, day: number, twilight: number, cloud: number, fog: boolean) {
    const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
    const imageWidth = photo.naturalWidth * scale;
    const imageHeight = photo.naturalHeight * scale;
    const left = Math.min(0, Math.max(width - imageWidth, width * 0.48 - imageWidth * 0.36));
    const top = Math.min(0, Math.max(height - imageHeight, height * 0.64 - imageHeight * 0.652));
    horizon = top + imageHeight * 0.652;
    land.save();
    land.filter = `brightness(${mix(0.21, 1, day) * (1 - cloud * 0.27)}) saturate(${mix(0.56, 1, day) * (1 - cloud * 0.48)})`;
    land.drawImage(photo, left, top, imageWidth, imageHeight);
    land.restore();

    land.fillStyle = '#061b43';
    land.globalAlpha = (1 - day) * 0.33;
    land.fillRect(0, 0, width, height);

    if (twilight > 0) {
      const glow = land.createLinearGradient(0, 0, 0, height);
      glow.addColorStop(0, '#cf626926');
      glow.addColorStop(0.38, '#f6a56f9c');
      glow.addColorStop(0.72, '#cc73502e');
      glow.addColorStop(1, 'transparent');
      land.globalCompositeOperation = 'screen';
      land.globalAlpha = twilight * (1 - cloud * 0.68);
      land.fillStyle = glow;
      land.fillRect(0, 0, width, height);
      land.globalCompositeOperation = 'source-over';
    }

    // Restrict sky effects to the photographed sky and keep them off the foreground.
    const skyline = [
      [0, 0.354], [0.02, 0.348], [0.045, 0.381], [0.10, 0.331], [0.16, 0.358],
      [0.22, 0.295], [0.27, 0.272], [0.30, 0.230], [0.336, 0.193], [0.38, 0.247],
      [0.42, 0.269], [0.44, 0.284], [0.46, 0.294], [0.49, 0.328], [0.51, 0.320],
      [0.55, 0.348], [0.61, 0.359], [0.67, 0.338], [0.73, 0.372], [0.80, 0.359],
      [0.85, 0.376], [0.91, 0.359], [0.96, 0.391], [1, 0.398],
    ];
    land.save();
    land.beginPath();
    land.moveTo(left, top);
    land.lineTo(left + imageWidth, top);
    for (let index = skyline.length - 1; index >= 0; index--) {
      const [x, y] = skyline[index];
      land.lineTo(left + x * imageWidth, top + y * imageHeight);
    }
    land.closePath();
    land.clip();

    if (sun.altitude > -6 && cloud < 0.85) {
      const x = width * (0.5 - sun.east * 0.39);
      const y = horizon - (sun.altitude + 6) / 90 * horizon * 0.94;
      const radius = Math.min(width, height) * 0.2;
      const light = land.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, '#ffe4a985');
      light.addColorStop(1, 'transparent');
      land.globalAlpha = 1 - cloud;
      land.globalCompositeOperation = 'screen';
      land.fillStyle = light;
      land.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      land.globalCompositeOperation = 'source-over';
    }

    land.fillStyle = '#ecf4ff';
    for (const [x, y, size] of stars) {
      land.globalAlpha = (1 - clamp((sun.altitude + 16) / 10)) * (1 - cloud) * (0.2 + size * 0.55);
      land.fillRect(x * width, y * height * 0.42, 0.5 + size * 1.1, 0.5 + size * 1.1);
    }

    if (cloud > 0.27) {
      for (const [x, y, size] of clouds) {
        if (size > cloud) continue;
        const radius = Math.max(20, width * (0.12 + size * 0.28));
        land.save();
        land.translate(x * width, y * height * 0.4);
        land.scale(1, Math.min(0.36, height / width * 0.37));
        const vapor = land.createRadialGradient(0, 0, 0, 0, 0, radius);
        vapor.addColorStop(0, color([33, 44, 64], [181, 186, 191], day));
        vapor.addColorStop(1, 'transparent');
        land.globalAlpha = cloud * 0.76;
        land.fillStyle = vapor;
        land.fillRect(-radius, -radius, radius * 2, radius * 2);
        land.restore();
      }
    }
    land.restore();

    if (fog) {
      const mist = land.createLinearGradient(0, horizon - height * 0.34, 0, horizon + height * 0.14);
      mist.addColorStop(0, 'transparent');
      mist.addColorStop(0.67, color([73, 88, 105], [212, 220, 223], day));
      mist.addColorStop(1, 'transparent');
      land.globalAlpha = 0.81;
      land.fillStyle = mist;
      land.fillRect(0, 0, width, height);
    }
    land.globalAlpha = 1;
  }

  function draw(time: number) {
    ctx.drawImage(landscape, 0, 0);
    ctx.fillStyle = '#badfe7';
    for (const [x, depth, size] of streaks) {
      const position = ((x + time * (0.007 + depth * 0.005) * (1 + wind)) % 1.16 - 0.08) * width;
      const y = horizon + depth * depth * (height - horizon);
      ctx.globalAlpha = (0.035 + sunlight * 0.16) * (0.26 + size * 0.74) * (photographic ? 0.47 : 1);
      ctx.fillRect(position, y + Math.sin(time + x * 20) * depth * 1.5,
        width * (0.005 + size * 0.075) * (0.2 + depth * 0.8), 0.5 + depth * 1.3);
    }
    if (rain) {
      ctx.beginPath();
      for (let i = 0; i < particles.length * rain; i++) {
        const [x, y, size] = particles[i];
        const fall = y + time * (snow ? 0.06 : 1.15) * (0.45 + size);
        const px = ((x + fall * wind * 0.17) % 1) * width;
        const py = (fall % 1) * height;
        if (snow) {
          ctx.moveTo(px + 0.9 + size * 1.8, py);
          ctx.arc(px, py, 0.9 + size * 1.8, 0, Math.PI * 2);
        } else {
          const length = 4 + size * 17;
          ctx.moveTo(px, py);
          ctx.lineTo(px + wind * length * 0.6, py + length);
        }
      }
      ctx.globalAlpha = snow ? 0.64 : 0.35;
      ctx.strokeStyle = '#cce5f2';
      if (snow) ctx.fill();
      else ctx.stroke();
    }
    if (thunder && time % 23 > 22.86) {
      ctx.globalAlpha = 0.10;
      ctx.fillStyle = '#c7d7ff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.globalAlpha = 1;
  }

  return { resize, setEnvironment, draw };
}
