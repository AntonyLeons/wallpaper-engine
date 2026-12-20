/// <reference types="vite/client" />
import artworkUrl from '../alpine-noel.webp?inline';
import { PRESET_PALETTES, ThemePreset } from '../config/settings';

// The 2x illustration shares the original logical coordinates with animated lights and smoke.
export const WIDTH = 1942;
export const HEIGHT = 809;
export const SHORE = 612;
const BLEED = 330;

// Shift cool pigments independently of candlelight, timber and red decorations.
const GRADES = {
  classic: [0, 0, 0],
  nordic: [-0.08, 0.27, -0.04],
  gingerbread: [0.72, -0.03, -0.4],
  silentnight: [0.18, -0.14, -0.1],
};

export class Landscape {
  private readonly image = new Image();
  private readonly layer = document.createElement('canvas');
  private preset?: ThemePreset;
  private density = 0;
  private bleed = 0;
  private ready = false;

  constructor() {
    this.image.onload = () => { this.ready = true; };
    this.image.src = artworkUrl;
  }

  private paint(preset: ThemePreset, density: number, bleed: number): void {
    const ctx = this.layer.getContext('2d');
    if (!ctx) return;
    this.density = density;
    this.bleed = bleed;
    const width = WIDTH + 2 * bleed;
    this.layer.width = width * density;
    this.layer.height = HEIGHT * density;
    ctx.scale(density, density);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.image, bleed, 0, WIDTH, HEIGHT);

    if (preset !== 'classic') {
      // The inline WebP stays origin-clean even when opened from file://.
      // Only read the illustration once per palette change, never while animating.
      // Pixel APIs ignore the logical transform.
      const pixels = ctx.getImageData(bleed * density, 0, WIDTH * density, HEIGHT * density);
      const data = pixels.data;
      const [red, green, blue] = GRADES[preset];
      for (let i = 0; i < data.length; i += 4) {
        const cool = Math.max(0, data[i + 2] - data[i]);
        data[i] += cool * red;
        data[i + 1] += cool * green;
        data[i + 2] += cool * blue;
      }
      ctx.putImageData(pixels, bleed * density, 0);
    }

    // On panoramic screens extend just the outer firs into deep shadow.
    if (bleed) {
      ctx.save();
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(this.layer, (bleed + WIDTH - 170) * density, 165 * density,
        170 * density, 417 * density, 0, 0, bleed, HEIGHT);
      ctx.drawImage(this.layer, bleed * density, 48 * density,
        170 * density, 417 * density, bleed + WIDTH, 0, bleed, HEIGHT);
      ctx.restore();
    }

    const palette = PRESET_PALETTES[preset];
    const fullWidth = WIDTH + 2 * BLEED;
    const shade = ctx.createLinearGradient(bleed - BLEED, 0, bleed - BLEED + fullWidth, 0);
    shade.addColorStop(0, palette.skyTop);
    shade.addColorStop(0.07, palette.skyTop + '94');
    shade.addColorStop(BLEED / fullWidth, palette.skyTop);
    shade.addColorStop(0.19, palette.skyTop + '00');
    shade.addColorStop(0.81, palette.skyTop + '00');
    shade.addColorStop(1 - BLEED / fullWidth, palette.skyTop);
    shade.addColorStop(0.93, palette.skyTop + '94');
    shade.addColorStop(1, palette.skyTop);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, HEIGHT);

    // Feather sky and ice into their respective extensions on taller displays.
    const fade = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    fade.addColorStop(0, palette.skyMid);
    fade.addColorStop(0.08, palette.skyMid + '5c');
    fade.addColorStop(0.18, palette.skyMid + '00');
    fade.addColorStop(0.72, palette.iceBottom + '00');
    fade.addColorStop(0.87, palette.iceBottom + '47');
    fade.addColorStop(1, palette.iceBottom);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, width, HEIGHT);
    this.preset = preset;
  }

  draw(ctx: CanvasRenderingContext2D, x: number, y: number, preset: ThemePreset,
    viewWidth: number, viewHeight: number): boolean {
    if (!this.ready) return false;
    const density = ctx.canvas.height > viewHeight ? 2 : 1;
    // Reserve the parallax margin, but skip the extra firs on ordinary displays.
    const bleed = viewWidth + 20 > WIDTH ? BLEED : 0;
    if (this.preset !== preset || this.density !== density || this.bleed !== bleed) {
      this.paint(preset, density, bleed);
    }
    ctx.drawImage(this.layer, x - bleed, y, WIDTH + 2 * bleed, HEIGHT);
    return true;
  }
}
