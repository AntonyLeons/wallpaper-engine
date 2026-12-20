/// <reference types="vite/client" />
import artworkUrl from '../alpine-noel.webp?inline';
import { PRESET_PALETTES, ThemePreset } from '../config/settings';

// All scene anchors use the original illustration's coordinate system.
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
  private ready = false;

  constructor() {
    this.image.onload = () => { this.ready = true; };
    this.image.src = artworkUrl;
  }

  private paint(preset: ThemePreset): void {
    const ctx = this.layer.getContext('2d');
    if (!ctx) return;
    this.layer.width = WIDTH + 2 * BLEED;
    this.layer.height = HEIGHT;
    ctx.drawImage(this.image, BLEED, 0);

    if (preset !== 'classic') {
      // The inline WebP stays origin-clean even when opened from file://.
      // Only read the illustration once per palette change, never while animating.
      const pixels = ctx.getImageData(BLEED, 0, WIDTH, HEIGHT);
      const data = pixels.data;
      const [red, green, blue] = GRADES[preset];
      for (let i = 0; i < data.length; i += 4) {
        const cool = Math.max(0, data[i + 2] - data[i]);
        data[i] += cool * red;
        data[i + 1] += cool * green;
        data[i + 2] += cool * blue;
      }
      ctx.putImageData(pixels, BLEED, 0);
    }

    // On panoramic screens extend just the outer firs into deep shadow.
    ctx.save();
    ctx.translate(this.layer.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(this.layer, BLEED + WIDTH - 170, 165, 170, 417, 0, 0, BLEED, HEIGHT);
    ctx.drawImage(this.layer, BLEED, 48, 170, 417, BLEED + WIDTH, 0, BLEED, HEIGHT);
    ctx.restore();

    const palette = PRESET_PALETTES[preset];
    const shade = ctx.createLinearGradient(0, 0, this.layer.width, 0);
    shade.addColorStop(0, palette.skyTop);
    shade.addColorStop(0.07, palette.skyTop + '94');
    shade.addColorStop(BLEED / this.layer.width, palette.skyTop);
    shade.addColorStop(0.19, palette.skyTop + '00');
    shade.addColorStop(0.81, palette.skyTop + '00');
    shade.addColorStop(1 - BLEED / this.layer.width, palette.skyTop);
    shade.addColorStop(0.93, palette.skyTop + '94');
    shade.addColorStop(1, palette.skyTop);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, this.layer.width, HEIGHT);

    // Feather sky and ice into their respective extensions on taller displays.
    const fade = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    fade.addColorStop(0, palette.skyMid);
    fade.addColorStop(0.08, palette.skyMid + '5c');
    fade.addColorStop(0.18, palette.skyMid + '00');
    fade.addColorStop(0.72, palette.iceBottom + '00');
    fade.addColorStop(0.87, palette.iceBottom + '47');
    fade.addColorStop(1, palette.iceBottom);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, this.layer.width, HEIGHT);
    this.preset = preset;
  }

  draw(ctx: CanvasRenderingContext2D, x: number, y: number, preset: ThemePreset): boolean {
    if (!this.ready) return false;
    if (this.preset !== preset) this.paint(preset);
    ctx.drawImage(this.layer, x - BLEED, y);
    return true;
  }
}
