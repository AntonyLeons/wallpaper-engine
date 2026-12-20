import { AppSettings, PRESET_PALETTES } from '../config/settings';
import { AudioMetrics } from '../audio/AudioAnalyzer';

export class VisualizerRenderer {
  private time = 0;
  private opacity = 0;
  private readonly bulbs: HTMLCanvasElement[] = [];
  private primary?: AppSettings['primaryColor'];
  private secondary?: AppSettings['secondaryColor'];
  private preset?: AppSettings['themePreset'];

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
    const target = audio.hasAudio ? Math.min(1, audio.overall * 9) : 0;
    this.opacity += (target - this.opacity) * (1 - Math.exp(-dt * 4));
    if (this.opacity < 0.01) return;
    if (settings.visualizerStyle === 'garland') {
      this.renderGarland(ctx, width, height, settings, audio, shorelineY);
    } else {
      this.renderAuroraWave(ctx, width, height, settings, audio, shorelineY);
    }
  }

  private baseline(shorelineY: number, height: number, offset: number) {
    const pond = height - shorelineY;
    return shorelineY + Math.max(pond * 0.4, Math.min(pond * 0.68, pond - offset - 24));
  }

  private cacheBulbs(settings: AppSettings) {
    const p = settings.primaryColor;
    const s = settings.secondaryColor;
    if (this.primary === p && this.secondary === s && this.preset === settings.themePreset) return;
    this.primary = p;
    this.secondary = s;
    this.preset = settings.themePreset;
    this.bulbs.length = 0;
    const colors = [`rgb(${p.r},${p.g},${p.b})`, `rgb(${s.r},${s.g},${s.b})`,
      PRESET_PALETTES[this.preset].ornamentThird];
    for (const color of colors) {
      const bulb = document.createElement('canvas');
      bulb.width = bulb.height = 64;
      const ctx = bulb.getContext('2d')!;
      const halo = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      halo.addColorStop(0, '#fffbe8');
      halo.addColorStop(0.1, '#fff6ce');
      halo.addColorStop(0.14, color);
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 64, 64);
      this.bulbs.push(bulb);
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
    this.cacheBulbs(settings);
    const span = Math.min(width * 0.54, height * 0.85);
    const margin = (width - span) / 2;
    const baseline = this.baseline(shorelineY, height, settings.taskbarOffset);
    const scale = Math.min(span / 700, 1.8);
    const count = 31;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const bin = Math.round(Math.abs(2 * t - 1) * (audio.spectrum.length - 1));
      const energy = audio.spectrum[bin];
      const x = margin + span * t;
      const y = baseline - scale * (Math.cos(Math.PI * t * 4) * 7 + energy * 15);
      ctx.lineTo(x, y);
      const pulse = 0.85 + 0.15 * Math.sin(this.time * 2.4 * settings.twinkleSpeed + i);
      const radius = (9 + energy * 13) * scale;
      const sprite = this.bulbs[i % 3];
      ctx.globalAlpha = this.opacity * pulse * (0.48 + energy * 0.5);
      ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
      ctx.globalAlpha *= 0.38;
      ctx.drawImage(sprite, x - radius * 0.45, y + 4, radius * 0.9, radius * 1.6);
    }
    ctx.strokeStyle = '#ffdda8';
    ctx.lineWidth = scale;
    ctx.globalAlpha = this.opacity * 0.28;
    ctx.stroke();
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
    const baseline = this.baseline(shorelineY, height, settings.taskbarOffset);
    const maxAmp = Math.min(80, (baseline - shorelineY) * 0.65);
    const spanW = Math.min(width * 0.7, height * 0.95);
    const marginX = (width - spanW) / 2;
    const points = 48;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = this.opacity;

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
}
