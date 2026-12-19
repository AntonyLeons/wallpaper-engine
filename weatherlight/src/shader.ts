export const vertexShaderSource = `
attribute vec2 aPosition;
varying vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const fragmentShaderSource = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uPhoto;
uniform sampler2D uSky;
uniform vec2 uResolution;
uniform vec4 uFrame;     // x: left, y: top, z: width, w: height in normalized image coords
uniform vec4 uSun;       // x: altitude deg, y: east [-1,1], z: cloud [0,1], w: fog [0,1]
uniform vec4 uWeather;   // x: rain [0,1], y: snow (0/1), z: wind [0,1], w: thunder (0/1)
uniform float uTime;

const vec2 IMAGE_SIZE = vec2(1672.0, 941.0);
const float IMG_ASPECT = IMAGE_SIZE.x / IMAGE_SIZE.y;
const vec2 LANTERN = vec2(0.6105, 0.783);

float square(float x) { return x * x; }

// Five bilinear taps approximate Catmull-Rom reconstruction when magnified.
// Dropping the four small corner weights requires normalising the result.
vec4 landscape(vec2 uv) {
  float scale = uResolution.y / (IMAGE_SIZE.y * uFrame.w);
  if (scale < 1.25 || uv.y < 0.24) return texture2D(uPhoto, uv);
  vec2 p = uv * IMAGE_SIZE;
  vec2 center = floor(p - 0.5) + 0.5;
  vec2 f = p - center;
  vec2 a = -0.5 * f * (1.0 - f) * (1.0 - f);
  vec2 d = -0.5 * f * f * (1.0 - f);
  vec2 mid = 1.0 - a - d;
  vec2 c = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 m = (center + c / mid) / IMAGE_SIZE;
  vec2 lo = (center - 1.0) / IMAGE_SIZE;
  vec2 hi = (center + 2.0) / IMAGE_SIZE;
  vec4 sum = texture2D(uPhoto, m) * mid.x * mid.y;
  sum += texture2D(uPhoto, vec2(lo.x, m.y)) * a.x * mid.y;
  sum += texture2D(uPhoto, vec2(hi.x, m.y)) * d.x * mid.y;
  sum += texture2D(uPhoto, vec2(m.x, lo.y)) * mid.x * a.y;
  sum += texture2D(uPhoto, vec2(m.x, hi.y)) * mid.x * d.y;
  return clamp(sum / (mid.x + mid.y - mid.x * mid.y), 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * noise(p);
    p = rot * p * 2.04 + vec2(13.1, 7.7);
    amp *= 0.5;
  }
  return value;
}

float starLayer(vec2 uv, float scale, float time) {
  vec2 gv = fract(uv * scale) - 0.5;
  vec2 id = floor(uv * scale);
  vec2 rnd = hash22(id);
  vec2 pos = gv - (rnd - 0.5) * 0.72;
  float dist = length(pos);
  float threshold = step(0.84, rnd.x);
  float twinkle = 0.65 + 0.35 * sin(time * (1.4 + rnd.y * 2.6) + rnd.x * 40.0);
  float size = 0.032 + 0.045 * rnd.y;
  return (1.0 - smoothstep(0.0, size, dist)) * threshold * twinkle;
}

float lightningPulse(float t) {
  float cycle = mod(t, 19.0);
  float a = smoothstep(0.0, 0.04, cycle) * (1.0 - smoothstep(0.04, 0.22, cycle));
  float b = smoothstep(0.28, 0.31, cycle) * (1.0 - smoothstep(0.31, 0.52, cycle));
  return (a * 0.75 + b) * uWeather.w;
}

vec3 evalSky(
  vec2 imgUv,
  float horizonV,
  float day,
  float twilight,
  float cloud,
  float sunAlt,
  vec2 sunPos,
  vec2 moonPos,
  float flash
) {
  float h = clamp((horizonV - imgUv.y) / max(horizonV, 0.001), 0.0, 1.0);
  float storm = smoothstep(0.55, 0.95, cloud);

  // Sky palette: deep indigo night -> warm apricot/rose twilight -> crisp Guilin azure day
  vec3 nightZenith = vec3(0.024, 0.048, 0.118);
  vec3 nightHorizon = vec3(0.078, 0.129, 0.235);
  vec3 dayZenith = mix(vec3(0.155, 0.405, 0.675), vec3(0.225, 0.285, 0.345), storm);
  vec3 dayHorizon = mix(vec3(0.720, 0.845, 0.895), vec3(0.475, 0.530, 0.575), storm);

  vec3 zenith = mix(nightZenith, dayZenith, day);
  vec3 horizonCol = mix(nightHorizon, dayHorizon, day);

  // Twilight rose & warm amber band
  vec3 twiZenith = vec3(0.115, 0.145, 0.305);
  vec3 twiMid = vec3(0.755, 0.375, 0.425);
  vec3 twiHoriz = vec3(0.995, 0.585, 0.345);
  float twiAmt = twilight * (1.0 - storm * 0.75);

  zenith = mix(zenith, twiZenith, twiAmt * 0.68);
  horizonCol = mix(horizonCol, twiHoriz, twiAmt * 0.88);

  vec3 sky = mix(horizonCol, zenith, pow(h, 0.62));
  float midBand = exp(-square((h - 0.24) / 0.19));
  sky = mix(sky, twiMid, twiAmt * midBand * 0.45);

  // Pan the cloud photograph independently. Overscan keeps its edges off screen.
  float drift = 0.026 * sin(uTime * (0.018 + 0.025 * uWeather.z));
  vec2 skyUv = vec2(0.5 + (imgUv.x - 0.5) * 0.94 + drift, imgUv.y * 2.82 / IMG_ASPECT);
  vec3 cirrus = texture2D(uSky, skyUv).rgb;
  float clear = (1.0 - storm) * (1.0 - twiAmt);
  sky = mix(sky, cirrus, day * clear * 0.88);
  // Blue-white wisps catch the last light as the underlying sky turns rose.
  float wisps = 1.0 - smoothstep(0.035, 0.19, cirrus.b - cirrus.r);
  sky += vec3(0.18, 0.105, 0.055) * wisps * twiAmt * smoothstep(0.19, 0.50, h);

  // Solar forward-scatter warmth toward sun azimuth
  float sunHorizDist = abs(imgUv.x - sunPos.x);
  float sunAzGlow = exp(-sunHorizDist * 3.4) * exp(-h * 2.8);
  sky += vec3(1.0, 0.56, 0.28) * sunAzGlow * (twiAmt * 0.55 + day * (1.0 - cloud) * 0.14);

  // Crisp stars at night (in image-space aspect so stars stay perfectly round)
  float nightVisibility = clamp((-sunAlt - 3.5) / 11.0, 0.0, 1.0) * (1.0 - cloud * 0.90);
  if (nightVisibility > 0.01) {
    vec2 starUv = vec2(imgUv.x * IMG_ASPECT, imgUv.y);
    float s = starLayer(starUv, 26.0, uTime) * 0.95
            + starLayer(starUv + vec2(4.2, 1.7), 52.0, uTime * 1.15) * 0.60;
    float upperFade = smoothstep(0.05, 0.45, h);
    sky += vec3(0.88, 0.93, 1.0) * s * nightVisibility * upperFade;
  }

  // Sun disc & Mie corona
  float sunVis = smoothstep(-5.0, 4.0, sunAlt) * (1.0 - cloud * 0.88);
  if (sunVis > 0.005) {
    vec2 dSun = (imgUv - sunPos) * vec2(IMG_ASPECT, 1.0);
    float dist = length(dSun);
    float corona = exp(-dist * 7.5) * 0.45 + exp(-dist * 24.0) * 0.55;
    float disc = 1.0 - smoothstep(0.014, 0.019, dist);
    vec3 sunColor = mix(vec3(1.0, 0.62, 0.30), vec3(1.0, 0.96, 0.86), smoothstep(0.0, 20.0, sunAlt));
    sky += sunColor * corona * sunVis * 0.72;
    sky = mix(sky, vec3(1.0, 0.985, 0.93), disc * sunVis * (1.0 - cloud * 0.5));
  }

  // Moon disc & cool silver halo when sun is low/down
  float moonVis = (1.0 - smoothstep(-7.0, 4.0, sunAlt)) * (1.0 - cloud * 0.85);
  if (moonVis > 0.005) {
    vec2 dMoon = (imgUv - moonPos) * vec2(IMG_ASPECT, 1.0);
    float dist = length(dMoon);
    float halo = exp(-dist * 11.0) * 0.28 + exp(-dist * 32.0) * 0.28;
    float disc = 1.0 - smoothstep(0.0115, 0.0145, dist);
    // Subtle crescent shadow bite for sculpted look
    float crescent = smoothstep(0.010, 0.0145, length(dMoon - vec2(0.0055, -0.0035)));
    sky += vec3(0.68, 0.81, 1.0) * halo * moonVis;
    sky = mix(sky, vec3(0.94, 0.97, 1.0), disc * mix(0.24, 1.0, crescent) * moonVis);
  }

  // Perspective-projected drifting FBM clouds
  if (cloud > 0.20) {
    float windSpeed = 0.006 + uWeather.z * 0.028;
    float persp = 1.0 / (h + 0.14);
    vec2 cloudUv = vec2((imgUv.x - 0.5) * persp * 1.45 + uTime * windSpeed, persp * 0.75);
    float n1 = fbm(cloudUv * 1.35);
    float n2 = fbm(cloudUv * 2.8 - vec2(uTime * windSpeed * 0.6, 0.0));
    float density = n1 * 0.68 + n2 * 0.32;
    float cov = mix(0.76, 0.30, cloud);
    float cloudMask = smoothstep(cov, cov + 0.24, density) * smoothstep(0.01, 0.16, h);

    vec3 cloudDark = mix(vec3(0.08, 0.12, 0.21), vec3(0.32, 0.36, 0.41), day);
    vec3 cloudLit = mix(vec3(0.24, 0.30, 0.44), vec3(0.95, 0.96, 0.97), day);
    cloudLit = mix(cloudLit, vec3(1.0, 0.66, 0.44), twiAmt * 0.78);
    cloudDark = mix(cloudDark, vec3(0.46, 0.27, 0.35), twiAmt * 0.55);

    // Cloud underside vs sunlit top + distant lightning pulse
    float shade = smoothstep(0.25, 0.85, n2 + h * 0.25);
    vec3 cloudCol = mix(cloudDark, cloudLit, shade);
    cloudCol += vec3(0.74, 0.84, 1.0) * flash * (0.45 + n2 * 0.75);

    sky = mix(sky, cloudCol, cloudMask * mix(0.38, 0.92, cloud));
  }

  sky += vec3(0.65, 0.78, 1.0) * flash * 0.12;
  return sky;
}

vec3 gradeLandscape(
  vec3 rawColor,
  float depth,
  float day,
  float twilight,
  float cloud,
  float fog,
  vec3 mistColor,
  float flash
) {
  float luma = dot(rawColor, vec3(0.299, 0.587, 0.114));
  float sat = mix(0.42, 0.91, day) * (1.0 - cloud * 0.42);
  vec3 graded = mix(vec3(luma), rawColor, sat);

  // Cool nocturnal moonlit jade-indigo grade vs crisp daytime vibrancy
  vec3 nightTint = mix(vec3(0.075, 0.125, 0.205), vec3(0.155, 0.235, 0.345), depth);
  vec3 dayGrade = graded * mix(vec3(0.75, 0.8, 0.86), vec3(1.02, 1.0, 0.98), 1.0 - cloud);
  vec3 nightGrade = graded * nightTint * 1.65;
  vec3 col = mix(nightGrade, dayGrade, day);

  // Twilight golden-peach warmth on distant karst spires
  float twiWarm = twilight * (1.0 - cloud * 0.65);
  col += vec3(0.32, 0.14, 0.05) * twiWarm * (0.18 + depth * 0.55) * smoothstep(0.15, 0.75, luma);

  // Aerial perspective haze matching horizon atmosphere
  float haze = depth * (0.14 + fog * 0.62 + twiWarm * 0.22 + (1.0 - day) * 0.10);
  col = mix(col, mistColor, clamp(haze, 0.0, 0.88));
  col += vec3(0.62, 0.74, 0.98) * flash * (0.06 + depth * 0.14);
  return col;
}

float rainStreaks(vec2 uv, float wind, float time, float scale, float speed) {
  float tilt = -0.14 - wind * 0.26;
  vec2 p = vec2(uv.x + uv.y * tilt, uv.y) * vec2(scale * 1.9, scale * 0.36);
  p.y -= time * speed;
  vec2 id = floor(p);
  vec2 f = fract(p);
  vec2 rnd = hash22(id);
  if (rnd.x < 0.74) return 0.0;
  float xCenter = 0.15 + 0.7 * rnd.y;
  float yStart = fract(rnd.x * 13.7) * 0.45;
  float dropLen = 0.28 + 0.24 * fract(rnd.y * 19.3);
  float yLocal = (f.y - yStart) / dropLen;
  if (yLocal < 0.0 || yLocal > 1.0) return 0.0;
  float xDist = abs(f.x - xCenter);
  float yFade = smoothstep(0.0, 0.35, yLocal) * (1.0 - smoothstep(0.45, 1.0, yLocal));
  return (1.0 - smoothstep(0.0, 0.042, xDist)) * yFade * (0.30 + 0.70 * fract(rnd.x * 31.7));
}

float snowFlakes(vec2 uv, float wind, float time, float scale, float speed) {
  vec2 p = uv * scale;
  p.y -= time * speed;
  p.x -= time * (0.08 + wind * 0.35) + sin(p.y * 1.3 + time) * 0.22;
  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  vec2 rnd = hash22(id);
  if (rnd.x < 0.68) return 0.0;
  float dist = length(f - (rnd - 0.5) * 0.55);
  float radius = 0.09 + 0.11 * rnd.y;
  return (1.0 - smoothstep(radius * 0.18, radius, dist)) * (0.45 + 0.55 * rnd.y);
}

void main() {
  vec2 screenTopDown = vec2(vUv.x, 1.0 - vUv.y);
  vec2 imgUv = clamp(uFrame.xy + screenTopDown * uFrame.zw, 0.001, 0.999);
  float aspect = uResolution.x / max(uResolution.y, 1.0);

  float sunAlt = uSun.x;
  float sunEast = uSun.y;
  float cloud = uSun.z;
  float fog = uSun.w;

  float day = clamp((sunAlt + 6.0) / 16.0, 0.0, 1.0);
  float twilight = clamp(1.0 - abs(sunAlt + 0.5) / 10.5, 0.0, 1.0);
  float flash = lightningPulse(uTime);

  const float horizonV = 0.693;
  vec2 sunPos = vec2(0.50 - sunEast * 0.34, horizonV - clamp((sunAlt + 1.5) / 88.0, -0.14, 0.92) * horizonV * 0.92);
  vec2 moonPos = vec2(0.50 + sunEast * 0.30, mix(0.36, 0.17, clamp(-sunAlt / 36.0, 0.0, 1.0)));

  // Keep the photograph's own reflections. Displace only open water, fading
  // smoothly to zero at the banks, the mooring and the near reeds.
  float water = smoothstep(0.702, 0.755, imgUv.y - 0.06 * smoothstep(0.78, 1.0, imgUv.x));
  float nearBank = smoothstep(0.865, 0.91, imgUv.y) * smoothstep(0.46, 0.55, imgUv.x);
  vec2 raft = abs(imgUv - vec2(0.707, 0.801)) - vec2(0.104, 0.048);
  water *= (1.0 - nearBank) * smoothstep(0.0, 0.026, max(raft.x, raft.y));
  vec2 uv = imgUv;
  float wave = 0.0;
  if (water > 0.0) {
    float t = uTime * (0.34 + uWeather.z * 0.95);
    float swell = noise(imgUv * vec2(18.0, 170.0) + vec2(t * 0.30, -t)) - 0.5;
    float chop = noise(imgUv * vec2(44.0, 380.0) + vec2(-t * 0.5, t * 1.6)) - 0.5;
    wave = swell + 0.55 * chop;
    if (uWeather.x > 0.02 && uWeather.y < 0.5) {
      vec2 grid = imgUv * vec2(35.0, 67.0);
      vec2 rnd = hash22(floor(grid));
      float phase = fract(uTime * (0.9 + 0.6 * rnd.x) + rnd.y);
      float ring = length((fract(grid) - 0.5 - (rnd - 0.5) * 0.38) * vec2(1.0, 1.9)) - phase * 0.31;
      wave += sin(ring * 58.0) * exp(-abs(ring) * 22.0) * (1.0 - phase) * uWeather.x;
    }
    uv += vec2(swell * 0.55, wave) * (0.0014 + 0.003 * uWeather.z) * water;
  }

  vec4 layer = landscape(uv);
  // WebGL interpolates premultiplied pixels. Recover straight colour for grading.
  float opacity = smoothstep(0.06, 0.94, layer.a);
  vec3 sceneCol = vec3(0.0);
  if (opacity < 1.0) {
    sceneCol = evalSky(imgUv, horizonV, day, twilight, cloud, sunAlt, sunPos, moonPos, flash);
  }
  if (opacity > 0.0) {
    vec3 base = min(layer.rgb / max(layer.a, 0.001), vec3(1.0));
    float valley = 1.0 - smoothstep(0.02, 0.40, abs(imgUv.x - 0.565));
    float depth = smoothstep(0.015, 0.205, base.b - base.r) * (0.45 + 0.55 * valley);
    depth *= 1.0 - smoothstep(0.62, 0.70, imgUv.y);
    vec3 mistColor = mix(vec3(0.085, 0.135, 0.235), mix(vec3(0.73, 0.82, 0.88), vec3(0.46, 0.52, 0.56), cloud), day);
    mistColor = mix(mistColor, vec3(0.92, 0.58, 0.42), twilight * (1.0 - cloud * 0.7) * 0.62);
    vec3 land = gradeLandscape(base, depth, day, twilight, cloud, fog, mistColor, flash);
    float mist = exp(-square((imgUv.y - 0.612) / 0.087)) * (0.12 + twilight * 0.23 + fog * 0.65 + uWeather.x * 0.24);
    if (mist > 0.015) {
      float drift = uTime * (0.007 + uWeather.z * 0.022);
      float wisp = fbm(imgUv * vec2(5.0, 12.0) - vec2(drift, 0.0));
      land = mix(land, mistColor, mist * smoothstep(0.2, 0.8, wisp) * (0.3 + 0.7 * valley));
    }
    sceneCol = mix(sceneCol, land, opacity);
  }

  float lantern = clamp(1.0 - day + twilight * 0.35 + fog * 0.3, 0.0, 1.0);
  lantern *= 0.96 + 0.04 * sin(uTime * 5.3) * cos(uTime * 3.1);
  if (imgUv.y > horizonV) {
    float lightX = mix(moonPos.x, sunPos.x, day);
    float path = exp(-square((imgUv.x - lightX) / 0.062));
    float glint = smoothstep(0.21, 0.56, wave) * water * (1.0 - cloud * 0.92);
    sceneCol += mix(vec3(0.13, 0.17, 0.21), vec3(0.16, 0.14, 0.09), day) * path * glint;
    float reflectedSky = smoothstep(0.38, 0.91, layer.b) * smoothstep(0.70, 0.79, imgUv.y);
    sceneCol += vec3(0.23, 0.055, -0.025) * twilight * reflectedSky * (1.0 - cloud * 0.8);
    if (lantern > 0.001) {
      vec2 d = (imgUv - LANTERN) * vec2(IMG_ASPECT, 1.0);
      float core = exp(-dot(d, d) * 8200.0);
      float glow = exp(-length(d) * 34.0);
      sceneCol += (vec3(1.0, 0.84, 0.51) * core + vec3(0.58, 0.27, 0.078) * glow) * lantern;
      float reflection = exp(-square((d.x + wave * 0.010) / 0.014) - square((imgUv.y - 0.908) / 0.041));
      sceneCol += vec3(0.93, 0.50, 0.14) * reflection * (0.45 + wave * 0.42) * lantern;
    }
  }

  // Crisp multi-layer rain & snow overlay
  if (uWeather.x > 0.02) {
    vec2 sUv = vec2(screenTopDown.x * aspect, screenTopDown.y);
    if (uWeather.y > 0.5) {
      float snow = snowFlakes(sUv, uWeather.z, uTime, 13.0, 0.10) * 0.75
                 + snowFlakes(sUv + vec2(3.1, 7.4), uWeather.z, uTime, 22.0, 0.07) * 0.48;
      sceneCol += vec3(0.86, 0.92, 0.98) * snow * clamp(uWeather.x * 1.35, 0.25, 1.0) * (0.45 + 0.55 * day);
    } else {
      float r1 = rainStreaks(sUv, uWeather.z, uTime, 38.0, 2.55);
      float r2 = rainStreaks(sUv + vec2(5.7, 2.3), uWeather.z, uTime, 58.0, 1.95) * 0.55;
      float drops = (r1 + r2) * uWeather.x;
      vec3 rainCol = mix(vec3(0.45, 0.58, 0.72), vec3(0.78, 0.86, 0.92), day);
      sceneCol = mix(sceneCol, rainCol, clamp(drops * 0.42, 0.0, 0.55));
    }
  }

  // Gentle edge vignette for framing depth
  float vig = 1.0 - smoothstep(0.36, 1.18, length((vUv - 0.5) * vec2(1.05, 1.0)));
  sceneCol *= mix(0.84, 1.0, vig);

  gl_FragColor = vec4(clamp(sceneCol, 0.0, 1.0), 1.0);
}
`;
