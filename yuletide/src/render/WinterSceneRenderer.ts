import { AppSettings, PRESET_PALETTES, WinterPalette } from '../config/settings';
import { AudioMetrics } from '../audio/AudioAnalyzer';
import { MouseState } from './SnowfallSystem';

const TAU = Math.PI * 2;

function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '255,220,160';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

interface Star {
  x: number;
  y: number;
  radius: number;
  phase: number;
  speed: number;
  bright: boolean;
  warm: boolean;
}

interface FairyLight {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
  colorSlot: number; // 0 = primary, 1 = secondary, 2 = third, 3 = warm white
  group: 'tree' | 'cabin' | 'lantern';
}

interface SmokePuff {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  radius: number;
  driftPhase: number;
}

interface SleighSpark {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
}

interface GlowAnchor {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/**
 * Static winter architecture, mountains, snowbanks and trees are cached into
 * bounded offscreen layers whenever viewport size or palette changes. Only
 * stars, aurora, chimney smoke, fairy lights, reflections and Santa's sleigh
 * animate in the live pass.
 */
export class WinterSceneRenderer {
  private readonly skyCanvas = document.createElement('canvas');
  private readonly midCanvas = document.createElement('canvas');
  private readonly fgCanvas = document.createElement('canvas');

  private cacheKey = '';
  private virtualW = 1920;
  private virtualH = 1080;
  private shoreY = 778;
  private moonX = 460;
  private moonY = 210;
  private focalX = 1094;
  private cabinX = 1185;
  private cabinBaseY = 736;
  private treeX = 935;
  private treeBaseY = 742;
  private starX = 935;
  private starY = 462;
  private chimneyX = 1272;
  private chimneyY = 540;

  private stars: Star[] = [];
  private lights: FairyLight[] = [];
  private windowAnchors: GlowAnchor[] = [];
  private villageLights: { x: number; y: number; phase: number }[] = [];

  private readonly smokePuffs: SmokePuff[] = [];
  private readonly sleighSparks: SleighSpark[] = [];
  private readonly auroraTopY = new Float32Array(65);
  private readonly auroraBotY = new Float32Array(65);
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
    for (let i = 0; i < 20; i++) {
      this.smokePuffs.push({
        x: 0,
        y: 0,
        age: i * 0.28,
        maxAge: 5.2 + (i % 4) * 0.45,
        radius: 9 + (i % 3) * 3,
        driftPhase: i * 1.1,
      });
    }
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

  public getShorelineScreenY(viewHeight: number): number {
    return (this.shoreY / this.virtualH) * viewHeight;
  }

  public getCabinGlowScreenPos(viewWidth: number, viewHeight: number): { x: number; y: number } {
    return {
      x: (this.cabinX / this.virtualW) * viewWidth,
      y: ((this.cabinBaseY - 70) / this.virtualH) * viewHeight,
    };
  }

  public update(
    dt: number,
    viewWidth: number,
    viewHeight: number,
    settings: AppSettings,
    audio: AudioMetrics,
    mouse: MouseState
  ): void {
    this.time += dt;
    const p = settings.primaryColor;
    const s = settings.secondaryColor;
    const nextKey = `${viewWidth}:${viewHeight}:${settings.themePreset}:${p.r},${p.g},${p.b}:${s.r},${s.g},${s.b}`;
    if (nextKey !== this.cacheKey) {
      this.cacheKey = nextKey;
      this.rebuildLayers(viewWidth, viewHeight, settings);
    }

    const targetX = settings.mouseInteraction && mouse.active ? mouse.x / Math.max(1, viewWidth) - 0.5 : 0;
    const targetY = settings.mouseInteraction && mouse.active ? mouse.y / Math.max(1, viewHeight) - 0.5 : 0;
    const smooth = 1 - Math.exp(-dt * 2.4);
    this.parallaxX += (targetX - this.parallaxX) * smooth;
    this.parallaxY += (targetY - this.parallaxY) * smooth;

    const targetAudio = settings.audioReactive && audio.hasAudio ? audio.overall : 0;
    this.audioSmooth += (targetAudio - this.audioSmooth) * (1 - Math.exp(-dt * 4));

    this.updateSmoke(dt, settings.windStrength);
    this.updateSleigh(dt, settings.showSleigh);
  }

  private updateSmoke(dt: number, windStrength: number): void {
    const windDrift = windStrength * 28 + 10;
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const puff = this.smokePuffs[i];
      puff.age += dt;
      if (puff.age >= puff.maxAge) {
        puff.age = 0;
        puff.x = this.chimneyX + (Math.random() - 0.5) * 4;
        puff.y = this.chimneyY - 2;
        puff.maxAge = 4.6 + Math.random() * 1.8;
        puff.radius = 7 + Math.random() * 4;
      } else {
        const progress = puff.age / puff.maxAge;
        const sway = Math.sin(this.time * 1.15 + puff.driftPhase + progress * 3.5) * (8 + progress * 14);
        puff.x += (windDrift * (0.45 + progress * 1.2) + sway * 0.45) * dt;
        puff.y -= (24 + (1 - progress) * 14) * dt;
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
    const arcY = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * 76;
    const baseY = this.moonY + 42;
    return { x, y: baseY - arcY };
  }

  private rebuildLayers(viewWidth: number, viewHeight: number, settings: AppSettings): void {
    const aspect = viewWidth / Math.max(1, viewHeight);
    if (aspect >= 1) {
      this.virtualH = 1080;
      this.virtualW = Math.max(1080, aspect * 1080);
    } else {
      this.virtualW = 1080;
      this.virtualH = Math.max(1080, 1080 / aspect);
    }

    const w = this.virtualW;
    const h = this.virtualH;
    this.shoreY = h * 0.72;
    this.focalX = aspect >= 1.3 ? w * 0.57 : w * 0.5;
    this.moonX = aspect >= 1.3 ? w * 0.23 : w * 0.25;
    this.moonY = aspect >= 1 ? h * 0.21 : h * 0.16;

    this.cabinX = this.focalX + 92;
    this.cabinBaseY = this.shoreY - 40;
    this.treeX = this.focalX - 150;
    this.treeBaseY = this.shoreY - 34;

    // Bound offscreen canvas memory across 4K and 32:9 displays.
    const maxDim = Math.max(w, h);
    const scale = Math.min(1.2, 2400 / maxDim);
    const cw = Math.max(1, Math.ceil(w * scale));
    const ch = Math.max(1, Math.ceil(h * scale));

    for (const canvas of [this.skyCanvas, this.midCanvas, this.fgCanvas]) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const skyCtx = this.skyCanvas.getContext('2d');
    const midCtx = this.midCanvas.getContext('2d');
    const fgCtx = this.fgCanvas.getContext('2d');
    if (!skyCtx || !midCtx || !fgCtx) return;

    skyCtx.setTransform(scale, 0, 0, scale, 0, 0);
    midCtx.setTransform(scale, 0, 0, scale, 0, 0);
    fgCtx.setTransform(scale, 0, 0, scale, 0, 0);

    const palette = PRESET_PALETTES[settings.themePreset];
    this.stars = [];
    this.lights = [];
    this.windowAnchors = [];
    this.villageLights = [];

    this.paintSkyAndMountains(skyCtx, w, h, palette);
    this.paintMidground(midCtx, w, h, aspect, palette, settings);
    this.paintForeground(fgCtx, w, h, palette);

    // Re-seed smoke puffs cleanly to new chimney coordinates
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const puff = this.smokePuffs[i];
      const frac = i / this.smokePuffs.length;
      puff.age = frac * puff.maxAge;
      puff.x = this.chimneyX + frac * (settings.windStrength * 60 + 24);
      puff.y = this.chimneyY - frac * 145;
    }
  }

  private paintSkyAndMountains(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    palette: WinterPalette
  ): void {
    const rand = seeded(251225);

    // Twilight-to-midnight winter sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.shoreY);
    skyGrad.addColorStop(0, palette.skyTop);
    skyGrad.addColorStop(0.46, palette.skyMid);
    skyGrad.addColorStop(0.86, palette.skyHorizon);
    skyGrad.addColorStop(1, palette.mountainFar);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle atmospheric horizon glow
    this.paintEllipseGlow(ctx, this.focalX, this.shoreY - 40, w * 0.48, h * 0.28, palette.mist, 0.16);

    // Generate twinkling stars above mountain silhouettes
    const starCount = Math.min(220, Math.round((w / 1920) * 145));
    for (let i = 0; i < starCount; i++) {
      const sx = rand() * w;
      const sy = rand() * (this.shoreY * 0.66);
      const dxMoon = sx - this.moonX;
      const dyMoon = sy - this.moonY;
      if (dxMoon * dxMoon + dyMoon * dyMoon < 58 * 58) continue;

      this.stars.push({
        x: sx,
        y: sy,
        radius: 0.7 + Math.pow(rand(), 2.2) * 2.1,
        phase: rand() * TAU,
        speed: 0.8 + rand() * 2.2,
        bright: rand() > 0.86,
        warm: rand() > 0.65,
      });
    }

    // Winter Moon with multi-layered lunar halo
    const moonR = 38;
    this.paintEllipseGlow(ctx, this.moonX, this.moonY, moonR * 6.5, moonR * 6.5, palette.moonHalo, 0.14);
    this.paintEllipseGlow(ctx, this.moonX, this.moonY, moonR * 2.6, moonR * 2.6, palette.moonHalo, 0.24);

    ctx.save();
    ctx.beginPath();
    ctx.arc(this.moonX, this.moonY, moonR, 0, TAU);
    ctx.fillStyle = palette.moonColor;
    ctx.fill();
    ctx.clip();

    // Subtle moon craters / mare shading for storybook craft
    const craters = [
      { ox: -11, oy: -8, r: 12, a: 0.08 },
      { ox: 12, oy: -4, r: 9, a: 0.06 },
      { ox: -4, oy: 12, r: 14, a: 0.07 },
      { ox: 15, oy: 11, r: 7, a: 0.06 },
      { ox: -16, oy: 8, r: 6, a: 0.05 },
    ];
    for (const c of craters) {
      ctx.fillStyle = `rgba(110, 130, 165, ${c.a})`;
      ctx.beginPath();
      ctx.arc(this.moonX + c.ox, this.moonY + c.oy, c.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Far snow-capped Alpine peaks
    this.paintMountainRange(
      ctx,
      w,
      this.shoreY - 125,
      195,
      palette.mountainFar,
      palette.mountainSnow,
      0.34,
      seeded(91042)
    );

    // Valley mist layer between far and near mountains
    const mistGrad = ctx.createLinearGradient(0, this.shoreY - 210, 0, this.shoreY - 50);
    mistGrad.addColorStop(0, `rgba(${palette.mist}, 0)`);
    mistGrad.addColorStop(0.55, `rgba(${palette.mist}, 0.15)`);
    mistGrad.addColorStop(1, `rgba(${palette.mist}, 0)`);
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, this.shoreY - 210, w, 160);

    // Nearer dramatic Alpine ridge
    this.paintMountainRange(
      ctx,
      w,
      this.shoreY - 75,
      145,
      palette.mountainNear,
      palette.mountainSnow,
      0.46,
      seeded(48219)
    );
  }

  private paintMountainRange(
    ctx: CanvasRenderingContext2D,
    w: number,
    baseY: number,
    maxHeight: number,
    bodyColor: string,
    snowColor: string,
    snowAlpha: number,
    rand: () => number
  ): void {
    const step = 130;
    const peaks: { x: number; y: number }[] = [];
    for (let x = -step; x <= w + step * 2; x += step) {
      const jitterX = x + (rand() - 0.5) * step * 0.55;
      // Keep peaks slightly lower right behind the moon so it stays clear
      const moonDist = Math.abs(jitterX - this.moonX);
      const moonClearance = moonDist < 220 ? 0.55 + (moonDist / 220) * 0.45 : 1;
      const peakH = (0.28 + rand() * 0.72) * maxHeight * moonClearance;
      peaks.push({ x: jitterX, y: baseY - peakH });
    }

    // Mountain silhouette body
    ctx.beginPath();
    ctx.moveTo(-step, this.shoreY + 20);
    for (const pt of peaks) {
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.lineTo(w + step * 2, this.shoreY + 20);
    ctx.closePath();
    ctx.fillStyle = bodyColor;
    ctx.fill();

    // Moonlit snow facets on left-facing alpine slopes
    ctx.save();
    ctx.globalAlpha = snowAlpha;
    ctx.fillStyle = snowColor;
    for (let i = 1; i < peaks.length - 1; i++) {
      const prev = peaks[i - 1];
      const curr = peaks[i];
      const next = peaks[i + 1];
      if (curr.y < prev.y && curr.y < next.y) {
        const ridgeMidX = curr.x - (curr.x - prev.x) * 0.58;
        const ridgeMidY = curr.y + (prev.y - curr.y) * 0.55;
        const spineX = curr.x + (next.x - curr.x) * 0.14;
        const spineY = curr.y + (baseY - curr.y) * 0.65;
        ctx.beginPath();
        ctx.moveTo(curr.x, curr.y);
        ctx.lineTo(ridgeMidX, ridgeMidY);
        ctx.lineTo(curr.x - (curr.x - prev.x) * 0.24, ridgeMidY + 26);
        ctx.lineTo(spineX, spineY);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private paintMidground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    aspect: number,
    palette: WinterPalette,
    settings: AppSettings
  ): void {
    const rand = seeded(122526);

    // 1. Frozen Alpine Pond Base (from shoreY down to bottom)
    const iceGrad = ctx.createLinearGradient(0, this.shoreY, 0, h);
    iceGrad.addColorStop(0, palette.iceTop);
    iceGrad.addColorStop(0.55, palette.iceBottom);
    iceGrad.addColorStop(1, '#03060d');
    ctx.fillStyle = iceGrad;
    ctx.fillRect(0, this.shoreY - 6, w, h - this.shoreY + 6);

    // Subtle organic glassy ice highlights & faint frost cracks
    ctx.save();
    this.paintEllipseGlow(
      ctx,
      this.focalX,
      this.shoreY + (h - this.shoreY) * 0.32,
      w * 0.36,
      (h - this.shoreY) * 0.28,
      palette.mist,
      0.08
    );
    this.paintEllipseGlow(
      ctx,
      this.moonX,
      this.shoreY + (h - this.shoreY) * 0.4,
      w * 0.18,
      (h - this.shoreY) * 0.34,
      palette.moonHalo,
      0.07
    );

    ctx.strokeStyle = 'rgba(210, 232, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const cx = rand() * w;
      const cy = this.shoreY + 40 + rand() * (h - this.shoreY - 70);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + (rand() - 0.5) * 140, cy + 8 + rand() * 20);
      ctx.lineTo(cx + (rand() - 0.5) * 210, cy + 16 + rand() * 32);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Far snowy forest ridge along the horizon
    const farGroundGrad = ctx.createLinearGradient(0, this.shoreY - 120, 0, this.shoreY + 6);
    farGroundGrad.addColorStop(0, palette.forestFar);
    farGroundGrad.addColorStop(1, palette.snowShadow);
    ctx.fillStyle = farGroundGrad;
    ctx.beginPath();
    ctx.moveTo(0, this.shoreY + 2);
    ctx.lineTo(0, this.shoreY - 46);
    ctx.quadraticCurveTo(w * 0.25, this.shoreY - 82, w * 0.5, this.shoreY - 56);
    ctx.quadraticCurveTo(w * 0.78, this.shoreY - 88, w, this.shoreY - 48);
    ctx.lineTo(w, this.shoreY + 2);
    ctx.closePath();
    ctx.fill();

    // Distant evergreen tree line
    for (let x = -20; x < w + 40; x += 26 + rand() * 22) {
      const treeH = 58 + rand() * 54;
      const baseY = this.shoreY - 42 - Math.sin((x / w) * Math.PI * 2.5) * 14;
      this.paintPineTree(ctx, x, baseY, treeH, palette.forestFar, palette.snowHighlight, 0.25);
    }

    // Optional distant hillside cottages on wide/ultrawide monitors
    if (aspect > 1.72) {
      this.paintDistantVillage(ctx, w * 0.19, this.shoreY - 56, palette);
    }
    if (aspect > 2.4) {
      this.paintDistantVillage(ctx, w * 0.85, this.shoreY - 54, palette);
    }

    // 3. Mid-depth pine forest framing left and right of the clearing
    for (let x = -30; x < w + 50; x += 48 + rand() * 38) {
      // Leave a cozy clearing around the focal cabin and Christmas tree
      const distFocal = Math.abs(x - this.focalX);
      if (distFocal < 290) continue;
      const treeH = 105 + rand() * 88;
      const baseY = this.shoreY - 24 + (rand() - 0.5) * 16;
      this.paintPineTree(ctx, x, baseY, treeH, palette.forestMid, palette.snowHighlight, 0.45);
    }

    // Soft pines tucked right behind the cabin & tree for cozy depth
    this.paintPineTree(ctx, this.treeX - 115, this.shoreY - 36, 158, palette.forestMid, palette.snowHighlight, 0.42);
    this.paintPineTree(ctx, this.treeX - 58, this.shoreY - 42, 134, palette.forestMid, palette.snowHighlight, 0.36);
    this.paintPineTree(ctx, this.cabinX + 165, this.shoreY - 34, 174, palette.forestMid, palette.snowHighlight, 0.45);
    this.paintPineTree(ctx, this.cabinX + 228, this.shoreY - 28, 146, palette.forestNear, palette.snowHighlight, 0.5);

    // 4. Rolling snowbanks sloping into the frozen shoreline
    this.paintSnowbanks(ctx, w, palette);

    // 5. Warm golden light spill on the snow before the cabin & tree
    const pRgb = `${settings.primaryColor.r},${settings.primaryColor.g},${settings.primaryColor.b}`;
    this.paintEllipseGlow(ctx, this.cabinX - 10, this.cabinBaseY + 12, 220, 52, pRgb, 0.24);
    this.paintEllipseGlow(ctx, this.treeX, this.treeBaseY + 6, 145, 42, pRgb, 0.2);

    // 6. Rustic snow-dusted fence posts & footpath to the pond
    this.paintFenceAndPath(ctx, palette);

    // 7. Cozy Timber Christmas Cabin
    this.paintCabin(ctx, this.cabinX, this.cabinBaseY, palette, settings);

    // 8. Grand Decorated Outdoor Christmas Tree & Presents
    this.paintChristmasTree(ctx, this.treeX, this.treeBaseY, palette, settings);

    // 9. Near foreground snow-laden framing pines on far outer flanks
    const leftFlankX = Math.max(42, this.focalX - w * 0.43);
    const rightFlankX = Math.min(w - 42, this.focalX + w * 0.43);
    this.paintPineTree(ctx, leftFlankX, this.shoreY + 16, 215, palette.forestNear, palette.snowHighlight, 0.56);
    this.paintPineTree(ctx, leftFlankX + 86, this.shoreY + 6, 165, palette.forestNear, palette.snowHighlight, 0.48);
    this.paintPineTree(ctx, rightFlankX, this.shoreY + 18, 225, palette.forestNear, palette.snowHighlight, 0.56);
    this.paintPineTree(ctx, rightFlankX - 88, this.shoreY + 8, 172, palette.forestNear, palette.snowHighlight, 0.48);
  }

  private paintSnowbanks(ctx: CanvasRenderingContext2D, w: number, palette: WinterPalette): void {
    // Main snowy knoll supporting the cabin and tree
    const snowGrad = ctx.createLinearGradient(0, this.shoreY - 72, 0, this.shoreY + 28);
    snowGrad.addColorStop(0, palette.snowHighlight);
    snowGrad.addColorStop(0.55, palette.snowShadow);
    snowGrad.addColorStop(1, palette.forestNear);

    ctx.beginPath();
    ctx.moveTo(0, this.shoreY + 12);
    ctx.lineTo(0, this.shoreY - 26);
    ctx.bezierCurveTo(
      w * 0.22,
      this.shoreY - 58,
      this.focalX - 320,
      this.shoreY - 12,
      this.focalX - 240,
      this.shoreY - 42
    );
    ctx.bezierCurveTo(
      this.focalX - 80,
      this.shoreY - 78,
      this.focalX + 160,
      this.shoreY - 80,
      this.focalX + 340,
      this.shoreY - 38
    );
    ctx.bezierCurveTo(
      this.focalX + 520,
      this.shoreY - 10,
      w * 0.85,
      this.shoreY - 52,
      w,
      this.shoreY - 24
    );
    ctx.lineTo(w, this.shoreY + 14);
    ctx.closePath();
    ctx.fillStyle = snowGrad;
    ctx.fill();

    // Crisp moonlit rim along the snow crest
    ctx.save();
    ctx.strokeStyle = 'rgba(240, 248, 255, 0.36)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(this.focalX - 280, this.shoreY - 34);
    ctx.bezierCurveTo(
      this.focalX - 80,
      this.shoreY - 78,
      this.focalX + 160,
      this.shoreY - 80,
      this.focalX + 340,
      this.shoreY - 38
    );
    ctx.stroke();

    // Soft shoreline snow ledge meeting the frozen ice
    ctx.fillStyle = palette.snowShadow;
    ctx.beginPath();
    ctx.moveTo(0, this.shoreY + 4);
    ctx.quadraticCurveTo(this.focalX - 280, this.shoreY - 10, this.focalX, this.shoreY + 6);
    ctx.quadraticCurveTo(this.focalX + 260, this.shoreY + 20, w, this.shoreY + 2);
    ctx.lineTo(w, this.shoreY + 16);
    ctx.quadraticCurveTo(this.focalX + 260, this.shoreY + 32, this.focalX, this.shoreY + 14);
    ctx.quadraticCurveTo(this.focalX - 280, this.shoreY + 2, 0, this.shoreY + 18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private paintFenceAndPath(ctx: CanvasRenderingContext2D, palette: WinterPalette): void {
    // Gently curving snowy footpath from cabin door to pond edge
    ctx.save();
    ctx.fillStyle = 'rgba(25, 42, 68, 0.38)';
    ctx.beginPath();
    ctx.moveTo(this.cabinX - 18, this.cabinBaseY + 2);
    ctx.quadraticCurveTo(this.cabinX - 38, this.cabinBaseY + 28, this.cabinX - 75, this.shoreY + 4);
    ctx.lineTo(this.cabinX - 42, this.shoreY + 7);
    ctx.quadraticCurveTo(this.cabinX - 10, this.cabinBaseY + 26, this.cabinX + 10, this.cabinBaseY + 2);
    ctx.closePath();
    ctx.fill();

    // Rustic snow-capped fence posts along the ridge
    const postPositions = [
      { x: this.treeX - 105, y: this.shoreY - 18 },
      { x: this.treeX - 65, y: this.shoreY - 22 },
      { x: this.cabinX + 132, y: this.shoreY - 20 },
      { x: this.cabinX + 174, y: this.shoreY - 15 },
    ];

    ctx.strokeStyle = palette.cabinTimberDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(postPositions[0].x, postPositions[0].y - 12);
    ctx.lineTo(postPositions[1].x, postPositions[1].y - 12);
    ctx.moveTo(postPositions[2].x, postPositions[2].y - 12);
    ctx.lineTo(postPositions[3].x, postPositions[3].y - 12);
    ctx.stroke();

    for (let i = 0; i < postPositions.length; i++) {
      const pt = postPositions[i];
      ctx.fillStyle = palette.cabinTimberDark;
      ctx.fillRect(pt.x - 3, pt.y - 22, 6, 24);
      // Snow cap on post
      ctx.fillStyle = palette.cabinRoofSnow;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - 22, 4.2, Math.PI, 0);
      ctx.fill();

      // Warm lantern on the two inner fence posts
      if (i === 1 || i === 2) {
        this.lights.push({
          x: pt.x,
          y: pt.y - 28,
          size: 4.5,
          phase: i * 1.9,
          speed: 1.6,
          colorSlot: 0,
          group: 'lantern',
        });
      }
    }
    ctx.restore();
  }

  private paintDistantVillage(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    palette: WinterPalette
  ): void {
    ctx.save();
    // Tiny snowy chapel spire & cottage silhouettes
    const huts = [
      { ox: -48, w: 34, h: 20, roof: 14 },
      { ox: -6, w: 28, h: 24, roof: 30 }, // tiny alpine chapel spire
      { ox: 34, w: 38, h: 22, roof: 16 },
    ];
    for (const hut of huts) {
      const x = cx + hut.ox;
      ctx.fillStyle = palette.forestMid;
      ctx.fillRect(x - hut.w / 2, baseY - hut.h, hut.w, hut.h);
      ctx.beginPath();
      ctx.moveTo(x - hut.w / 2 - 4, baseY - hut.h);
      ctx.lineTo(x, baseY - hut.h - hut.roof);
      ctx.lineTo(x + hut.w / 2 + 4, baseY - hut.h);
      ctx.closePath();
      ctx.fill();

      // Snow rim on roof
      ctx.strokeStyle = palette.snowHighlight;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - hut.w / 2 - 3, baseY - hut.h);
      ctx.lineTo(x, baseY - hut.h - hut.roof);
      ctx.lineTo(x + hut.w / 2 + 3, baseY - hut.h);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Warm glowing distant window pinpoints
      const wx = x - 4;
      const wy = baseY - hut.h * 0.5;
      ctx.fillStyle = palette.windowGlow;
      ctx.fillRect(wx, wy, 4.5, 5.5);
      ctx.fillRect(wx + 8, wy, 4.5, 5.5);
      this.villageLights.push({ x: x, y: wy + 2, phase: cx * 0.01 + hut.ox });
    }
    ctx.restore();
  }

  private paintPineTree(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    height: number,
    bodyColor: string,
    snowColor: string,
    snowAlpha: number
  ): void {
    const tiers = Math.max(4, Math.min(7, Math.round(height / 32)));
    const maxW = height * 0.48;

    // Trunk
    ctx.fillStyle = '#070b12';
    ctx.fillRect(x - maxW * 0.07, baseY - height * 0.14, maxW * 0.14, height * 0.16);

    for (let i = 0; i < tiers; i++) {
      const t = i / tiers;
      const tierBottomY = baseY - height * (0.1 + t * 0.72);
      const tierTopY = tierBottomY - height * (0.34 - t * 0.08);
      const halfW = maxW * (1 - t * 0.72) * 0.5;

      // Full evergreen spruce bough
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.moveTo(x, tierTopY);
      ctx.quadraticCurveTo(x - halfW * 0.55, tierTopY + (tierBottomY - tierTopY) * 0.58, x - halfW, tierBottomY);
      ctx.quadraticCurveTo(x - halfW * 0.45, tierBottomY + 7, x, tierBottomY + 4);
      ctx.quadraticCurveTo(x + halfW * 0.45, tierBottomY + 7, x + halfW, tierBottomY);
      ctx.quadraticCurveTo(x + halfW * 0.55, tierTopY + (tierBottomY - tierTopY) * 0.58, x, tierTopY);
      ctx.closePath();
      ctx.fill();

      // Delicate moonlit snow rim dusted softly along the left-facing upper branch tips
      if (snowAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = snowAlpha * 0.55;
        ctx.fillStyle = snowColor;
        ctx.beginPath();
        ctx.moveTo(x, tierTopY);
        ctx.quadraticCurveTo(
          x - halfW * 0.52,
          tierTopY + (tierBottomY - tierTopY) * 0.54,
          x - halfW * 0.94,
          tierBottomY - 1
        );
        ctx.quadraticCurveTo(
          x - halfW * 0.45,
          tierTopY + (tierBottomY - tierTopY) * 0.62,
          x - halfW * 0.12,
          tierTopY + (tierBottomY - tierTopY) * 0.48
        );
        ctx.closePath();
        ctx.fill();

        // Soft snow pocket on the outer left tip
        ctx.globalAlpha = snowAlpha * 0.32;
        ctx.beginPath();
        ctx.ellipse(x - halfW * 0.62, tierBottomY - 4, halfW * 0.24, 3.2, -0.25, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private paintCabin(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    palette: WinterPalette,
    settings: AppSettings
  ): void {
    const wallW = 212;
    const wallH = 98;
    const roofPeakY = baseY - wallH - 92;
    const leftWall = cx - wallW * 0.5;
    const rightWall = cx + wallW * 0.5;
    const wallTop = baseY - wallH;

    // 1. Stone Chimney (behind roof snow)
    const chimW = 28;
    const chimX = cx + 56;
    const chimTopY = roofPeakY + 14;
    this.chimneyX = chimX + chimW * 0.5;
    this.chimneyY = chimTopY;

    ctx.fillStyle = '#2d2930';
    ctx.fillRect(chimX, chimTopY, chimW, 88);
    // Subtle stonework mortar lines
    ctx.fillStyle = 'rgba(200, 210, 225, 0.14)';
    for (let row = 0; row < 5; row++) {
      ctx.fillRect(chimX + 2 + (row % 2) * 8, chimTopY + 10 + row * 12, 11, 5);
    }
    // Chimney snow cap
    ctx.fillStyle = palette.cabinRoofSnow;
    ctx.beginPath();
    ctx.roundRect(chimX - 4, chimTopY - 4, chimW + 8, 9, 4);
    ctx.fill();

    // 2. Cabin Timber Walls & Stone Foundation
    ctx.fillStyle = '#232833';
    ctx.fillRect(leftWall - 3, baseY - 12, wallW + 6, 15);

    const wallGrad = ctx.createLinearGradient(leftWall, wallTop, rightWall, baseY);
    wallGrad.addColorStop(0, palette.cabinTimber);
    wallGrad.addColorStop(0.68, palette.cabinTimberDark);
    wallGrad.addColorStop(1, '#160b08');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(leftWall, wallTop, wallW, wallH - 10);

    // Gable triangle wall
    ctx.beginPath();
    ctx.moveTo(leftWall, wallTop + 2);
    ctx.lineTo(cx, roofPeakY + 14);
    ctx.lineTo(rightWall, wallTop + 2);
    ctx.closePath();
    ctx.fillStyle = palette.cabinTimber;
    ctx.fill();

    // Horizontal log-cabin plank shading
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.lineWidth = 1.6;
    for (let y = wallTop + 10; y < baseY - 12; y += 11) {
      ctx.beginPath();
      ctx.moveTo(leftWall, y);
      ctx.lineTo(rightWall, y);
      ctx.stroke();
    }

    // Corner log joints
    ctx.fillStyle = palette.cabinTimberDark;
    ctx.fillRect(leftWall - 4, wallTop, 8, wallH - 10);
    ctx.fillRect(rightWall - 4, wallTop, 8, wallH - 10);

    // 3. Glowing Multi-Pane Windows
    // Left large parlor window
    this.paintWindow(ctx, cx - 56, wallTop + 24, 52, 42, palette, 2, 2);
    // Right cozy window
    this.paintWindow(ctx, cx + 58, wallTop + 24, 38, 38, palette, 2, 2);
    // Upper gable attic window (warm round-topped chalet window)
    this.paintAtticWindow(ctx, cx, roofPeakY + 48, 28, 32, palette);

    // 4. Recessed Cabin Door & Festive Wreath
    const doorW = 36;
    const doorH = 62;
    const doorX = cx - doorW * 0.5;
    const doorY = baseY - doorH - 6;

    // Warm halo around doorway from porch lantern
    const pRgb = `${settings.primaryColor.r},${settings.primaryColor.g},${settings.primaryColor.b}`;
    this.paintEllipseGlow(ctx, cx, doorY + 18, 42, 48, pRgb, 0.22);

    ctx.fillStyle = '#2d150c';
    ctx.fillRect(doorX, doorY, doorW, doorH);
    ctx.strokeStyle = '#5a321f';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(doorX, doorY, doorW, doorH);

    // Tiny warm peep-pane at top of door
    ctx.fillStyle = palette.windowGlow;
    ctx.fillRect(doorX + 10, doorY + 9, 16, 12);

    // Pine Wreath with Crimson Bow on the door
    const wreathX = cx;
    const wreathY = doorY + 34;
    ctx.strokeStyle = '#1b5e36';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(wreathX, wreathY, 8.5, 0, TAU);
    ctx.stroke();
    // Red ribbon bow on wreath
    ctx.fillStyle = '#d9323c';
    ctx.beginPath();
    ctx.arc(wreathX, wreathY - 8.5, 3, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wreathX, wreathY - 8.5);
    ctx.lineTo(wreathX - 5, wreathY - 3.5);
    ctx.lineTo(wreathX - 1.5, wreathY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wreathX, wreathY - 8.5);
    ctx.lineTo(wreathX + 5, wreathY - 3.5);
    ctx.lineTo(wreathX + 1.5, wreathY - 4);
    ctx.closePath();
    ctx.fill();

    // Porch Lantern beside the door
    this.lights.push({
      x: doorX + doorW + 9,
      y: doorY + 14,
      size: 5.5,
      phase: 0.4,
      speed: 1.4,
      colorSlot: 0,
      group: 'lantern',
    });

    // Snow-dusted stone steps
    ctx.fillStyle = palette.snowHighlight;
    ctx.beginPath();
    ctx.roundRect(doorX - 8, baseY - 6, doorW + 16, 8, 4);
    ctx.fill();

    // 5. Steep Overhanging A-Frame Roof with Plush Snow Blanket
    const overhang = 28;
    const eaveLeftX = leftWall - overhang;
    const eaveRightX = rightWall + overhang;
    const eaveY = wallTop + 10;

    // Dark timber roof trim underside
    ctx.strokeStyle = '#1b0f0a';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(eaveLeftX, eaveY + 4);
    ctx.lineTo(cx, roofPeakY + 4);
    ctx.lineTo(eaveRightX, eaveY + 4);
    ctx.stroke();

    // Lush snow blanket resting on the roof slopes
    const roofSnowGrad = ctx.createLinearGradient(cx, roofPeakY - 12, cx, eaveY + 10);
    roofSnowGrad.addColorStop(0, '#f4f8ff');
    roofSnowGrad.addColorStop(0.55, palette.cabinRoofSnow);
    roofSnowGrad.addColorStop(1, palette.snowShadow);

    ctx.fillStyle = roofSnowGrad;
    ctx.beginPath();
    ctx.moveTo(eaveLeftX - 5, eaveY + 2);
    ctx.quadraticCurveTo(eaveLeftX - 8, eaveY - 10, cx - 10, roofPeakY - 10);
    ctx.quadraticCurveTo(cx, roofPeakY - 15, cx + 10, roofPeakY - 10);
    ctx.quadraticCurveTo(eaveRightX + 8, eaveY - 10, eaveRightX + 5, eaveY + 2);
    ctx.quadraticCurveTo(eaveRightX - 8, eaveY + 10, cx, roofPeakY + 8);
    ctx.quadraticCurveTo(eaveLeftX + 8, eaveY + 10, eaveLeftX - 5, eaveY + 2);
    ctx.closePath();
    ctx.fill();

    // Delicate crystal icicles hanging from eaves
    ctx.fillStyle = 'rgba(218, 240, 255, 0.72)';
    for (let i = 0; i < 16; i++) {
      const side = i < 8 ? -1 : 1;
      const t = (i % 8) / 7;
      const ix = cx + side * (16 + t * (wallW * 0.5 + overhang - 18));
      const iy = roofPeakY + 8 + t * (eaveY - roofPeakY - 4);
      const icicleH = 6 + ((i * 7) % 9);
      ctx.beginPath();
      ctx.moveTo(ix - 1.5, iy);
      ctx.lineTo(ix + 1.5, iy);
      ctx.lineTo(ix, iy + icicleH);
      ctx.closePath();
      ctx.fill();
    }

    // 6. Register Animated Eaves Fairy Lights along both roof slopes
    const bulbsPerSlope = 10;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 1; i <= bulbsPerSlope; i++) {
        const t = i / bulbsPerSlope;
        const bx = cx + side * t * (wallW * 0.5 + overhang - 4);
        const by = roofPeakY + 10 + t * (eaveY - roofPeakY - 2) + Math.sin(t * Math.PI * 5) * 2.5;
        this.lights.push({
          x: bx,
          y: by,
          size: 3.1,
          phase: i * 0.65 + (side > 0 ? 2.1 : 0),
          speed: 1.8 + (i % 3) * 0.45,
          colorSlot: i % 3 === 0 ? 1 : 0,
          group: 'cabin',
        });
      }
    }
  }

  private paintWindow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    w: number,
    h: number,
    palette: WinterPalette,
    cols: number,
    rows: number
  ): void {
    const x = cx - w * 0.5;
    const grad = ctx.createRadialGradient(cx, topY + h * 0.55, 2, cx, topY + h * 0.5, Math.max(w, h) * 0.78);
    grad.addColorStop(0, palette.windowCore);
    grad.addColorStop(0.58, palette.windowGlow);
    grad.addColorStop(1, '#d97222');

    ctx.fillStyle = grad;
    ctx.fillRect(x, topY, w, h);

    // Timber frame and muntin bars
    ctx.strokeStyle = palette.cabinTimberDark;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, topY, w, h);

    ctx.lineWidth = 2;
    for (let c = 1; c < cols; c++) {
      const gx = x + (w / cols) * c;
      ctx.beginPath();
      ctx.moveTo(gx, topY);
      ctx.lineTo(gx, topY + h);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const gy = topY + (h / rows) * r;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }

    // Snow piled on window sill
    ctx.fillStyle = palette.cabinRoofSnow;
    ctx.beginPath();
    ctx.roundRect(x - 4, topY + h - 2, w + 8, 6.5, 3);
    ctx.fill();

    this.windowAnchors.push({ x: cx, y: topY + h * 0.5, rx: w * 1.45, ry: h * 1.35 });
  }

  private paintAtticWindow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    w: number,
    h: number,
    palette: WinterPalette
  ): void {
    const r = w * 0.5;
    const grad = ctx.createRadialGradient(cx, topY + h * 0.5, 2, cx, topY + h * 0.5, h);
    grad.addColorStop(0, palette.windowCore);
    grad.addColorStop(0.65, palette.windowGlow);
    grad.addColorStop(1, '#c9681e');

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, topY + r, r, Math.PI, 0);
    ctx.lineTo(cx + r, topY + h);
    ctx.lineTo(cx - r, topY + h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = palette.cabinTimberDark;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Crossbar
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx, topY + h);
    ctx.moveTo(cx - r, topY + r + 3);
    ctx.lineTo(cx + r, topY + r + 3);
    ctx.stroke();
    ctx.restore();

    this.windowAnchors.push({ x: cx, y: topY + h * 0.5, rx: w * 1.5, ry: h * 1.4 });
  }

  private paintChristmasTree(
    ctx: CanvasRenderingContext2D,
    tx: number,
    baseY: number,
    palette: WinterPalette,
    settings: AppSettings
  ): void {
    const treeH = 268;
    const maxRadius = 92;
    const tiers = 7;

    // Ground shadow beneath the tree
    ctx.fillStyle = 'rgba(8, 16, 30, 0.42)';
    ctx.beginPath();
    ctx.ellipse(tx, baseY + 4, maxRadius * 0.82, 16, 0, 0, TAU);
    ctx.fill();

    // Trunk
    ctx.fillStyle = '#2d180e';
    ctx.fillRect(tx - 11, baseY - 28, 22, 30);

    // 7 lush spruce tiers from bottom to top
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const tierY = baseY - 24 - t * (treeH - 58);
      const halfW = maxRadius * (1 - t * 0.78);
      const tierPeakY = tierY - (58 - t * 22);

      // Deep evergreen body
      const boughGrad = ctx.createLinearGradient(tx - halfW, tierPeakY, tx + halfW, tierY);
      boughGrad.addColorStop(0, palette.treeFoliageLight);
      boughGrad.addColorStop(0.55, palette.treeFoliage);
      boughGrad.addColorStop(1, '#04140e');
      ctx.fillStyle = boughGrad;

      ctx.beginPath();
      ctx.moveTo(tx, tierPeakY);
      ctx.quadraticCurveTo(tx - halfW * 0.5, tierY - 12, tx - halfW, tierY);
      // Scalloped lower spruce needles
      const scallops = Math.max(3, 7 - Math.floor(t * 4));
      for (let s = 0; s < scallops; s++) {
        const sx0 = tx - halfW + (s / scallops) * halfW * 2;
        const sx1 = tx - halfW + ((s + 1) / scallops) * halfW * 2;
        const smid = (sx0 + sx1) * 0.5;
        ctx.quadraticCurveTo(smid, tierY + 11 - t * 3, sx1, tierY);
      }
      ctx.quadraticCurveTo(tx + halfW * 0.5, tierY - 12, tx, tierPeakY);
      ctx.closePath();
      ctx.fill();

      // Delicate moonlit snow tufts resting on outer branch tips
      ctx.save();
      ctx.fillStyle = palette.snowHighlight;
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.ellipse(tx - halfW * 0.78, tierY - 2, halfW * 0.22, 4.5, -0.22, 0, TAU);
      ctx.ellipse(tx + halfW * 0.76, tierY - 2, halfW * 0.19, 4, 0.22, 0, TAU);
      ctx.fill();
      ctx.restore();

      // Graceful golden garland swag draped across the bough
      if (i < tiers - 1) {
        ctx.save();
        ctx.strokeStyle = `rgba(${settings.primaryColor.r},${settings.primaryColor.g},${settings.primaryColor.b},0.42)`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tx - halfW * 0.74, tierY - 9);
        ctx.quadraticCurveTo(tx, tierY + 10, tx + halfW * 0.74, tierY - 9);
        ctx.stroke();
        ctx.restore();

        // Register fairy lights along this garland swag
        const bulbCount = Math.max(4, 9 - i);
        for (let b = 0; b < bulbCount; b++) {
          const u = (b + 0.5) / bulbCount;
          const bx = tx - halfW * 0.72 + u * halfW * 1.44;
          const sag = Math.sin(u * Math.PI) * 10;
          const by = tierY - 8 + sag + ((b % 2) - 0.5) * 4;
          this.lights.push({
            x: bx,
            y: by,
            size: 3.4 + (1 - t) * 1.1,
            phase: i * 1.3 + b * 0.9,
            speed: 1.5 + ((i + b) % 4) * 0.45,
            colorSlot: (i + b) % 4,
            group: 'tree',
          });
        }
      }
    }

    // Star topper anchor
    this.starX = tx;
    this.starY = baseY - treeH - 8;

    // Wrapped Christmas Presents nestled in the snow beneath the tree
    const gifts = [
      { ox: -38, oy: 2, w: 22, h: 17, box: '#c92e3a', ribbon: '#ffd26a' },
      { ox: -14, oy: 6, w: 26, h: 19, box: '#1f6f54', ribbon: '#ff525c' },
      { ox: 18, oy: 4, w: 20, h: 15, box: '#d99b2e', ribbon: '#fff2cc' },
      { ox: 38, oy: 1, w: 17, h: 14, box: '#2e5d9e', ribbon: '#ffd26a' },
    ];
    for (const g of gifts) {
      const gx = tx + g.ox - g.w * 0.5;
      const gy = baseY + g.oy - g.h;
      ctx.fillStyle = g.box;
      ctx.fillRect(gx, gy, g.w, g.h);
      ctx.fillStyle = g.ribbon;
      ctx.fillRect(tx + g.ox - 2, gy, 4, g.h);
      ctx.fillRect(gx, gy + g.h * 0.42, g.w, 3.2);
      // Tiny bow top
      ctx.beginPath();
      ctx.arc(tx + g.ox - 3, gy - 1.5, 2.6, 0, TAU);
      ctx.arc(tx + g.ox + 3, gy - 1.5, 2.6, 0, TAU);
      ctx.fill();
    }
  }

  private paintForeground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    _palette: WinterPalette
  ): void {
    // Soft cinematic winter vignette framing the glowing clearing
    ctx.save();
    const vig = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.36,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.82
    );
    vig.addColorStop(0, 'rgba(3, 7, 16, 0)');
    vig.addColorStop(0.76, 'rgba(3, 7, 16, 0.12)');
    vig.addColorStop(1, 'rgba(2, 5, 12, 0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private paintEllipseGlow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    rgb: string,
    alpha: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, `rgba(${rgb},${alpha})`);
    grad.addColorStop(0.42, `rgba(${rgb},${alpha * 0.36})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    settings: AppSettings,
    audio: AudioMetrics
  ): void {
    const palette = PRESET_PALETTES[settings.themePreset];
    const scaleX = viewWidth / this.virtualW;
    const scaleY = viewHeight / this.virtualH;
    const pxFar = -this.parallaxX * 12;
    const pyFar = -this.parallaxY * 6;
    const pxMid = -this.parallaxX * 26;
    const pyMid = -this.parallaxY * 10;

    // 1. Sky & Mountains (subtle far parallax with safe edge overscan)
    ctx.save();
    ctx.drawImage(
      this.skyCanvas,
      pxFar - 14,
      pyFar - 8,
      viewWidth + 28,
      viewHeight + 16
    );

    // 2. Live Sky Elements in virtual coordinates
    ctx.save();
    ctx.translate(pxFar, pyFar);
    ctx.scale(scaleX, scaleY);

    this.renderStars(ctx, audio, settings);
    if (settings.showAurora) {
      this.renderAurora(ctx, palette, audio, settings);
    }
    if (settings.showSleigh) {
      this.renderSleigh(ctx, settings);
    }
    ctx.restore();

    // 3. Cached Midground (Forest, Snowbanks, Cabin, Christmas Tree, Pond)
    ctx.save();
    ctx.drawImage(
      this.midCanvas,
      pxMid - 28,
      pyMid - 12,
      viewWidth + 56,
      viewHeight + 24
    );

    // 4. Live Midground Animations (Smoke, Window Flicker, Twinkling Lights, Ice Reflections)
    ctx.translate(pxMid, pyMid);
    ctx.scale(scaleX, scaleY);

    this.renderSmoke(ctx, palette);
    this.renderWindowFlicker(ctx, settings, audio);
    this.renderFairyLights(ctx, palette, settings, audio);
    this.renderStarTopper(ctx, settings, audio);
    this.renderIceReflections(ctx, palette, settings, audio);

    ctx.restore();
    ctx.restore();
  }

  public renderForeground(ctx: CanvasRenderingContext2D, viewWidth: number, viewHeight: number): void {
    ctx.drawImage(this.fgCanvas, 0, 0, viewWidth, viewHeight);
  }

  private renderStars(
    ctx: CanvasRenderingContext2D,
    audio: AudioMetrics,
    settings: AppSettings
  ): void {
    const trebleBoost = settings.audioReactive && audio.hasAudio ? audio.treble * 0.35 : 0;
    ctx.save();
    for (let i = 0; i < this.stars.length; i++) {
      const st = this.stars[i];
      const twinkle = 0.48 + 0.52 * Math.sin(this.time * st.speed + st.phase);
      const alpha = Math.min(1, twinkle * 0.85 + trebleBoost);
      ctx.fillStyle = st.warm
        ? `rgba(255, 240, 210, ${alpha})`
        : `rgba(220, 236, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.radius, 0, TAU);
      ctx.fill();

      if (st.bright && twinkle > 0.72) {
        const ray = st.radius * (3.2 + trebleBoost * 2.5);
        ctx.strokeStyle = `rgba(240, 248, 255, ${alpha * 0.45})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(st.x - ray, st.y);
        ctx.lineTo(st.x + ray, st.y);
        ctx.moveTo(st.x, st.y - ray);
        ctx.lineTo(st.x, st.y + ray);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private renderAurora(
    ctx: CanvasRenderingContext2D,
    palette: WinterPalette,
    audio: AudioMetrics,
    settings: AppSettings
  ): void {
    const energy = settings.audioReactive && audio.hasAudio ? audio.treble * 0.4 + audio.overall * 0.25 : 0;
    const w = this.virtualW;
    const baseY = this.virtualH * 0.27;
    const segments = 64;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Three silky, continuous flowing aurora curtains with smooth vertical gradient fades
    const ribbons = [
      { rgb: palette.auroraPrimary, yOff: 0, height: 155, alpha: 0.22 + energy * 0.14, speed: 0.24, freq: 3.8, phase: 0.4 },
      { rgb: palette.auroraSecondary, yOff: -28, height: 130, alpha: 0.15 + energy * 0.11, speed: 0.19, freq: 5.1, phase: 2.3 },
      { rgb: palette.auroraPrimary, yOff: 18, height: 95, alpha: 0.13 + energy * 0.1, speed: 0.32, freq: 6.4, phase: 4.1 },
    ];

    for (let r = 0; r < ribbons.length; r++) {
      const rb = ribbons[r];
      let minY = baseY;
      let maxY = baseY;

      for (let i = 0; i <= segments; i++) {
        const u = i / segments;
        const env = Math.pow(Math.sin(u * Math.PI), 0.75);
        const wave =
          Math.sin(u * rb.freq + this.time * rb.speed + rb.phase) * 42 +
          Math.cos(u * (rb.freq * 1.7) - this.time * (rb.speed * 0.72) + rb.phase) * 18;
        const by = baseY + rb.yOff + wave * env;
        const h = (rb.height + Math.sin(u * 9 + this.time * 0.4 + r) * 28 + energy * 45) * (0.2 + 0.8 * env);
        const ty = by - h;
        if (ty < minY) minY = ty;
        if (by > maxY) maxY = by;
        this.auroraTopY[i] = ty;
        this.auroraBotY[i] = by;
      }

      // Soft curtain polygon
      ctx.beginPath();
      ctx.moveTo(0, this.auroraBotY[0]);
      for (let i = 1; i <= segments; i++) {
        ctx.lineTo((i / segments) * w, this.auroraBotY[i]);
      }
      for (let i = segments; i >= 0; i--) {
        ctx.lineTo((i / segments) * w, this.auroraTopY[i]);
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, minY, 0, maxY + 14);
      grad.addColorStop(0, `rgba(${rb.rgb}, 0)`);
      grad.addColorStop(0.45, `rgba(${rb.rgb}, ${rb.alpha * 0.35})`);
      grad.addColorStop(0.8, `rgba(${rb.rgb}, ${rb.alpha})`);
      grad.addColorStop(0.94, `rgba(${rb.rgb}, ${rb.alpha * 0.45})`);
      grad.addColorStop(1, `rgba(${rb.rgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.fill();

      // Luminous shimmering lower edge of the aurora curtain
      ctx.beginPath();
      ctx.moveTo(0, this.auroraBotY[0]);
      for (let i = 1; i <= segments; i++) {
        ctx.lineTo((i / segments) * w, this.auroraBotY[i]);
      }
      const edgeGrad = ctx.createLinearGradient(0, 0, w, 0);
      edgeGrad.addColorStop(0, `rgba(${rb.rgb}, 0)`);
      edgeGrad.addColorStop(0.2, `rgba(${rb.rgb}, ${rb.alpha * 0.9})`);
      edgeGrad.addColorStop(0.5, `rgba(235, 255, 248, ${rb.alpha * 0.7})`);
      edgeGrad.addColorStop(0.8, `rgba(${rb.rgb}, ${rb.alpha * 0.9})`);
      edgeGrad.addColorStop(1, `rgba(${rb.rgb}, 0)`);
      ctx.strokeStyle = edgeGrad;
      ctx.lineWidth = r === 0 ? 3.2 : 2.0;
      ctx.stroke();
    }

    ctx.restore();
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

  private renderSmoke(ctx: CanvasRenderingContext2D, palette: WinterPalette): void {
    ctx.save();
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const puff = this.smokePuffs[i];
      const progress = Math.max(0, Math.min(1, puff.age / puff.maxAge));
      const radius = puff.radius * (0.7 + progress * 2.4);
      const alpha = Math.sin(progress * Math.PI) * 0.16 * (1 - progress * 0.35);

      const grad = ctx.createRadialGradient(puff.x, puff.y, 0, puff.x, puff.y, radius);
      grad.addColorStop(0, `rgba(${palette.mist},${alpha})`);
      grad.addColorStop(0.6, `rgba(${palette.mist},${alpha * 0.4})`);
      grad.addColorStop(1, `rgba(${palette.mist},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, radius, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderWindowFlicker(
    ctx: CanvasRenderingContext2D,
    settings: AppSettings,
    audio: AudioMetrics
  ): void {
    const hearthPulse =
      0.86 +
      Math.sin(this.time * 3.1) * 0.06 +
      Math.sin(this.time * 7.3) * 0.04 +
      (settings.audioReactive && audio.hasAudio ? audio.bass * 0.32 : 0);

    const p = settings.primaryColor;
    const rgb = `${p.r},${p.g},${p.b}`;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.windowAnchors.length; i++) {
      const a = this.windowAnchors[i];
      this.paintEllipseGlow(ctx, a.x, a.y, a.rx, a.ry, rgb, 0.22 * hearthPulse);
    }

    // Subtle warm shimmer on distant hillside village windows
    for (let i = 0; i < this.villageLights.length; i++) {
      const vl = this.villageLights[i];
      const tw = 0.72 + 0.28 * Math.sin(this.time * 2.2 + vl.phase);
      this.paintEllipseGlow(ctx, vl.x, vl.y, 18, 12, rgb, 0.22 * tw);
    }
    ctx.restore();
  }

  private renderFairyLights(
    ctx: CanvasRenderingContext2D,
    palette: WinterPalette,
    settings: AppSettings,
    audio: AudioMetrics
  ): void {
    const p = settings.primaryColor;
    const s = settings.secondaryColor;
    const pRgb = `${p.r},${p.g},${p.b}`;
    const sRgb = `${s.r},${s.g},${s.b}`;
    const thirdRgb = hexToRgb(palette.ornamentThird);
    const twinkleRate = settings.twinkleSpeed;
    const reactive = settings.audioReactive && audio.hasAudio;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      const wave = 0.55 + 0.45 * Math.sin(this.time * l.speed * twinkleRate + l.phase);
      let audioLift = 0;
      if (reactive) {
        audioLift =
          l.colorSlot === 0
            ? audio.bass * 0.45
            : l.colorSlot === 1
            ? audio.mid * 0.45
            : audio.treble * 0.5;
      }

      const brightness = Math.min(1.25, wave + audioLift);
      const rgb =
        l.colorSlot === 0
          ? pRgb
          : l.colorSlot === 1
          ? sRgb
          : l.colorSlot === 2
          ? thirdRgb
          : '255,244,218';

      const haloR = l.size * (3.0 + brightness * 1.9);
      const grad = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, haloR);
      grad.addColorStop(0, `rgba(255,253,245,${Math.min(1, 0.82 * brightness)})`);
      grad.addColorStop(0.26, `rgba(${rgb},${Math.min(0.85, 0.58 * brightness)})`);
      grad.addColorStop(1, `rgba(${rgb},0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(l.x, l.y, haloR, 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderStarTopper(
    ctx: CanvasRenderingContext2D,
    settings: AppSettings,
    audio: AudioMetrics
  ): void {
    const p = settings.primaryColor;
    const rgb = `${p.r},${p.g},${p.b}`;
    const pulse =
      0.88 +
      0.12 * Math.sin(this.time * 2.4 * settings.twinkleSpeed) +
      (settings.audioReactive && audio.hasAudio ? audio.overall * 0.45 : 0);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Warm radiant star halo
    this.paintEllipseGlow(ctx, this.starX, this.starY, 44 * pulse, 44 * pulse, rgb, 0.42);
    this.paintEllipseGlow(ctx, this.starX, this.starY, 18 * pulse, 18 * pulse, '255,252,235', 0.65);

    // Crisp 4-point primary & diagonal secondary star rays
    ctx.translate(this.starX, this.starY);
    const outerR = 19 * pulse;
    const innerR = 3.5;

    ctx.fillStyle = 'rgba(255, 250, 224, 0.96)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / 4 - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Subtle diagonal secondary twinkle rays
    const diagR = 11 * pulse;
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = `rgba(${rgb}, 0.72)`;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? diagR : 2.2;
      const angle = (i * Math.PI) / 4;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private renderIceReflections(
    ctx: CanvasRenderingContext2D,
    palette: WinterPalette,
    settings: AppSettings,
    audio: AudioMetrics
  ): void {
    const pondH = this.virtualH - this.shoreY;
    const p = settings.primaryColor;
    const s = settings.secondaryColor;
    const pRgb = `${p.r},${p.g},${p.b}`;
    const sRgb = `${s.r},${s.g},${s.b}`;
    const audioLift = settings.audioReactive && audio.hasAudio ? audio.overall * 0.25 : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, this.shoreY + 2, this.virtualW, pondH);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';

    // 1. Aurora tint sheen on the frozen pond
    if (settings.showAurora) {
      this.paintEllipseGlow(
        ctx,
        this.virtualW * 0.45,
        this.shoreY + pondH * 0.42,
        this.virtualW * 0.42,
        pondH * 0.42,
        palette.auroraPrimary,
        0.075 + audioLift * 0.08
      );
    }

    // 2. Moon reflection column shimmering gently across the ice
    this.paintShimmerColumn(ctx, this.moonX, this.shoreY + 12, 44, pondH * 0.75, palette.moonHalo, 0.16);

    // 3. Warm cabin hearth reflection column
    this.paintShimmerColumn(
      ctx,
      this.cabinX - 18,
      this.shoreY + 10,
      78,
      pondH * 0.68,
      pRgb,
      0.24 + audioLift * 0.18
    );

    // 4. Christmas Tree festive multicolored reflections
    this.paintShimmerColumn(
      ctx,
      this.treeX,
      this.shoreY + 10,
      58,
      pondH * 0.62,
      pRgb,
      0.18 + audioLift * 0.16
    );
    this.paintShimmerColumn(
      ctx,
      this.treeX - 18,
      this.shoreY + 16,
      24,
      pondH * 0.45,
      sRgb,
      0.13 + audioLift * 0.14
    );
    this.paintShimmerColumn(
      ctx,
      this.treeX + 20,
      this.shoreY + 18,
      22,
      pondH * 0.42,
      hexToRgb(palette.ornamentThird),
      0.11 + audioLift * 0.12
    );

    ctx.restore();
  }

  private paintShimmerColumn(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    width: number,
    height: number,
    rgb: string,
    alpha: number
  ): void {
    // 1. Soft continuous mirror glow column diffused into the ice
    ctx.save();
    ctx.translate(cx, topY + height * 0.42);
    ctx.scale(width * 0.72, height * 0.56);
    const colGrad = ctx.createRadialGradient(0, -0.35, 0, 0, 0, 1);
    colGrad.addColorStop(0, `rgba(${rgb},${alpha * 0.85})`);
    colGrad.addColorStop(0.42, `rgba(${rgb},${alpha * 0.36})`);
    colGrad.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = colGrad;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();

    // 2. Delicate horizontal glassy ice glints rippling gently downward
    const glints = 16;
    for (let i = 0; i < glints; i++) {
      const t = i / glints;
      const y = topY + t * height * 0.92;
      const wave = Math.sin(this.time * 1.35 + i * 1.15 + cx * 0.018);
      const sw = width * (0.95 - t * 0.58) * (0.72 + 0.28 * wave);
      const sx = cx + wave * (2.5 + t * 6);
      const a = alpha * 0.68 * (1 - t * 0.85) * (0.55 + 0.45 * Math.cos(this.time * 1.9 + i * 1.7));

      const glintGrad = ctx.createLinearGradient(sx - sw * 0.5, y, sx + sw * 0.5, y);
      glintGrad.addColorStop(0, `rgba(${rgb},0)`);
      glintGrad.addColorStop(0.5, `rgba(${rgb},${a})`);
      glintGrad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = glintGrad;
      ctx.fillRect(sx - sw * 0.5, y, sw, 2.2);
    }
  }
}
