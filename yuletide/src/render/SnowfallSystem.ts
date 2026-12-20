import { AppSettings } from '../config/settings';
import { AudioMetrics } from '../audio/AudioAnalyzer';

export interface MouseState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  active: boolean;
}

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  depth: number; // 0 = far, 1 = mid, 2 = near bokeh
  alpha: number;
  vxOffset: number;
  vyOffset: number;
}

interface Sparkle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  tint: number; // 0 = warm primary, 1 = crisp white, 2 = festive secondary
}

const MAX_FLAKES = 460;
const MAX_SPARKLES = 96;
const TAU = Math.PI * 2;

export class SnowfallSystem {
  private readonly flakes: Snowflake[] = [];
  private readonly sparkles: Sparkle[] = [];
  private readonly spriteSoft = document.createElement('canvas');
  private readonly spriteWarm = document.createElement('canvas');

  private time = 0;
  private width = 1920;
  private height = 1080;
  private initialized = false;
  private activeCount = 0;
  private flakeScale = 1;
  private sparkleCursor = 0;

  constructor() {
    this.buildSprites();
    for (let i = 0; i < MAX_FLAKES; i++) {
      this.flakes.push({
        x: 0,
        y: 0,
        radius: 1.5,
        speedY: 40,
        driftAmp: 18,
        driftFreq: 1,
        phase: 0,
        depth: 0,
        alpha: 0.6,
        vxOffset: 0,
        vyOffset: 0,
      });
    }
    for (let i = 0; i < MAX_SPARKLES; i++) {
      this.sparkles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 3,
        tint: 0,
      });
    }
  }

  private buildSprites(): void {
    const size = 48;
    const half = size / 2;

    this.spriteSoft.width = size;
    this.spriteSoft.height = size;
    const sCtx = this.spriteSoft.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.32, 'rgba(235, 245, 255, 0.85)');
      grad.addColorStop(0.7, 'rgba(210, 232, 255, 0.22)');
      grad.addColorStop(1, 'rgba(200, 225, 255, 0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, size, size);
    }

    this.spriteWarm.width = size;
    this.spriteWarm.height = size;
    const wCtx = this.spriteWarm.getContext('2d');
    if (wCtx) {
      const grad = wCtx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, 'rgba(255, 248, 228, 1)');
      grad.addColorStop(0.34, 'rgba(255, 224, 166, 0.78)');
      grad.addColorStop(0.72, 'rgba(255, 194, 112, 0.18)');
      grad.addColorStop(1, 'rgba(255, 180, 96, 0)');
      wCtx.fillStyle = grad;
      wCtx.fillRect(0, 0, size, size);
    }
  }

  private resetFlake(flake: Snowflake, index: number, randomY: boolean): void {
    const depthRoll = index % 10;
    const depth = depthRoll < 5 ? 0 : depthRoll < 8 ? 1 : 2;
    flake.depth = depth;
    flake.x = Math.random() * (this.width + 120) - 60;
    flake.y = randomY ? Math.random() * this.height : -16 - Math.random() * 40;
    flake.phase = Math.random() * TAU;
    flake.vxOffset = 0;
    flake.vyOffset = 0;

    if (depth === 0) {
      flake.radius = 1.2 + Math.random() * 1.3;
      flake.speedY = 22 + Math.random() * 20;
      flake.driftAmp = 10 + Math.random() * 14;
      flake.driftFreq = 0.55 + Math.random() * 0.5;
      flake.alpha = 0.28 + Math.random() * 0.26;
    } else if (depth === 1) {
      flake.radius = 2.4 + Math.random() * 2.1;
      flake.speedY = 44 + Math.random() * 28;
      flake.driftAmp = 18 + Math.random() * 20;
      flake.driftFreq = 0.75 + Math.random() * 0.65;
      flake.alpha = 0.5 + Math.random() * 0.34;
    } else {
      flake.radius = 5.5 + Math.random() * 6.5;
      flake.speedY = 66 + Math.random() * 38;
      flake.driftAmp = 26 + Math.random() * 26;
      flake.driftFreq = 0.6 + Math.random() * 0.55;
      flake.alpha = 0.24 + Math.random() * 0.24;
    }
  }

  public spawnBurst(x: number, y: number, count: number = 22): void {
    for (let i = 0; i < count; i++) {
      const s = this.sparkles[this.sparkleCursor];
      this.sparkleCursor = (this.sparkleCursor + 1) % MAX_SPARKLES;

      const angle = (i / count) * TAU + (Math.random() - 0.5) * 0.45;
      const speed = 42 + Math.random() * 145;
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 12;
      s.y = y + (Math.random() - 0.5) * 12;
      s.vx = Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed - 35;
      s.life = 0;
      s.maxLife = 0.75 + Math.random() * 0.85;
      s.size = 2.6 + Math.random() * 4.4;
      s.tint = i % 5 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
    }
  }

  public update(
    dt: number,
    width: number,
    height: number,
    settings: AppSettings,
    audio: AudioMetrics,
    mouse: MouseState
  ): void {
    this.time += dt;
    const resized =
      !this.initialized || Math.abs(width - this.width) > 2 || Math.abs(height - this.height) > 2;
    this.width = width;
    this.height = height;

    if (resized) {
      this.initialized = true;
      for (let i = 0; i < MAX_FLAKES; i++) {
        this.resetFlake(this.flakes[i], i, true);
      }
    }

    this.flakeScale = Math.min(1.75, Math.max(0.7, Math.min(width, height) / 1080));
    const capacity = Math.min(MAX_FLAKES, Math.max(165, 350 * Math.sqrt(width * height / 2073600)));
    this.activeCount = Math.round((settings.snowDensity / 100) * capacity);
    const audioBoost = settings.audioReactive && audio.hasAudio ? 1 + audio.bass * 0.35 : 1;
    const speedScale = settings.snowSpeed * audioBoost;
    const gust =
      settings.windStrength * 64 + Math.sin(this.time * 0.42) * 14 + Math.cos(this.time * 0.19) * 8;

    const interactRadius = 155;
    const interactRadiusSq = interactRadius * interactRadius;
    const damping = Math.exp(-dt * 2.8);

    for (let i = 0; i < this.activeCount; i++) {
      const f = this.flakes[i];
      const depthWind = f.depth === 0 ? 0.5 : f.depth === 1 ? 1.0 : 1.45;
      const sway = Math.cos(this.time * f.driftFreq + f.phase) * f.driftAmp;

      if (settings.mouseInteraction && mouse.active && f.depth > 0) {
        const dx = f.x - mouse.x;
        const dy = f.y - mouse.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < interactRadiusSq && distSq > 4) {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - dist / interactRadius;
          // Gentle swirl & push around the cursor
          const push = falloff * 180 * dt;
          f.vxOffset += ((dx / dist) * 0.7 - (dy / dist) * 0.45) * push + mouse.vx * falloff * 0.08;
          f.vyOffset += ((dy / dist) * 0.55 + (dx / dist) * 0.3) * push + mouse.vy * falloff * 0.06;
        }
      }

      f.vxOffset *= damping;
      f.vyOffset *= damping;

      f.x += (gust * depthWind + sway + f.vxOffset) * dt * settings.snowSpeed;
      f.y += (f.speedY * speedScale + f.vyOffset) * dt;

      const pad = 64;
      if (f.y > height + pad) {
        this.resetFlake(f, i, false);
      } else if (f.x < -pad) {
        f.x = width + pad * 0.7;
      } else if (f.x > width + pad) {
        f.x = -pad * 0.7;
      }
    }

    const sparkDamping = Math.exp(-dt * 2.4);
    for (let i = 0; i < MAX_SPARKLES; i++) {
      const s = this.sparkles[i];
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        continue;
      }
      s.vx = s.vx * sparkDamping + gust * 0.25 * dt;
      s.vy = s.vy * sparkDamping + 52 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    settings: AppSettings,
    mouse: MouseState,
    cabinGlowX: number,
    cabinGlowY: number
  ): void {
    const warmRadiusSq = Math.pow(Math.min(this.width, this.height) * 0.34, 2);

    ctx.save();
    for (let i = 0; i < this.activeCount; i++) {
      const f = this.flakes[i];
      const dx = f.x - cabinGlowX;
      const dy = f.y - cabinGlowY;
      const isWarmLit = f.depth >= 1 && dx * dx + dy * dy < warmRadiusSq;
      const sprite = isWarmLit ? this.spriteWarm : this.spriteSoft;

      const twinkle = 0.86 + 0.14 * Math.sin(this.time * 2.2 + f.phase);
      ctx.globalAlpha = f.alpha * twinkle;
      const drawSize = f.radius * 2.6 * this.flakeScale;
      ctx.drawImage(sprite, f.x - drawSize * 0.5, f.y - drawSize * 0.5, drawSize, drawSize);
    }

    // Subtle warm lantern glow around the mouse pointer
    if (settings.mouseInteraction && mouse.active) {
      const p = settings.primaryColor;
      const r = 115;
      const grad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, r);
      grad.addColorStop(0, `rgba(${p.r},${p.g},${p.b},0.14)`);
      grad.addColorStop(0.45, `rgba(${p.r},${p.g},${p.b},0.04)`);
      grad.addColorStop(1, `rgba(${p.r},${p.g},${p.b},0)`);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, r, 0, TAU);
      ctx.fill();
    }

    // Interactive click sparkles (4-point festive stars)
    const p = settings.primaryColor;
    const sc = settings.secondaryColor;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < MAX_SPARKLES; i++) {
      const s = this.sparkles[i];
      if (!s.active) continue;
      const progress = s.life / s.maxLife;
      const alpha = Math.sin(progress * Math.PI) * (1 - progress * 0.25);
      const radius = s.size * (1 - progress * 0.35);

      const rgb =
        s.tint === 0 ? `${p.r},${p.g},${p.b}` : s.tint === 2 ? `${sc.r},${sc.g},${sc.b}` : '255,250,240';

      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = `rgb(${rgb})`;

      ctx.beginPath();
      ctx.moveTo(s.x, s.y - radius * 1.9);
      ctx.quadraticCurveTo(s.x, s.y, s.x + radius * 1.9, s.y);
      ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + radius * 1.9);
      ctx.quadraticCurveTo(s.x, s.y, s.x - radius * 1.9, s.y);
      ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - radius * 1.9);
      ctx.fill();

      ctx.globalAlpha = alpha * 0.3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, radius * 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
