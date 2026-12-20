import './style.css';
import { settingsManager } from './config/settings';
import { AudioAnalyzer } from './audio/AudioAnalyzer';
import { WinterSceneRenderer } from './render/WinterSceneRenderer';
import { SnowfallSystem, MouseState } from './render/SnowfallSystem';
import { VisualizerRenderer } from './render/VisualizerRenderer';
import { ClockOverlay } from './ui/ClockOverlay';
import { WallpaperUserProperties } from './types/wallpaper';

// Register immediately, preserving any callbacks attached by external integrations.
const propertyListener = window.wallpaperPropertyListener ?? {};
const previousApplyUserProperties = propertyListener.applyUserProperties;
const previousApplyGeneralProperties = propertyListener.applyGeneralProperties;

propertyListener.applyUserProperties = (properties: WallpaperUserProperties) => {
  previousApplyUserProperties?.(properties);
  settingsManager.updateFromWallpaperEngine(properties);
};

propertyListener.applyGeneralProperties = (properties: Record<string, unknown>) => {
  previousApplyGeneralProperties?.(properties);
  if (typeof properties.fps === 'number') {
    settingsManager.setGlobalFps(properties.fps);
  }
};

window.wallpaperPropertyListener = propertyListener;

// Register Wallpaper Engine audio processing before DOM ready.
const audioAnalyzer = new AudioAnalyzer();

class Application {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly audioAnalyzer: AudioAnalyzer;
  private readonly sceneRenderer: WinterSceneRenderer;
  private readonly snowfallSystem: SnowfallSystem;
  private readonly visualizerRenderer: VisualizerRenderer;
  private readonly clockOverlay: ClockOverlay;

  private isRunning = false;
  private lastFrameTime = 0;
  private frameId: number | null = null;
  private viewWidth = 1920;
  private viewHeight = 1080;

  private readonly animate = (now: number): void => {
    this.frameId = null;
    this.tick(now);
  };

  private readonly mouse: MouseState = {
    x: -1000,
    y: -1000,
    vx: 0,
    vy: 0,
    active: false,
  };

  constructor() {
    const canvas = document.getElementById('wallpaper-canvas') as HTMLCanvasElement | null;
    if (!canvas) {
      throw new Error('Canvas element #wallpaper-canvas not found.');
    }
    this.canvas = canvas;

    const context = this.canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!context) {
      throw new Error('Failed to acquire 2D rendering context.');
    }
    this.ctx = context;

    this.audioAnalyzer = audioAnalyzer;
    this.sceneRenderer = new WinterSceneRenderer();
    this.snowfallSystem = new SnowfallSystem();
    this.visualizerRenderer = new VisualizerRenderer();
    this.clockOverlay = new ClockOverlay();

    this.initEvents();
    this.handleResize();
    this.startLoop();
  }

  private initEvents(): void {
    window.addEventListener('resize', () => this.handleResize());

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopLoop();
      } else {
        this.startLoop();
      }
    });

    window.addEventListener('mousemove', (event) => {
      if (this.mouse.active) {
        this.mouse.vx = Math.max(-180, Math.min(180, (event.clientX - this.mouse.x) * 10));
        this.mouse.vy = Math.max(-180, Math.min(180, (event.clientY - this.mouse.y) * 10));
      }
      this.mouse.x = event.clientX;
      this.mouse.y = event.clientY;
      this.mouse.active = true;
    });

    window.addEventListener('mouseleave', () => {
      this.mouse.active = false;
      this.mouse.vx = 0;
      this.mouse.vy = 0;
    });

    window.addEventListener('mousedown', (event) => {
      if (settingsManager.settings.mouseInteraction) {
        this.snowfallSystem.spawnBurst(event.clientX, event.clientY, 22);
      }
    });

    window.addEventListener(
      'touchmove',
      (event) => {
        if (event.touches.length > 0) {
          const touch = event.touches[0];
          this.mouse.x = touch.clientX;
          this.mouse.y = touch.clientY;
          this.mouse.active = true;
        }
      },
      { passive: true }
    );

    window.addEventListener(
      'touchstart',
      (event) => {
        if (event.touches.length > 0) {
          const touch = event.touches[0];
          this.mouse.x = touch.clientX;
          this.mouse.y = touch.clientY;
          this.mouse.active = true;
          if (settingsManager.settings.mouseInteraction) {
            this.snowfallSystem.spawnBurst(touch.clientX, touch.clientY, 20);
          }
        }
      },
      { passive: true }
    );

    window.addEventListener('touchend', () => {
      this.mouse.active = false;
    });
  }

  private handleResize(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.viewWidth = width;
    this.viewHeight = height;

    // Cap backing DPR to keep GPU memory & fill-rate efficient on 4K displays.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private startLoop(): void {
    if (this.isRunning || document.hidden) return;
    this.isRunning = true;
    this.lastFrameTime = performance.now();
    this.frameId = requestAnimationFrame(this.animate);
  }

  private stopLoop(): void {
    this.isRunning = false;
    if (this.frameId !== null) {
      cancelAnimationFrame(this.frameId);
      this.frameId = null;
    }
  }

  private tick(now: number): void {
    if (!this.isRunning) return;

    const settings = settingsManager.settings;
    const targetFps = settings.fpsLimit;

    if (targetFps > 0) {
      const frameInterval = 1000 / targetFps;
      const elapsed = now - this.lastFrameTime;
      if (elapsed < frameInterval - 1) {
        this.frameId = requestAnimationFrame(this.animate);
        return;
      }
    }

    const deltaTimeSec = Math.min(0.1, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    // Smoothly decay pointer velocity between mousemove events
    const vDecay = Math.exp(-deltaTimeSec * 8);
    this.mouse.vx *= vDecay;
    this.mouse.vy *= vDecay;

    const width = this.viewWidth;
    const height = this.viewHeight;

    const audioMetrics = this.audioAnalyzer.update(deltaTimeSec, settings.audioSensitivity);

    this.sceneRenderer.update(deltaTimeSec, width, height, settings, audioMetrics, this.mouse);
    this.snowfallSystem.update(deltaTimeSec, width, height, settings, audioMetrics, this.mouse);

    const shorelineY = this.sceneRenderer.getShorelineScreenY(height);
    const cabinGlow = this.sceneRenderer.getCabinGlowScreenPos(width, height);

    this.sceneRenderer.render(this.ctx, width, height, settings, audioMetrics);
    this.visualizerRenderer.render(
      this.ctx,
      width,
      height,
      deltaTimeSec,
      settings,
      audioMetrics,
      shorelineY
    );
    this.snowfallSystem.render(this.ctx, settings, this.mouse, cabinGlow.x, cabinGlow.y);
    this.sceneRenderer.renderForeground(this.ctx, width, height);
    this.clockOverlay.update(settings);

    this.frameId = requestAnimationFrame(this.animate);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new Application());
} else {
  new Application();
}
