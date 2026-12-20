import { AppSettings, PRESET_PALETTES } from '../config/settings';
import { AudioMetrics } from '../audio/AudioAnalyzer';

const TAU = Math.PI * 2;

export class VisualizerRenderer {
  private time = 0;

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dt: number,
    settings: AppSettings,
    audio: AudioMetrics,
    shorelineY: number
  ): void {
    if (!settings.audioReactive || settings.visualizerStyle === 'off') return;
    this.time += dt;

    if (settings.visualizerStyle === 'garland') {
      this.renderGarland(ctx, width, height, settings, audio, shorelineY);
    } else if (settings.visualizerStyle === 'aurora') {
      this.renderAuroraWave(ctx, width, height, settings, audio, shorelineY);
    }
  }

  private renderGarland(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    settings: AppSettings,
    audio: AudioMetrics,
    shorelineY: number
  ): void {
    const spectrum = audio.spectrum;
    const count = 28;
    const marginX = Math.max(40, width * 0.14);
    const spanW = width - marginX * 2;
    const baseY = Math.min(height - settings.taskbarOffset - 36, shorelineY + (height - shorelineY) * 0.18);
    const p = settings.primaryColor;
    const s = settings.secondaryColor;
    const palette = PRESET_PALETTES[settings.themePreset];
    const thirdRgb = this.hexToRgbString(palette.ornamentThird);

    ctx.save();
    // Delicate translucent garland cord dipping softly in a catenary curve
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = marginX + t * spanW;
      const sag = Math.sin(t * Math.PI) * Math.min(26, height * 0.025);
      const y = baseY + sag;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(215, 228, 245, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      // Mirror spectrum cleanly from center outward
      const symIdx = Math.floor(Math.abs(t - 0.5) * 2 * (spectrum.length - 1));
      const energy = spectrum[Math.min(spectrum.length - 1, symIdx)] || 0;

      const x = marginX + t * spanW;
      const sag = Math.sin(t * Math.PI) * Math.min(26, height * 0.025);
      const lift = energy * Math.min(34, height * 0.032);
      const y = baseY + sag - lift * 0.35;

      const colorType = i % 3;
      const rgb =
        colorType === 0 ? `${p.r},${p.g},${p.b}` : colorType === 1 ? `${s.r},${s.g},${s.b}` : thirdRgb;

      const twinkle = 0.72 + 0.28 * Math.sin(this.time * (2.4 * settings.twinkleSpeed) + i * 0.85);
      const intensity = Math.min(1, 0.28 + energy * 0.95) * twinkle;
      const glowRadius = 9 + energy * 26;

      // Soft bulb halo
      const halo = ctx.createRadialGradient(x, y, 0, x, y, glowRadius);
      halo.addColorStop(0, `rgba(255,252,240,${0.75 * intensity})`);
      halo.addColorStop(0.28, `rgba(${rgb},${0.55 * intensity})`);
      halo.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, glowRadius, 0, TAU);
      ctx.fill();

      // Shimmering vertical reflection on the frozen pond below
      const reflectH = 18 + energy * 68;
      const reflectY = baseY + sag + 10;
      const refGrad = ctx.createLinearGradient(x, reflectY, x, reflectY + reflectH);
      refGrad.addColorStop(0, `rgba(${rgb},${0.32 * intensity})`);
      refGrad.addColorStop(0.55, `rgba(${rgb},${0.1 * intensity})`);
      refGrad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = refGrad;
      ctx.fillRect(x - 2.2, reflectY, 4.4, reflectH);
    }

    ctx.restore();
  }

  private renderAuroraWave(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    settings: AppSettings,
    audio: AudioMetrics,
    shorelineY: number
  ): void {
    const spectrum = audio.spectrum;
    const p = settings.primaryColor;
    const s = settings.secondaryColor;
    const baseline = Math.min(
      height - settings.taskbarOffset - 24,
      shorelineY + (height - shorelineY) * 0.42
    );
    const maxAmp = Math.min(64, (height - shorelineY) * 0.34);
    const marginX = width * 0.08;
    const spanW = width - marginX * 2;
    const points = 48;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let pass = 0; pass < 2; pass++) {
      const rgb = pass === 0 ? `${p.r},${p.g},${p.b}` : `${s.r},${s.g},${s.b}`;
      const phaseOffset = pass * 1.4;
      const ampScale = pass === 0 ? 1.0 : 0.65;

      ctx.beginPath();
      for (let i = 0; i <= points; i++) {
        const t = i / points;
        const x = marginX + t * spanW;
        const envelope = Math.sin(t * Math.PI);
        const binIndex = Math.floor(Math.abs(t - 0.5) * 2 * (spectrum.length - 1));
        const energy = spectrum[Math.min(spectrum.length - 1, binIndex)] || 0;
        const harmonic =
          Math.sin(t * Math.PI * 5 + this.time * 2.1 + phaseOffset) * 0.35 +
          Math.cos(t * Math.PI * 9 - this.time * 1.4) * 0.2;
        const y = baseline - (energy * maxAmp + harmonic * (6 + energy * 14)) * envelope * ampScale;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.strokeStyle = `rgba(${rgb},${pass === 0 ? 0.55 : 0.38})`;
      ctx.lineWidth = pass === 0 ? 2.4 : 1.5;
      ctx.stroke();

      // Soft ribbon glow beneath the wave on the ice
      ctx.lineTo(marginX + spanW, baseline + 24);
      ctx.lineTo(marginX, baseline + 24);
      ctx.closePath();

      const fillGrad = ctx.createLinearGradient(0, baseline - maxAmp, 0, baseline + 24);
      fillGrad.addColorStop(0, `rgba(${rgb},0.16)`);
      fillGrad.addColorStop(0.7, `rgba(${rgb},0.05)`);
      fillGrad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = fillGrad;
      ctx.fill();
    }

    ctx.restore();
  }

  private hexToRgbString(hex: string): string {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return '88,214,152';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `${r},${g},${b}`;
  }
}
