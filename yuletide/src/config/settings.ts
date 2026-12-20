import { WallpaperUserProperties } from '../types/wallpaper';

export type ThemePreset = 'classic' | 'nordic' | 'gingerbread' | 'silentnight';
export type VisualizerStyle = 'garland' | 'aurora' | 'off';
export type ClockFormat = '12h' | '24h';
export type ClockPosition =
  | 'top_center'
  | 'top_left'
  | 'top_right'
  | 'center'
  | 'bottom_center'
  | 'bottom_left'
  | 'bottom_right'
  | 'custom';

export interface ColorRGB {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface WinterPalette {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  moonColor: string;
  moonHalo: string;
  auroraPrimary: string;
  auroraSecondary: string;
  mountainFar: string;
  mountainNear: string;
  mountainSnow: string;
  forestFar: string;
  forestMid: string;
  forestNear: string;
  snowShadow: string;
  snowHighlight: string;
  cabinTimber: string;
  cabinTimberDark: string;
  cabinRoofSnow: string;
  windowGlow: string;
  windowCore: string;
  treeFoliage: string;
  treeFoliageLight: string;
  iceTop: string;
  iceBottom: string;
  mist: string;
  ornamentThird: string;
}

export const PRESET_PALETTES: Record<ThemePreset, WinterPalette> = {
  classic: {
    skyTop: '#040915',
    skyMid: '#0b1933',
    skyHorizon: '#1f365c',
    moonColor: '#eef5ff',
    moonHalo: '185,215,255',
    auroraPrimary: '58,214,158',
    auroraSecondary: '88,162,255',
    mountainFar: '#142645',
    mountainNear: '#0e1d36',
    mountainSnow: '#7b9bc4',
    forestFar: '#0b182b',
    forestMid: '#081421',
    forestNear: '#050d16',
    snowShadow: '#233b5c',
    snowHighlight: '#cadbf0',
    cabinTimber: '#3c2218',
    cabinTimberDark: '#23120c',
    cabinRoofSnow: '#d8e6f7',
    windowGlow: '#ffb74d',
    windowCore: '#fff3cc',
    treeFoliage: '#0b2b1e',
    treeFoliageLight: '#174d36',
    iceTop: '#132744',
    iceBottom: '#060d1a',
    mist: '132,168,214',
    ornamentThird: '#39d48b',
  },
  nordic: {
    skyTop: '#020b14',
    skyMid: '#072235',
    skyHorizon: '#15465d',
    moonColor: '#e8fbff',
    moonHalo: '160,235,250',
    auroraPrimary: '72,245,198',
    auroraSecondary: '138,118,255',
    mountainFar: '#0f2d40',
    mountainNear: '#092130',
    mountainSnow: '#88c3d4',
    forestFar: '#081e2c',
    forestMid: '#051621',
    forestNear: '#030d14',
    snowShadow: '#1e4257',
    snowHighlight: '#d2eff7',
    cabinTimber: '#2c2529',
    cabinTimberDark: '#191418',
    cabinRoofSnow: '#e0f4fa',
    windowGlow: '#ffc266',
    windowCore: '#fff6d9',
    treeFoliage: '#092c2c',
    treeFoliageLight: '#15504d',
    iceTop: '#103247',
    iceBottom: '#04101a',
    mist: '122,206,224',
    ornamentThird: '#6be5ff',
  },
  gingerbread: {
    skyTop: '#0d060e',
    skyMid: '#231020',
    skyHorizon: '#4c222d',
    moonColor: '#ffeedb',
    moonHalo: '245,190,152',
    auroraPrimary: '244,162,97',
    auroraSecondary: '214,88,122',
    mountainFar: '#2e1828',
    mountainNear: '#21101d',
    mountainSnow: '#a87f8c',
    forestFar: '#1c0f19',
    forestMid: '#140a11',
    forestNear: '#0c050a',
    snowShadow: '#492b3a',
    snowHighlight: '#ebd4cf',
    cabinTimber: '#4b2416',
    cabinTimberDark: '#2c130b',
    cabinRoofSnow: '#f5e4df',
    windowGlow: '#ffa53b',
    windowCore: '#fff0c2',
    treeFoliage: '#16291b',
    treeFoliageLight: '#28472f',
    iceTop: '#2b1623',
    iceBottom: '#0c050a',
    mist: '209,138,130',
    ornamentThird: '#f4c553',
  },
  silentnight: {
    skyTop: '#030512',
    skyMid: '#0a1230',
    skyHorizon: '#1c2a58',
    moonColor: '#f6f2e2',
    moonHalo: '214,208,242',
    auroraPrimary: '140,178,255',
    auroraSecondary: '235,204,132',
    mountainFar: '#131d40',
    mountainNear: '#0c132e',
    mountainSnow: '#8e9dc7',
    forestFar: '#0a1026',
    forestMid: '#070b1c',
    forestNear: '#040612',
    snowShadow: '#232e54',
    snowHighlight: '#d7def2',
    cabinTimber: '#2e201e',
    cabinTimberDark: '#1b1111',
    cabinRoofSnow: '#e4e8f7',
    windowGlow: '#ffd175',
    windowCore: '#fff9e0',
    treeFoliage: '#0b2126',
    treeFoliageLight: '#173e42',
    iceTop: '#121c3d',
    iceBottom: '#040714',
    mist: '154,168,224',
    ornamentThird: '#f5dd9d',
  },
};

export interface AppSettings {
  themePreset: ThemePreset;
  snowDensity: number; // 0..100
  snowSpeed: number; // 0.2..2.5
  windStrength: number; // -1.5..1.5
  showAurora: boolean;
  showSleigh: boolean;
  twinkleSpeed: number; // 0.2..2.5
  audioReactive: boolean;
  audioSensitivity: number; // 0.5..3.0
  visualizerStyle: VisualizerStyle;
  mouseInteraction: boolean;
  showClock: boolean;
  showSeconds: boolean;
  showCountdown: boolean;
  clockFormat: ClockFormat;
  clockPosition: ClockPosition;
  clockPositionX: number; // 0..100 (%)
  clockPositionY: number; // 0..100 (%)
  taskbarOffset: number; // px
  primaryColor: ColorRGB;
  secondaryColor: ColorRGB;
  fpsLimit: number; // 0 for unlimited
}

export const DEFAULT_SETTINGS: AppSettings = {
  themePreset: 'classic',
  snowDensity: 65,
  snowSpeed: 1.0,
  windStrength: 0.3,
  showAurora: true,
  showSleigh: true,
  twinkleSpeed: 1.0,
  audioReactive: true,
  audioSensitivity: 1.5,
  visualizerStyle: 'garland',
  mouseInteraction: true,
  showClock: true,
  showSeconds: true,
  showCountdown: true,
  clockFormat: '24h',
  clockPosition: 'bottom_left',
  clockPositionX: 50,
  clockPositionY: 12,
  taskbarOffset: 48,
  primaryColor: { r: 255, g: 199, b: 87 }, // warm gold #ffc757
  secondaryColor: { r: 227, g: 61, b: 71 }, // festive crimson #e33d47
  fpsLimit: 0,
};

type SettingsChangeListener = (settings: AppSettings) => void;

class SettingsManager {
  private currentSettings: AppSettings = { ...DEFAULT_SETTINGS };
  private listeners: SettingsChangeListener[] = [];

  constructor() {
    this.parseURLSearchParams();
  }

  public get settings(): Readonly<AppSettings> {
    return this.currentSettings;
  }

  private parseURLSearchParams(): void {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);

    const preset = (params.get('preset') || params.get('themepreset'))?.toLowerCase() as ThemePreset;
    if (preset && preset in PRESET_PALETTES) {
      this.currentSettings.themePreset = preset;
    }

    const snow = params.get('snow') || params.get('snowdensity');
    if (snow !== null) {
      const val = Number(snow);
      if (Number.isFinite(val)) this.currentSettings.snowDensity = Math.max(0, Math.min(100, val));
    }

    const speed = params.get('snowspeed') || params.get('speed');
    if (speed !== null) {
      const val = Number(speed);
      if (Number.isFinite(val)) this.currentSettings.snowSpeed = Math.max(0.2, Math.min(2.5, val));
    }

    const wind = params.get('wind') || params.get('windstrength');
    if (wind !== null) {
      const val = Number(wind);
      if (Number.isFinite(val)) this.currentSettings.windStrength = Math.max(-1.5, Math.min(1.5, val));
    }

    const aurora = params.get('aurora') || params.get('showaurora');
    if (aurora !== null) {
      this.currentSettings.showAurora = aurora !== 'false' && aurora !== '0';
    }

    const sleigh = params.get('sleigh') || params.get('showsleigh');
    if (sleigh !== null) {
      this.currentSettings.showSleigh = sleigh !== 'false' && sleigh !== '0';
    }

    const twinkle = params.get('twinkle') || params.get('twinklespeed');
    if (twinkle !== null) {
      const val = Number(twinkle);
      if (Number.isFinite(val)) this.currentSettings.twinkleSpeed = Math.max(0.2, Math.min(2.5, val));
    }

    const vis = (params.get('visualizer') || params.get('visualizerstyle'))?.toLowerCase() as VisualizerStyle;
    if (vis === 'garland' || vis === 'aurora' || vis === 'off') {
      this.currentSettings.visualizerStyle = vis;
    }

    const clock = params.get('clock') || params.get('showclock');
    if (clock !== null) {
      this.currentSettings.showClock = clock !== 'false' && clock !== '0';
    }

    const seconds = params.get('seconds') || params.get('showseconds');
    if (seconds !== null) {
      this.currentSettings.showSeconds = seconds !== 'false' && seconds !== '0';
    }

    const countdown = params.get('countdown') || params.get('showcountdown');
    if (countdown !== null) {
      this.currentSettings.showCountdown = countdown !== 'false' && countdown !== '0';
    }

    const format = (params.get('clockformat') || params.get('format'))?.toLowerCase() as ClockFormat;
    if (format === '12h' || format === '24h') {
      this.currentSettings.clockFormat = format;
    }

    const pos = (params.get('clockposition') || params.get('pos'))?.toLowerCase() as ClockPosition;
    if (
      pos === 'top_center' ||
      pos === 'top_left' ||
      pos === 'top_right' ||
      pos === 'center' ||
      pos === 'bottom_center' ||
      pos === 'bottom_left' ||
      pos === 'bottom_right' ||
      pos === 'custom'
    ) {
      this.currentSettings.clockPosition = pos;
    }

    const clockX = params.get('clockpositionx') || params.get('x');
    if (clockX !== null) {
      const val = parseFloat(clockX);
      if (Number.isFinite(val)) this.currentSettings.clockPositionX = Math.max(0, Math.min(100, val));
    }

    const clockY = params.get('clockpositiony') || params.get('y');
    if (clockY !== null) {
      const val = parseFloat(clockY);
      if (Number.isFinite(val)) this.currentSettings.clockPositionY = Math.max(0, Math.min(100, val));
    }
  }

  public subscribe(listener: SettingsChangeListener): () => void {
    this.listeners.push(listener);
    listener(this.currentSettings);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  public updateFromWallpaperEngine(properties: WallpaperUserProperties): void {
    let changed = false;

    if (properties.themepreset?.value !== undefined) {
      const preset = String(properties.themepreset.value).toLowerCase() as ThemePreset;
      if (preset in PRESET_PALETTES) {
        this.currentSettings.themePreset = preset;
        changed = true;
      }
    }

    if (properties.snowdensity?.value !== undefined) {
      const val = Number(properties.snowdensity.value);
      if (Number.isFinite(val)) {
        this.currentSettings.snowDensity = Math.max(0, Math.min(100, val));
        changed = true;
      }
    }

    if (properties.snowspeed?.value !== undefined) {
      const val = Number(properties.snowspeed.value);
      if (Number.isFinite(val)) {
        this.currentSettings.snowSpeed = Math.max(0.2, Math.min(2.5, val));
        changed = true;
      }
    }

    if (properties.windstrength?.value !== undefined) {
      const val = Number(properties.windstrength.value);
      if (Number.isFinite(val)) {
        this.currentSettings.windStrength = Math.max(-1.5, Math.min(1.5, val));
        changed = true;
      }
    }

    if (properties.showaurora?.value !== undefined) {
      this.currentSettings.showAurora = Boolean(properties.showaurora.value);
      changed = true;
    }

    if (properties.showsleigh?.value !== undefined) {
      this.currentSettings.showSleigh = Boolean(properties.showsleigh.value);
      changed = true;
    }

    if (properties.twinklespeed?.value !== undefined) {
      const val = Number(properties.twinklespeed.value);
      if (Number.isFinite(val)) {
        this.currentSettings.twinkleSpeed = Math.max(0.2, Math.min(2.5, val));
        changed = true;
      }
    }

    if (properties.audioreactive?.value !== undefined) {
      this.currentSettings.audioReactive = Boolean(properties.audioreactive.value);
      changed = true;
    }

    if (properties.audiosensitivity?.value !== undefined) {
      const val = Number(properties.audiosensitivity.value);
      if (Number.isFinite(val)) {
        this.currentSettings.audioSensitivity = Math.max(0.1, Math.min(5.0, val));
        changed = true;
      }
    }

    if (properties.visualizerstyle?.value !== undefined) {
      const vis = String(properties.visualizerstyle.value).toLowerCase() as VisualizerStyle;
      if (vis === 'garland' || vis === 'aurora' || vis === 'off') {
        this.currentSettings.visualizerStyle = vis;
        changed = true;
      }
    }

    if (properties.mouseinteraction?.value !== undefined) {
      this.currentSettings.mouseInteraction = Boolean(properties.mouseinteraction.value);
      changed = true;
    }

    if (properties.showclock?.value !== undefined) {
      this.currentSettings.showClock = Boolean(properties.showclock.value);
      changed = true;
    }

    if (properties.showseconds?.value !== undefined) {
      this.currentSettings.showSeconds = Boolean(properties.showseconds.value);
      changed = true;
    }

    if (properties.showcountdown?.value !== undefined) {
      this.currentSettings.showCountdown = Boolean(properties.showcountdown.value);
      changed = true;
    }

    if (properties.clockformat?.value !== undefined) {
      const fmt = String(properties.clockformat.value).toLowerCase() as ClockFormat;
      if (fmt === '12h' || fmt === '24h') {
        this.currentSettings.clockFormat = fmt;
        changed = true;
      }
    }

    if (properties.clockposition?.value !== undefined) {
      const pos = String(properties.clockposition.value).toLowerCase() as ClockPosition;
      if (
        pos === 'top_center' ||
        pos === 'top_left' ||
        pos === 'top_right' ||
        pos === 'center' ||
        pos === 'bottom_center' ||
        pos === 'bottom_left' ||
        pos === 'bottom_right' ||
        pos === 'custom'
      ) {
        this.currentSettings.clockPosition = pos;
        changed = true;
      }
    }

    if (properties.clockpositionx?.value !== undefined) {
      const val = Number(properties.clockpositionx.value);
      if (Number.isFinite(val)) {
        this.currentSettings.clockPositionX = Math.max(0, Math.min(100, val));
        changed = true;
      }
    }

    if (properties.clockpositiony?.value !== undefined) {
      const val = Number(properties.clockpositiony.value);
      if (Number.isFinite(val)) {
        this.currentSettings.clockPositionY = Math.max(0, Math.min(100, val));
        changed = true;
      }
    }

    if (properties.taskbaroffset?.value !== undefined) {
      const val = Number(properties.taskbaroffset.value);
      if (Number.isFinite(val)) {
        this.currentSettings.taskbarOffset = Math.max(0, Math.min(200, Math.round(val)));
        changed = true;
      }
    }

    if (properties.primarycolor?.value !== undefined) {
      const parsed = this.parseColor(properties.primarycolor.value);
      if (parsed) {
        this.currentSettings.primaryColor = parsed;
        changed = true;
      }
    }

    if (properties.secondarycolor?.value !== undefined) {
      const parsed = this.parseColor(properties.secondarycolor.value);
      if (parsed) {
        this.currentSettings.secondaryColor = parsed;
        changed = true;
      }
    }

    if (changed) {
      this.notifyListeners();
    }
  }

  public setGlobalFps(fps: number): void {
    const nextFps = Number.isFinite(fps) && fps > 0 ? Math.min(240, Math.max(1, Math.round(fps))) : 0;
    if (this.currentSettings.fpsLimit !== nextFps) {
      this.currentSettings.fpsLimit = nextFps;
      this.notifyListeners();
    }
  }

  private parseColor(rawColor: string | number | boolean): ColorRGB | null {
    if (typeof rawColor !== 'string') return null;

    // Wallpaper Engine format: "r g b" (normalized 0.0 to 1.0)
    const parts = rawColor.trim().split(/\s+/);
    if (parts.length === 3) {
      const r = parseFloat(parts[0]);
      const g = parseFloat(parts[1]);
      const b = parseFloat(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        const scale = r <= 1.0 && g <= 1.0 && b <= 1.0 && (r > 0 || g > 0 || b > 0) ? 255 : 1;
        return {
          r: Math.round(Math.max(0, Math.min(255, r * scale))),
          g: Math.round(Math.max(0, Math.min(255, g * scale))),
          b: Math.round(Math.max(0, Math.min(255, b * scale))),
        };
      }
    }

    // Hex format: #rrggbb or #rgb
    if (rawColor.startsWith('#')) {
      const hex = rawColor.slice(1);
      if (hex.length === 6) {
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
          return { r, g, b };
        }
      } else if (hex.length === 3) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
          return { r, g, b };
        }
      }
    }

    return null;
  }

  private notifyListeners(): void {
    for (const listener of this.listeners) {
      listener(this.currentSettings);
    }
  }
}

export const settingsManager = new SettingsManager();
