import { AppSettings, PRESET_PALETTES, WinterPalette } from '../config/settings';
import { AudioMetrics } from '../audio/AudioAnalyzer';
import { MouseState } from './SnowfallSystem';
import { Landscape, WIDTH, HEIGHT, SHORE } from './Landscape';
import { NightSky } from './NightSky';

const TAU = Math.PI * 2;
interface SleighSpark {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
}

// Positions of lamps, window panes and individual bulbs in the painting.
const WINDOWS = [
  [1084, 347, 76], [1203, 470, 68], [1329, 478, 94], [1407, 370, 49], [1442, 484, 45],
  [1026, 467, 46], [1124, 466, 45], [264, 506, 50], [551, 525, 36], [1525, 523, 35], [1747, 504, 54],
];
const BULBS = [
  [779, 266], [805, 279], [754, 284], [784, 293], [764, 317], [812, 313],
  [736, 338], [791, 338], [835, 352], [766, 360], [747, 377], [805, 380],
  [779, 392], [725, 405], [846, 404], [816, 419], [751, 434], [862, 439],
  [721, 450], [788, 455], [836, 463], [703, 482], [768, 477], [875, 485],
  [733, 496], [811, 501], [678, 516], [848, 518], [765, 526], [811, 540], [708, 546],
  [948, 401], [978, 373], [1019, 329], [1049, 299], [1106, 297], [1140, 327],
  [1185, 368], [1229, 411], [1196, 421], [1153, 428], [1110, 416], [1084, 406],
  [1032, 409], [998, 424], [964, 431], [927, 437], [963, 516], [1040, 508], [1199, 509],
];
const REFLECTIONS = [258, 544, 705, 742, 786, 812, 863, 1021, 1119, 1212, 1328, 1363, 1440, 1534, 1748];

function glowSprite(color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgb(' + color + ')');
  glow.addColorStop(0.3, 'rgba(' + color + ',0.53)');
  glow.addColorStop(0.65, 'rgba(' + color + ',0.13)');
  glow.addColorStop(1, 'rgba(' + color + ',0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

export class WinterSceneRenderer {
  private readonly landscape = new Landscape();
  private readonly sky = new NightSky();
  private readonly gold = glowSprite('255,154,46');
  private readonly white = glowSprite('255,250,212');
  private readonly glowPosition = { x: 0, y: 0 };
  private primary?: AppSettings['primaryColor'];
  private secondary?: AppSettings['secondaryColor'];
  private palette?: WinterPalette;
  private lights: HTMLCanvasElement[] = [];
  private smoke!: HTMLCanvasElement;
  private background?: CanvasGradient;
  private virtualW = 0;
  private virtualH = 0;
  private scale = 1;
  private originX = 0;
  private originY = 0;
  private moonY = 0;

  private readonly sleighSparks: SleighSpark[] = [];
  private sleighSparkCursor = 0;
  private time = 0;
  private parallaxX = 0;
  private parallaxY = 0;
  private audioSmooth = 0;
  private sleighActive = false;
  private sleighProgress = 0;
  private sleighDirection = 1;
  private sleighCooldown = 14;
  private sleighSparkTimer = 0;

  constructor() {
    for (let i = 0; i < 42; i++) {
      this.sleighSparks.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        age: 0,
        maxAge: 1,
      });
    }
  }

  public get shorelineY(): number {
    return (this.originY + SHORE) * this.scale;
  }

  public get cabinGlow() {
    this.glowPosition.x = (this.originX + 1190) * this.scale;
    this.glowPosition.y = (this.originY + 471) * this.scale;
    return this.glowPosition;
  }

  public update(dt: number, width: number, height: number, settings: AppSettings,
    audio: AudioMetrics, mouse: MouseState): void {
    this.time += dt;
    const interactive = settings.mouseInteraction && mouse.active;
    const targetX = interactive ? mouse.x / width - 0.5 : 0;
    const targetY = interactive ? mouse.y / height - 0.5 : 0;
    const smooth = 1 - Math.exp(-dt * 2.4);
    this.parallaxX += (targetX - this.parallaxX) * smooth;
    this.parallaxY += (targetY - this.parallaxY) * smooth;

    // Preserve both focal points on tall screens and limit cropping on wide ones.
    const aspect = width / height;
    const h = Math.max(700, 1000 / aspect, Math.min(910, WIDTH / aspect));
    const w = h * aspect;
    const palette = PRESET_PALETTES[settings.themePreset];
    this.virtualW = w;
    if (this.virtualH !== h || this.palette !== palette) {
      this.virtualH = h;
      this.palette = palette;
      this.smoke = glowSprite(palette.mist);
      this.background = undefined;
    }
    this.scale = height / h;
    const focus = Math.min(94, Math.max(0, (WIDTH - w) * 0.21));
    this.originX = (w - WIDTH) / 2 - focus - this.parallaxX * 18;
    this.originY = (h - HEIGHT) * 0.78 - this.parallaxY * 10;
    this.moonY = (this.originY + 175) * 0.46;

    const p = settings.primaryColor;
    const s = settings.secondaryColor;
    if (this.primary !== p || this.secondary !== s) {
      this.primary = p;
      this.secondary = s;
      this.lights = [glowSprite([p.r, p.g, p.b].join(',')), glowSprite([s.r, s.g, s.b].join(',')), this.gold];
    }
    const targetAudio = settings.audioReactive && audio.hasAudio ? audio.overall : 0;
    this.audioSmooth += (targetAudio - this.audioSmooth) * (1 - Math.exp(-dt * 4));
    this.updateSleigh(dt, settings.showSleigh);
  }

  public render(ctx: CanvasRenderingContext2D, settings: AppSettings): void {
    const w = this.virtualW;
    const h = this.virtualH;
    const palette = PRESET_PALETTES[settings.themePreset];
    if (!this.background) {
      const top = Math.max(1, (h - HEIGHT) * 0.78 - 6);
      this.background = ctx.createLinearGradient(0, 0, 0, h);
      this.background.addColorStop(0, palette.skyTop);
      this.background.addColorStop(top / h, palette.skyMid);
      this.background.addColorStop((top + SHORE) / h, palette.iceBottom);
    }
    ctx.save();
    ctx.scale(this.scale, this.scale);
    ctx.fillStyle = this.background;
    ctx.fillRect(0, 0, w, h);
    const ready = this.landscape.draw(ctx, this.originX, this.originY, settings.themePreset, w, h);
    const skyWidth = Math.min(w, WIDTH - 140);
    ctx.save();
    ctx.translate((w - skyWidth) / 2, 0);
    this.sky.draw(ctx, palette, skyWidth, this.originY + 186,
      skyWidth * 0.23 - this.parallaxX * 4, this.moonY, this.time, settings.showAurora, this.audioSmooth);
    ctx.restore();
    if (settings.showSleigh) this.renderSleigh(ctx, settings);
    if (ready) {
      ctx.translate(this.originX, this.originY);
      this.renderSmoke(ctx, settings.windStrength);
      ctx.globalCompositeOperation = 'lighter';
      this.renderLights(ctx, settings.twinkleSpeed);
      this.renderReflections(ctx);
    }
    ctx.restore();
  }

  private renderSmoke(ctx: CanvasRenderingContext2D, wind: number) {
    for (let i = 0; i < 36; i++) {
      const age = (this.time / 6 + i / 36) % 1;
      const curl = Math.sin(age * 10 - this.time * 1.16) * age * 21;
      const x = 1301 + curl + (wind * 115 + 28) * age ** 1.4;
      const y = 217 - age * 184;
      const radius = 12 + age * 44;
      ctx.globalAlpha = (1 - age) * 0.25;
      ctx.drawImage(this.smoke, x - radius, y - radius, radius * 2, radius * 2);
    }
  }

  private renderLights(ctx: CanvasRenderingContext2D, twinkle: number) {
    const time = this.time * twinkle;
    const energy = this.audioSmooth;
    for (let i = 0; i < WINDOWS.length; i++) {
      const [x, y, radius] = WINDOWS[i];
      ctx.globalAlpha = 0.12 + Math.sin(this.time * 3 + i) * 0.045 +
        Math.sin(this.time * 6.1 + i * 4) * 0.025 + energy * 0.24;
      ctx.drawImage(this.lights[0], x - radius, y - radius, radius * 2, radius * 2);
    }

    ctx.fillStyle = '#fff3bb';
    for (let i = 0; i < BULBS.length; i++) {
      const [x, y] = BULBS[i];
      const pulse = (0.5 + 0.5 * Math.cos(time * (1.7 + i % 7 * 0.23) + i * 2.39)) ** 4;
      const radius = 8 + 9 * pulse + energy * 7;
      ctx.globalAlpha = 0.12 + pulse * 0.57 + energy * 0.28;
      ctx.drawImage(this.lights[i % 3], x - radius, y - radius, radius * 2, radius * 2);
      if (pulse > 0.55) {
        ctx.globalAlpha = (pulse - 0.55) * 1.6;
        ctx.fillRect(x - 4, y - 0.45, 8, 0.9);
        ctx.fillRect(x - 0.45, y - 5, 0.9, 10);
      }
    }

    const shine = 0.48 + Math.sin(time * 1.6) * 0.13 + energy * 0.34;
    ctx.globalAlpha = shine;
    ctx.drawImage(this.gold, 727, 163, 112, 112);
    ctx.drawImage(this.white, 780, 164, 6, 110);
    ctx.drawImage(this.white, 744, 217, 78, 4);
  }

  private renderReflections(ctx: CanvasRenderingContext2D) {
    for (const x of REFLECTIONS) {
      for (let i = 0; i < 9; i++) {
        const phase = x * 0.33 + i * 14.7;
        const wave = Math.sin(this.time * 1.6 + phase);
        const y = SHORE + 10 + i * 14 + 6 * Math.sin(phase);
        const half = 9 + 8 * Math.cos(phase) + 4 * (1 + wave);
        ctx.globalAlpha = (0.17 + this.audioSmooth * 0.16) * (1 + wave) * (1 - i / 10);
        ctx.drawImage(this.white, x + 7 * wave - half, y, half * 2, 2.4);
      }
    }
  }

  private updateSleigh(dt: number, enabled: boolean): void {
    if (!enabled) {
      this.sleighActive = false;
      return;
    }

    if (this.sleighActive) {
      this.sleighProgress += dt / 15.5;
      this.sleighSparkTimer += dt;
      if (this.sleighSparkTimer > 0.055) {
        this.sleighSparkTimer = 0;
        const pos = this.getSleighPosition();
        const sp = this.sleighSparks[this.sleighSparkCursor];
        this.sleighSparkCursor = (this.sleighSparkCursor + 1) % this.sleighSparks.length;
        sp.active = true;
        sp.x = pos.x - this.sleighDirection * 36 + (Math.random() - 0.5) * 8;
        sp.y = pos.y + 4 + (Math.random() - 0.5) * 6;
        sp.vx = -this.sleighDirection * (12 + Math.random() * 18);
        sp.vy = 10 + Math.random() * 14;
        sp.age = 0;
        sp.maxAge = 0.9 + Math.random() * 0.7;
      }
      if (this.sleighProgress >= 1.12) {
        this.sleighActive = false;
        this.sleighCooldown = 30 + Math.random() * 22;
      }
    } else {
      this.sleighCooldown -= dt;
      if (this.sleighCooldown <= 0) {
        this.sleighActive = true;
        this.sleighProgress = -0.12;
        this.sleighDirection = Math.random() < 0.72 ? 1 : -1;
      }
    }

    for (let i = 0; i < this.sleighSparks.length; i++) {
      const sp = this.sleighSparks[i];
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        sp.active = false;
        continue;
      }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
    }
  }

  private getSleighPosition(): { x: number; y: number } {
    const t = this.sleighDirection === 1 ? this.sleighProgress : 1 - this.sleighProgress;
    const x = t * this.virtualW;
    const arcY = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * Math.min(76, this.moonY * 0.62);
    const baseY = this.moonY + Math.min(42, this.moonY * 0.4);
    return { x, y: baseY - arcY };
  }

  private renderSleigh(ctx: CanvasRenderingContext2D, settings: AppSettings): void {
    const p = settings.primaryColor;

    // Shimmering stardust trail behind the sleigh
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.sleighSparks.length; i++) {
      const sp = this.sleighSparks[i];
      if (!sp.active) continue;
      const alpha = (1 - sp.age / sp.maxAge) * 0.75;
      ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},${alpha})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 1.8 * (1 - sp.age / sp.maxAge) + 0.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    if (!this.sleighActive) return;

    const pos = this.getSleighPosition();
    const bob = Math.sin(this.time * 4.5) * 2.5;

    ctx.save();
    ctx.translate(pos.x, pos.y + bob);
    ctx.scale(this.sleighDirection * 0.72, 0.72);
    ctx.fillStyle = 'rgba(12, 18, 34, 0.88)';
    ctx.strokeStyle = 'rgba(220, 234, 255, 0.35)';
    ctx.lineWidth = 1.2;

    // Curved Santa sleigh runner & body
    ctx.beginPath();
    ctx.moveTo(-48, 8);
    ctx.quadraticCurveTo(-24, 10, -4, 4);
    ctx.lineTo(-10, -8);
    ctx.quadraticCurveTo(-28, -2, -46, -12);
    ctx.quadraticCurveTo(-50, 0, -48, 8);
    ctx.fill();

    // Runner rail
    ctx.beginPath();
    ctx.moveTo(-50, 12);
    ctx.quadraticCurveTo(-24, 14, 2, 8);
    ctx.stroke();

    // Santa & gift sack silhouette
    ctx.beginPath();
    ctx.arc(-28, -11, 6, 0, TAU); // sack
    ctx.arc(-18, -13, 4.5, 0, TAU); // Santa torso/head
    ctx.fill();

    // Reins connecting sleigh to 4 galloping reindeer
    ctx.beginPath();
    ctx.moveTo(-14, -10);
    ctx.quadraticCurveTo(22, -4, 68, -6);
    ctx.stroke();

    for (let r = 0; r < 4; r++) {
      const rx = 14 + r * 18;
      const gallop = Math.sin(this.time * 9 + r * 1.4) * 2.4;
      ctx.save();
      ctx.translate(rx, gallop);
      // Deer torso
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.5, 3, -0.15, 0, TAU);
      ctx.fill();
      // Neck & head
      ctx.beginPath();
      ctx.moveTo(4, -2);
      ctx.lineTo(8, -7);
      ctx.lineTo(11, -6);
      ctx.lineTo(7, -1);
      ctx.closePath();
      ctx.fill();
      // Leaping legs
      ctx.strokeStyle = 'rgba(12, 18, 34, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, 2);
      ctx.lineTo(-7, 7);
      ctx.moveTo(4, 1);
      ctx.lineTo(8, 6);
      ctx.stroke();
      ctx.restore();
    }

    // Rudolph's faint glowing crimson nose at the front!
    const leadGallop = Math.sin(this.time * 9 + 3 * 1.4) * 2.4;
    ctx.globalCompositeOperation = 'lighter';
    const noseGlow = ctx.createRadialGradient(80, -6 + leadGallop, 0, 80, -6 + leadGallop, 7);
    noseGlow.addColorStop(0, 'rgba(255, 85, 85, 0.95)');
    noseGlow.addColorStop(1, 'rgba(255, 45, 45, 0)');
    ctx.fillStyle = noseGlow;
    ctx.beginPath();
    ctx.arc(80, -6 + leadGallop, 7, 0, TAU);
    ctx.fill();

    ctx.restore();
  }
}
