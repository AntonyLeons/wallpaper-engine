import type { Scene } from './scene';

export const settings = {
  greeting: 'off', glow: 65, sparks: 45, stars: true, water: true, motion: 100,
};

// Cache soft light falloff once. Ripples use the same brush compressed vertically.
function brush(color: string, core: number) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const ctx = sprite.getContext('2d')!;
  const light = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  light.addColorStop(0, '#fffce5');
  light.addColorStop(core, color);
  light.addColorStop(0.48, color + '35');
  light.addColorStop(1, color + '00');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 128, 128);
  return sprite;
}

export function createEffects(ctx: CanvasRenderingContext2D) {
  const amber = brush('#ff941f', 0.06);
  const gold = brush('#ffcb63', 0.18);
  const ice = brush('#bce8ff', 0.11);
  let seed = 593;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const points = Array.from({ length: 180 }, () => ({
    x: random(), y: random(), size: random(), speed: random(), phase: random() * Math.PI * 2,
  }));

  function light(sprite: HTMLCanvasElement, x: number, y: number, alpha: number, w: number, h = w) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - w, y - h, 2 * w, 2 * h);
  }

  function glint(sprite: HTMLCanvasElement, x: number, y: number, alpha: number, r: number) {
    light(sprite, x, y, alpha, r * 0.55);
    if (alpha > 0.15) {
      light(sprite, x, y, alpha, r * 0.105, r * 1.4);
      light(sprite, x, y, alpha, r, r * 0.105);
    }
  }

  return function draw(scene: Scene, width: number, height: number, time: number) {
    ctx.clearRect(0, 0, width, height);
    const { lamps, jewels, horizon, reflections } = scene;
    const scale = scene.unit / 941;
    const glow = settings.glow / 100;
    if (glow) {
      for (let i = 0; i < lamps.length; i++) {
        const [x, y, radius] = lamps[i];
        const t = time + 11 * i;
        const flame = 0.68 + 0.17 * Math.sin(t * 2.4) + 0.1 * Math.sin(t * 5.1) + 0.05 * Math.sin(t * 9.7);
        light(amber, x, y, glow * flame, radius);
        light(gold, x, y, glow * flame, radius * 0.3, radius * 0.42);
      }
      for (let i = 0; i < jewels.length; i++) {
        const [x, y] = jewels[i];
        const flash = (0.5 + 0.5 * Math.cos(time * 0.86 - i * 2.7)) ** 18;
        glint(gold, x, y, glow * flash, (12 + 24 * flash) * scale);
      }
    }

    if (settings.stars) {
      for (const p of points) {
        const pulse = (0.5 + 0.5 * Math.sin(time * (0.6 + p.speed) + p.phase)) ** 6;
        if (pulse < 0.04) continue;
        const x = p.x * width;
        const y = p.y * horizon * 0.66;
        if (Math.abs(x - width / 2) < 236 * scale && y > 90 * scale) continue;
        glint(ice, x, y, pulse * 0.85, (3 + p.size ** 4 * 10) * scale);
      }
    }

    const count = Math.round(settings.sparks * 1.5);
    for (let i = 0; i < count; i++) {
      const p = points[i];
      const age = (p.y + time * (0.019 + 0.025 * p.speed)) % 1;
      const x = width * p.x + scale * (26 * Math.sin(time * 0.56 + p.phase) + 45 * age);
      const y = horizon * (1.05 - age * 0.86);
      const pulse = 0.7 + 0.3 * Math.sin(time * 2.4 + p.phase);
      const alpha = Math.sin(age * Math.PI) * pulse;
      const radius = (1 + p.size ** 3 * 2.3) * scale;
      light(amber, x, y, alpha * 0.55, radius * 4.7);
      light(gold, x, y, alpha, radius);
    }

    if (settings.water) {
      // Short wave crests glitter in the reflected columns of city light.
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const wave = time * (1.3 + p.speed * 2.3) + p.phase;
        const shine = (0.5 + 0.5 * Math.sin(wave)) ** 3;
        if (shine < 0.03) continue;
        const depth = p.y ** 1.4;
        const size = scale * (0.35 + depth);
        const x = reflections[i % reflections.length] + size * ((p.x - 0.5) * 92 + Math.cos(wave) * 7);
        const y = horizon + depth * (height - horizon) + size * Math.sin(wave * 0.65);
        light(gold, x, y, shine * 0.93, size * (5 + p.size * 28), size * 2.1);
      }
    }
  };
}
