import './style.css';
import { settingsManager } from './config/settings';
import { AudioAnalyzer } from './audio/AudioAnalyzer';
import { ParticleSystem, MouseState } from './render/ParticleSystem';
import { BackgroundRenderer } from './render/BackgroundRenderer';
import { ClockOverlay } from './ui/ClockOverlay';
import { WallpaperUserProperties } from './types/wallpaper';

// Register immediately, while preserving callbacks supplied by other integrations.
const propertyListener = window.wallpaperPropertyListener ?? {};
const previousApplyUserProperties = propertyListener.applyUserProperties;
const previousApplyGeneralProperties = propertyListener.applyGeneralProperties;

propertyListener.applyUserProperties = (properties: WallpaperUserProperties) => {
  if (!properties) return;
  previousApplyUserProperties?.call(propertyListener, properties);
  settingsManager.updateFromWallpaperEngine(properties);
};

propertyListener.applyGeneralProperties = (properties: Record<string, unknown>) => {
  if (!properties) return;
  previousApplyGeneralProperties?.call(propertyListener, properties);
  if (typeof properties.fps === 'number') {
    settingsManager.setGlobalFps(properties.fps);
  }
};

window.wallpaperPropertyListener = propertyListener;

class Application {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audioAnalyzer: AudioAnalyzer;
  private particleSystem: ParticleSystem;
  private backgroundRenderer: BackgroundRenderer;
  private clockOverlay: ClockOverlay;

  private frameId: number | null = null;
  private paused = false;
  private contextLost = false;
  private lastFrameTime = 0;

  private mouse: MouseState = {
    x: -1000,
    y: -1000,
    active: false,
    pulseRadius: 180,
  };

  constructor() {
    this.canvas = document.getElementById('wallpaper-canvas') as HTMLCanvasElement;
    if (!this.canvas) {
      throw new Error('Canvas element #wallpaper-canvas not found!');
    }

    const context = this.canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!context) {
      throw new Error('Failed to get 2D rendering context!');
    }
    this.ctx = context;

    this.audioAnalyzer = new AudioAnalyzer();
    this.particleSystem = new ParticleSystem();
    this.backgroundRenderer = new BackgroundRenderer();
    this.clockOverlay = new ClockOverlay();

    this.initEvents();
    this.handleResize();
  }

  private initEvents(): void {
    window.addEventListener('resize', () => this.handleResize());

    const previousSetPaused = propertyListener.setPaused;
    propertyListener.setPaused = (paused) => {
      if (typeof paused !== 'boolean') return;
      this.paused = paused;
      this.syncLoop();
      previousSetPaused?.call(propertyListener, paused);
    };
    document.addEventListener('visibilitychange', () => this.syncLoop());
    this.canvas.addEventListener('contextlost', () => {
      this.contextLost = true;
      this.syncLoop();
    });
    this.canvas.addEventListener('contextrestored', () => {
      this.contextLost = false;
      this.handleResize();
    });

    // Mouse interactivity
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.active = true;
    });

    window.addEventListener('mouseleave', () => {
      this.mouse.active = false;
    });

    window.addEventListener('mousedown', () => {
      this.mouse.pulseRadius = 260;
    });

    window.addEventListener('mouseup', () => {
      this.mouse.pulseRadius = 180;
    });

    // Touch interactivity
    window.addEventListener('touchmove', (e) => {
      if (e.touches.length > 0) {
        this.mouse.x = e.touches[0].clientX;
        this.mouse.y = e.touches[0].clientY;
        this.mouse.active = true;
      }
    }, { passive: true });

    window.addEventListener('touchend', () => {
      this.mouse.active = false;
    });
  }

  private handleResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;

    if (width > 0 && height > 0 && !this.contextLost) {
      // Bound the backing store to 4K worth of pixels, including on scaled desktops.
      const scale = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt((3840 * 2160) / (width * height)));
      const w = Math.max(1, Math.floor(width * scale));
      const h = Math.max(1, Math.floor(height * scale));
      // Shrink first to avoid a temporary oversized surface during rotation.
      if (h < this.canvas.height) this.canvas.height = h;
      if (w !== this.canvas.width) this.canvas.width = w;
      if (h > this.canvas.height) this.canvas.height = h;
      this.ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    }
    this.syncLoop();
  }

  private syncLoop(): void {
    if (this.paused || document.hidden || this.contextLost || !window.innerWidth || !window.innerHeight) {
      if (this.frameId !== null) cancelAnimationFrame(this.frameId);
      this.frameId = null;
    } else if (this.frameId === null) {
      this.lastFrameTime = performance.now();
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (now: number): void => {
    if (this.frameId === null) return;

    const settings = settingsManager.settings;
    const targetFps = settings.fpsLimit;
    const elapsed = Math.max(0, now - this.lastFrameTime);
    if (targetFps === 0 || elapsed >= 1000 / targetFps - 1) {
      this.lastFrameTime = now;
      this.render(Math.min(0.1, elapsed / 1000));
    }
    this.frameId = requestAnimationFrame(this.tick);
  };

  private render(deltaTimeSec: number): void {
    const settings = settingsManager.settings;
    // 1. Process Audio
    const audioMetrics = this.audioAnalyzer.update(deltaTimeSec, settings.audioSensitivity);

    // 2. Update Particles
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.particleSystem.update(deltaTimeSec, width, height, settings, audioMetrics, this.mouse);

    // 3. Render Background & Visualizer
    this.backgroundRenderer.render(this.ctx, width, height, deltaTimeSec, settings, audioMetrics, this.mouse);

    // 4. Render Particles
    this.particleSystem.render(this.ctx, settings);

    // 5. Update UI Clock Overlay
    this.clockOverlay.update(settings);
  }
}

// The entry script is deferred, so the canvas exists when listeners are registered.
new Application();
