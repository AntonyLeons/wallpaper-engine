import { WinterPalette } from '../config/settings';

function randomSequence(seed: number) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223;
    return (seed >>> 0) / 4294967296;
  };
}

function moonSprite(palette: WinterPalette) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(384, 384);
  const halo = ctx.createRadialGradient(0, 0, 56, 0, 0, 384);
  halo.addColorStop(0, 'rgba(' + palette.moonHalo + ',0.64)');
  halo.addColorStop(0.08, 'rgba(' + palette.moonHalo + ',0.28)');
  halo.addColorStop(0.35, 'rgba(' + palette.moonHalo + ',0.11)');
  halo.addColorStop(1, 'rgba(' + palette.moonHalo + ',0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-384, -384, 768, 768);

  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.clip();
  const disc = ctx.createLinearGradient(-60, -60, 45, 45);
  disc.addColorStop(0, '#fff9de');
  disc.addColorStop(0.6, palette.moonColor);
  disc.addColorStop(1, 'rgb(' + palette.moonHalo + ')');
  ctx.fillStyle = disc;
  ctx.fillRect(-64, -64, 128, 128);
  const random = randomSequence(123);
  ctx.fillStyle = '#40618c';
  for (let i = 0; i < 28; i++) {
    const x = random() * 128 - 64;
    const y = random() * 128 - 64;
    const size = 2 + random() * 16;
    for (let j = 0; j < 55; j++) {
      ctx.globalAlpha = 0.012 + random() * 0.026;
      ctx.beginPath();
      ctx.arc(x + (random() - 0.5) * size * 2, y + (random() - 0.5) * size * 2,
        0.5 + random() * size * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

export class NightSky {
  private readonly stars = Array.from({ length: 260 }, () => ({
    x: Math.random(), y: Math.random(), radius: 0.25 + Math.random() ** 4 * 1.1,
    phase: Math.random() * 6.28, speed: 0.6 + Math.random() * 1.2,
  }));
  private readonly curtain = document.createElement('canvas');
  private readonly lights = this.curtain.getContext('2d')!;
  private readonly rays = new Float32Array(640);
  private readonly bands: CanvasGradient[] = [];
  private lastUpdate = -1;
  private palette?: WinterPalette;
  private moon!: HTMLCanvasElement;

  constructor() {
    this.curtain.width = this.rays.length;
    this.curtain.height = 192;
    const random = randomSequence(465);
    for (let i = 0; i < this.rays.length; i++) this.rays[i] = 0.68 + random() * 0.32;
  }

  private prepare(palette: WinterPalette) {
    this.palette = palette;
    this.moon = moonSprite(palette);
    this.lastUpdate = -1;
    this.bands.length = 0;
    for (const rgb of [palette.auroraSecondary, palette.auroraPrimary]) {
      const band = this.lights.createLinearGradient(0, -136, 0, 24);
      band.addColorStop(0, 'rgba(' + rgb + ',0)');
      band.addColorStop(0.55, 'rgba(' + rgb + ',0.18)');
      band.addColorStop(0.79, 'rgba(' + rgb + ',0.68)');
      band.addColorStop(0.84, 'rgba(' + rgb + ',0.82)');
      band.addColorStop(0.89, 'rgba(' + rgb + ',0.24)');
      band.addColorStop(1, 'rgba(' + rgb + ',0)');
      this.bands.push(band);
    }
  }

  // Slow-moving curtains on a small transparent surface. Each ray has
  // an independent length, with the folds following two travelling waves.
  private updateCurtains(time: number) {
    if (time - this.lastUpdate < 1 / 15) return;
    this.lastUpdate = time;
    const ctx = this.lights;
    ctx.resetTransform();
    ctx.clearRect(0, 0, this.curtain.width, this.curtain.height);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = this.bands[i];
      const phase = time * (i ? 0.17 : -0.12) + i * 2.4;
      for (let x = 0; x < this.rays.length; x++) {
        const u = x / this.rays.length;
        const wave = u * 10 + phase + Math.sin(u * 13 + phase * 0.72) * 0.85;
        const fold = Math.sin(wave) * 28 + Math.sin(u * 19 - phase) * 9;
        const ray = this.rays[x] * (0.87 + 0.13 * Math.sin(x * 0.3 + phase));
        const y = 74 + i * 31 + fold + 18 * Math.sin(Math.PI * u);
        ctx.setTransform(1, 0, 0, ray, x, y);
        ctx.globalAlpha = ray * (0.58 + 0.34 * Math.cos(wave)) * Math.sin(Math.PI * u);
        ctx.fillRect(0, -136, 1, 160);
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, palette: WinterPalette, width: number, skyHeight: number,
    moonX: number, moonY: number, time: number, aurora: boolean, energy: number) {
    if (this.palette !== palette) this.prepare(palette);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (aurora) {
      this.updateCurtains(time);
      ctx.globalAlpha = 0.62 + energy * 0.26;
      ctx.drawImage(this.curtain, 0, 0, width, skyHeight);
    }
    const count = Math.min(this.stars.length, Math.round(width * skyHeight / 3400));
    ctx.fillStyle = '#e7f4ff';
    for (let i = 0; i < count; i++) {
      const star = this.stars[i];
      const x = star.x * width;
      const y = star.y * skyHeight * 0.8;
      const pulse = 0.55 + 0.38 * Math.sin(star.phase + time * star.speed);
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(x, y, star.radius, 0, Math.PI * 2);
      ctx.fill();
      if (star.radius > 1.09) {
        ctx.globalAlpha = pulse ** 3 * 0.65;
        ctx.fillRect(x - 4, y - 0.4, 8, 0.8);
        ctx.fillRect(x - 0.4, y - 5, 0.8, 10);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const radius = Math.min(43, 21 + skyHeight * 0.027) * 6;
    ctx.drawImage(this.moon, moonX - radius, moonY - radius, radius * 2, radius * 2);
    ctx.restore();
  }
}
