import guilinPhotoUrl from './assets/li-river-guilin.webp';
import guilinMaskUrl from './assets/li-river-mask.webp';
import { fragmentShaderSource, vertexShaderSource } from './shader';
import type { sunPosition } from './solar';
import type { Weather } from './weather';

type Sun = ReturnType<typeof sunPosition>;
type Color = readonly [number, number, number];

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const mix = (a: number, b: number, amount: number) => a + (b - a) * amount;
const mixColor = (a: Color, b: Color, amount: number) =>
  `rgb(${Math.round(mix(a[0], b[0], amount))},${Math.round(mix(a[1], b[1], amount))},${Math.round(mix(a[2], b[2], amount))})`;

interface EnvironmentState {
  altitude: number;
  east: number;
  cloud: number;
  fog: number;
  rain: number;
  snow: number;
  wind: number;
  thunder: number;
}

interface FrameCrop {
  left: number;
  top: number;
  width: number;
  height: number;
}

function computeCoverCrop(
  viewWidth: number,
  viewHeight: number,
  imageWidth: number,
  imageHeight: number,
  panX: number,
  panY: number,
): FrameCrop {
  const viewAspect = viewWidth / Math.max(1, viewHeight);
  const imageAspect = imageWidth / Math.max(1, imageHeight);

  let width = 1;
  let height = 1;
  if (viewAspect > imageAspect) {
    height = imageAspect / viewAspect;
  } else {
    width = viewAspect / imageAspect;
  }

  // Keep central karst valley and bamboo raft lantern visible across ultra-wide and portrait ratios.
  const anchorU = 0.585;
  const anchorV = 0.691;
  const maxLeft = Math.max(0, 1 - width);
  const maxTop = Math.max(0, 1 - height);
  const baseLeft = clamp(anchorU - width * 0.5, 0, maxLeft);
  const baseTop = clamp(anchorV - height * 0.66, 0, maxTop);

  const marginX = Math.min(0.012, maxLeft * 0.5);
  const marginY = Math.min(0.010, maxTop * 0.5);
  return {
    left: clamp(baseLeft + panX * marginX, 0, maxLeft),
    top: clamp(baseTop + panY * marginY, 0, maxTop),
    width,
    height,
  };
}

function loadImage(src: string, onLoad: () => void): HTMLImageElement {
  const image = new Image();
  image.decoding = 'async';
  let done = false;
  const handle = () => {
    if (done || image.naturalWidth === 0) return;
    done = true;
    onLoad();
  };
  image.addEventListener('load', handle, { once: true });
  image.src = src;
  if (image.complete && image.naturalWidth > 0) queueMicrotask(handle);
  return image;
}

export function createScene(canvas: HTMLCanvasElement, onAssetReady?: () => void) {
  let activeCanvas = canvas;
  let width = 1;
  let height = 1;
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let pointerX = 0;
  let pointerY = 0;

  let env: EnvironmentState = {
    altitude: 25,
    east: 0.2,
    cloud: 0.15,
    fog: 0,
    rain: 0,
    snow: 0,
    wind: 0.18,
    thunder: 0,
  };

  let photoReady = false;
  let maskReady = false;
  let glRenderer: WebGLRenderer | undefined;
  let fallbackRenderer: Fallback2DRenderer | undefined;
  let contextLost = false;

  const photo = loadImage(guilinPhotoUrl, () => {
    photoReady = photo.naturalWidth > 0;
    if (photoReady && glRenderer && !glRenderer.uploadPhoto(photo)) {
      switchTo2DFallback();
    }
    onAssetReady?.();
  });

  const mask = loadImage(guilinMaskUrl, () => {
    maskReady = mask.naturalWidth > 0;
    if (maskReady && glRenderer && !glRenderer.uploadMask(mask)) {
      switchTo2DFallback();
    }
    onAssetReady?.();
  });

  function switchTo2DFallback() {
    glRenderer?.dispose();
    glRenderer = undefined;
    // A canvas bound to a WebGL context cannot return a 2D context, so swap in a fresh canvas.
    if (!activeCanvas.getContext('2d', { alpha: false })) {
      const replacement = activeCanvas.cloneNode(false) as HTMLCanvasElement;
      activeCanvas.replaceWith(replacement);
      activeCanvas = replacement;
    }
    fallbackRenderer = new Fallback2DRenderer(activeCanvas, photo);
    fallbackRenderer.resize(width, height);
    fallbackRenderer.setEnvironment(env);
  }

  function initWebGL(): WebGLRenderer | undefined {
    try {
      const gl = activeCanvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'default',
        preserveDrawingBuffer: false,
      });
      if (!gl) return undefined;

      const renderer = new WebGLRenderer(gl);
      if (photoReady && !renderer.uploadPhoto(photo)) {
        renderer.dispose();
        return undefined;
      }
      if (maskReady && !renderer.uploadMask(mask)) {
        renderer.dispose();
        return undefined;
      }
      return renderer;
    } catch {
      return undefined;
    }
  }

  glRenderer = initWebGL();
  if (!glRenderer) {
    switchTo2DFallback();
  }

  activeCanvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
  });

  activeCanvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    glRenderer = initWebGL();
    if (!glRenderer && !fallbackRenderer) {
      switchTo2DFallback();
    }
    onAssetReady?.();
  });

  function setPointer(nx: number, ny: number) {
    pointerTargetX = clamp(nx, -1, 1);
    pointerTargetY = clamp(ny, -1, 1);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, 2560 / Math.max(innerWidth, innerHeight, 1));
    width = activeCanvas.width = Math.max(1, Math.round(innerWidth * dpr));
    height = activeCanvas.height = Math.max(1, Math.round(innerHeight * dpr));
    glRenderer?.resize(width, height);
    fallbackRenderer?.resize(width, height);
  }

  function setEnvironment(sun: Sun, weather?: Weather) {
    const cloud = clamp((weather?.cloud ?? 15) / 100);
    const code = weather?.code ?? 0;
    const fog = code === 45 || code === 48 ? 1 : 0;
    const snow = (code >= 71 && code <= 77) || code === 85 || code === 86 ? 1 : 0;
    const thunder = code >= 95 ? 1 : 0;
    const rain = code >= 51 ? clamp(0.22 + (weather?.precipitation ?? 0) * 1.05) : 0;
    const wind = clamp((weather?.wind ?? 8) / 45);

    env = {
      altitude: sun.altitude,
      east: sun.east,
      cloud,
      fog,
      rain,
      snow,
      wind,
      thunder,
    };

    fallbackRenderer?.setEnvironment(env);
  }

  function draw(time: number) {
    pointerX += (pointerTargetX - pointerX) * 0.06;
    pointerY += (pointerTargetY - pointerY) * 0.06;

    const imgW = photoReady ? photo.naturalWidth : 1376;
    const imgH = photoReady ? photo.naturalHeight : 768;
    const crop = computeCoverCrop(width, height, imgW, imgH, pointerX, pointerY);

    if (glRenderer) {
      if (contextLost || !photoReady || !maskReady) return;
      glRenderer.draw(width, height, crop, env, time);
      return;
    }

    fallbackRenderer?.draw(time, crop, env, photoReady);
  }

  return { resize, setEnvironment, setPointer, draw };
}

class WebGLRenderer {
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;
  private readonly buffer: WebGLBuffer;
  private readonly photoTexture: WebGLTexture;
  private readonly maskTexture: WebGLTexture;
  private readonly uPhoto: WebGLUniformLocation | null;
  private readonly uMask: WebGLUniformLocation | null;
  private readonly uResolution: WebGLUniformLocation | null;
  private readonly uFrame: WebGLUniformLocation | null;
  private readonly uSun: WebGLUniformLocation | null;
  private readonly uWeather: WebGLUniformLocation | null;
  private readonly uTime: WebGLUniformLocation | null;
  private photoUploaded = false;
  private maskUploaded = false;

  constructor(gl: WebGLRenderingContext) {
    this.gl = gl;

    const vs = compileShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    const program = gl.createProgram();
    if (!program) throw new Error('Failed to create WebGL program.');
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program) || 'Program link failed.';
      gl.deleteProgram(program);
      throw new Error(info);
    }
    this.program = program;

    const buffer = gl.createBuffer();
    if (!buffer) throw new Error('Failed to create vertex buffer.');
    this.buffer = buffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    this.photoTexture = createTexture(gl);
    this.maskTexture = createTexture(gl);

    this.uPhoto = gl.getUniformLocation(program, 'uPhoto');
    this.uMask = gl.getUniformLocation(program, 'uMask');
    this.uResolution = gl.getUniformLocation(program, 'uResolution');
    this.uFrame = gl.getUniformLocation(program, 'uFrame');
    this.uSun = gl.getUniformLocation(program, 'uSun');
    this.uWeather = gl.getUniformLocation(program, 'uWeather');
    this.uTime = gl.getUniformLocation(program, 'uTime');

    gl.useProgram(program);
    gl.uniform1i(this.uPhoto, 0);
    gl.uniform1i(this.uMask, 1);
  }

  uploadPhoto(image: HTMLImageElement): boolean {
    if (!image.complete || image.naturalWidth === 0) return false;
    try {
      this.gl.activeTexture(this.gl.TEXTURE0);
      this.gl.bindTexture(this.gl.TEXTURE_2D, this.photoTexture);
      this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, image);
      this.photoUploaded = true;
      return true;
    } catch {
      return false;
    }
  }

  uploadMask(image: HTMLImageElement): boolean {
    if (!image.complete || image.naturalWidth === 0) return false;
    try {
      this.gl.activeTexture(this.gl.TEXTURE1);
      this.gl.bindTexture(this.gl.TEXTURE_2D, this.maskTexture);
      this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, image);
      this.maskUploaded = true;
      return true;
    } catch {
      return false;
    }
  }

  resize(width: number, height: number) {
    this.gl.viewport(0, 0, width, height);
  }

  draw(
    width: number,
    height: number,
    crop: FrameCrop,
    env: EnvironmentState,
    time: number,
  ): boolean {
    if (!this.photoUploaded || !this.maskUploaded || this.gl.isContextLost()) {
      return false;
    }
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uResolution, width, height);
    gl.uniform4f(this.uFrame, crop.left, crop.top, crop.width, crop.height);
    gl.uniform4f(this.uSun, env.altitude, env.east, env.cloud, env.fog);
    gl.uniform4f(this.uWeather, env.rain, env.snow, env.wind, env.thunder);
    gl.uniform1f(this.uTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  dispose() {
    this.gl.deleteTexture(this.photoTexture);
    this.gl.deleteTexture(this.maskTexture);
    this.gl.deleteBuffer(this.buffer);
    this.gl.deleteProgram(this.program);
  }
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Shader compile failed.';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createTexture(gl: WebGLRenderingContext): WebGLTexture {
  const texture = gl.createTexture();
  if (!texture) throw new Error('Failed to create texture.');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const placeholder = new Uint8Array([16, 26, 40, 255]);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, placeholder);
  return texture;
}

/** Graceful Canvas 2D fallback used when WebGL is unavailable or before textures decode. */
class Fallback2DRenderer {
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly photo: HTMLImageElement;
  private readonly particles: Array<[number, number, number]>;
  private width = 1;
  private height = 1;
  private env?: EnvironmentState;

  constructor(canvas: HTMLCanvasElement, photo: HTMLImageElement) {
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.photo = photo;

    let seed = 8821;
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    this.particles = Array.from({ length: 180 }, () => [rand(), rand(), rand()]);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  setEnvironment(env: EnvironmentState) {
    this.env = env;
  }

  draw(time: number, crop: FrameCrop, env: EnvironmentState, photoReady: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    const state = this.env ?? env;
    const day = clamp((state.altitude + 6) / 16);
    const twilight = clamp(1 - Math.abs(state.altitude + 0.5) / 10.5);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height * 0.7);
    skyGrad.addColorStop(0, mixColor([8, 16, 36], [52, 114, 168], day * (1 - state.cloud * 0.55)));
    skyGrad.addColorStop(
      1,
      twilight > 0.25
        ? mixColor([36, 56, 86], [246, 152, 100], twilight * (1 - state.cloud * 0.65))
        : mixColor([22, 36, 62], [186, 214, 224], day),
    );
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    if (photoReady) {
      const sx = crop.left * this.photo.naturalWidth;
      const sy = crop.top * this.photo.naturalHeight;
      const sw = crop.width * this.photo.naturalWidth;
      const sh = crop.height * this.photo.naturalHeight;
      ctx.save();
      ctx.filter = `brightness(${mix(0.28, 1.0, day) * (1 - state.cloud * 0.25)}) saturate(${mix(0.55, 1.04, day)})`;
      ctx.drawImage(this.photo, sx, sy, sw, sh, 0, 0, this.width, this.height);
      ctx.restore();

      // Lantern warm glow in 2D fallback
      const lanternX = ((0.609 - crop.left) / crop.width) * this.width;
      const lanternY = ((0.789 - crop.top) / crop.height) * this.height;
      const lanternStrength = clamp(1 - day * 0.88 + twilight * 0.5 + state.fog * 0.3);
      if (lanternStrength > 0.05) {
        const radius = Math.min(this.width, this.height) * 0.09;
        const glow = ctx.createRadialGradient(lanternX, lanternY, 0, lanternX, lanternY, radius);
        glow.addColorStop(0, `rgba(255, 228, 145, ${0.85 * lanternStrength})`);
        glow.addColorStop(0.35, `rgba(255, 140, 48, ${0.35 * lanternStrength})`);
        glow.addColorStop(1, 'rgba(255, 120, 30, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lanternX, lanternY, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (state.rain > 0.02) {
      const snow = state.snow > 0.5;
      ctx.beginPath();
      for (let i = 0; i < this.particles.length * state.rain; i++) {
        const [x, y, size] = this.particles[i];
        const fall = y + time * (snow ? 0.06 : 1.15) * (0.45 + size);
        const px = ((x + fall * state.wind * 0.17) % 1) * this.width;
        const py = (fall % 1) * this.height;
        if (snow) {
          ctx.moveTo(px + 1 + size * 1.8, py);
          ctx.arc(px, py, 1 + size * 1.8, 0, Math.PI * 2);
        } else {
          const len = 6 + size * 16;
          ctx.moveTo(px, py);
          ctx.lineTo(px + state.wind * len * 0.5, py + len);
        }
      }
      ctx.globalAlpha = snow ? 0.65 : 0.35;
      ctx.strokeStyle = '#cfe4f2';
      ctx.fillStyle = '#e8f3fa';
      if (snow) ctx.fill();
      else ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}
