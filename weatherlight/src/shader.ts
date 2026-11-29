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
uniform sampler2D uMask;
uniform vec2 uResolution;
uniform vec4 uFrame;     // x: left, y: top, z: width, w: height in normalized image coords
uniform vec4 uSun;       // x: altitude deg, y: east [-1,1], z: cloud [0,1], w: fog [0,1]
uniform vec4 uWeather;   // x: rain [0,1], y: snow (0/1), z: wind [0,1], w: thunder (0/1)
uniform float uTime;

const float PI = 3.14159265359;
const float IMG_ASPECT = 1376.0 / 768.0;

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
  return smoothstep(size, 0.0, dist) * threshold * twinkle;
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
  float aspect,
  float day,
  float twilight,
  float cloud,
  float sunAlt,
  vec2 sunPos,
  vec2 moonPos,
  float flash,
  bool includeStars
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
  float midBand = exp(-pow((h - 0.24) / 0.19, 2.0));
  sky = mix(sky, twiMid, twiAmt * midBand * 0.45);

  // Solar forward-scatter warmth toward sun azimuth
  float sunHorizDist = abs(imgUv.x - sunPos.x);
  float sunAzGlow = exp(-sunHorizDist * 3.4) * exp(-h * 2.8);
  sky += vec3(1.0, 0.56, 0.28) * sunAzGlow * (twiAmt * 0.55 + day * (1.0 - cloud) * 0.14);

  // Crisp stars at night (in image-space aspect so stars stay perfectly round)
  float nightVisibility = clamp((-sunAlt - 3.5) / 11.0, 0.0, 1.0) * (1.0 - cloud * 0.90);
  if (includeStars && nightVisibility > 0.01) {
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
    float disc = smoothstep(0.019, 0.014, dist);
    vec3 sunColor = mix(vec3(1.0, 0.62, 0.30), vec3(1.0, 0.96, 0.86), smoothstep(0.0, 20.0, sunAlt));
    sky += sunColor * corona * sunVis * 0.72;
    sky = mix(sky, vec3(1.0, 0.985, 0.93), disc * sunVis * (1.0 - cloud * 0.5));
  }

  // Moon disc & cool silver halo when sun is low/down
  float moonVis = smoothstep(4.0, -7.0, sunAlt) * (1.0 - cloud * 0.85);
  if (moonVis > 0.005) {
    vec2 dMoon = (imgUv - moonPos) * vec2(IMG_ASPECT, 1.0);
    float dist = length(dMoon);
    float halo = exp(-dist * 11.0) * 0.28 + exp(-dist * 32.0) * 0.28;
    float disc = smoothstep(0.0145, 0.0115, dist);
    // Subtle crescent shadow bite for sculpted look
    float crescent = smoothstep(0.010, 0.0145, length(dMoon - vec2(0.0055, -0.0035)));
    sky += vec3(0.68, 0.81, 1.0) * halo * moonVis;
    sky = mix(sky, vec3(0.94, 0.97, 1.0), disc * mix(0.24, 1.0, crescent) * moonVis);
  }

  // Perspective-projected drifting FBM clouds
  if (cloud > 0.05) {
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
  float sat = mix(0.42, 1.05, day) * (1.0 - cloud * 0.42);
  vec3 graded = mix(vec3(luma), rawColor, sat);

  // Cool nocturnal moonlit jade-indigo grade vs crisp daytime vibrancy
  vec3 nightTint = mix(vec3(0.075, 0.125, 0.205), vec3(0.155, 0.235, 0.345), depth);
  vec3 dayGrade = graded * mix(vec3(0.92, 0.96, 0.98), vec3(1.04, 1.02, 0.98), 1.0 - cloud);
  vec3 nightGrade = graded * nightTint * 1.45;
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
  float yFade = smoothstep(0.0, 0.35, yLocal) * smoothstep(1.0, 0.45, yLocal);
  return smoothstep(0.042, 0.0, xDist) * yFade * (0.30 + 0.70 * fract(rnd.x * 31.7));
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
  return smoothstep(radius, radius * 0.18, dist) * (0.45 + 0.55 * rnd.y);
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

  // Horizon in image coords: ~0.691 across the river
  float horizonV = 0.691 + (imgUv.x - 0.5) * 0.008;
  vec2 sunPos = vec2(0.50 - sunEast * 0.34, horizonV - clamp((sunAlt + 1.5) / 88.0, -0.14, 0.92) * horizonV * 0.92);
  vec2 moonPos = vec2(clamp(0.50 + sunEast * 0.30, 0.16, 0.84), mix(0.36, 0.17, clamp((-sunAlt) / 36.0, 0.0, 1.0)));

  vec4 photoSample = texture2D(uPhoto, imgUv);
  vec4 maskSample = texture2D(uMask, imgUv);
  float skyMask = smoothstep(0.18, 0.76, maskSample.r);
  float waterMask = maskSample.g;
  float depth = maskSample.b;

  vec3 mistColor = mix(vec3(0.085, 0.135, 0.235), mix(vec3(0.66, 0.77, 0.83), vec3(0.46, 0.52, 0.56), cloud), day);
  mistColor = mix(mistColor, vec3(0.92, 0.58, 0.42), twilight * (1.0 - cloud * 0.7) * 0.62);

  // 1. Live sky & mountain grading
  vec3 skyCol = evalSky(imgUv, horizonV, aspect, day, twilight, cloud, sunAlt, sunPos, moonPos, flash, true);
  vec3 landCol = gradeLandscape(photoSample.rgb, depth, day, twilight, cloud, fog, mistColor, flash);
  vec3 sceneCol = mix(landCol, skyCol, skyMask);

  // 2. Silky Guilin valley mist drifting between karst layers (above water)
  float mistBand = exp(-pow((imgUv.y - 0.59) / 0.12, 2.0));
  float mistAmount = mistBand * (1.0 - waterMask) * (0.10 + twilight * 0.20 + fog * 0.68 + uWeather.x * 0.24);
  if (mistAmount > 0.01) {
    float drift = uTime * (0.005 + uWeather.z * 0.016);
    float m1 = fbm(vec2(imgUv.x * 4.5 - drift, imgUv.y * 8.5));
    float m2 = fbm(vec2(imgUv.x * 8.0 + drift * 0.55, imgUv.y * 14.0));
    float mistAlpha = smoothstep(0.32, 0.82, m1 * 0.65 + m2 * 0.35) * mistAmount * (0.35 + depth * 0.65);
    sceneCol = mix(sceneCol, mistColor, clamp(mistAlpha, 0.0, 0.82));
  }

  // 3. Real-time animated Li River water reflections & raindrop ripples
  if (waterMask > 0.01) {
    float waterDist = max(0.003, imgUv.y - horizonV);
    float shoreFade = smoothstep(0.0, 0.06, waterDist);
    float waveSpeed = 0.38 + uWeather.z * 0.85;

    // Anisotropic horizontally-elongated river wave noise (no regular grid artifacts)
    float w1 = noise(vec2(imgUv.x * 24.0 + uTime * waveSpeed * 0.35, imgUv.y * 195.0 - uTime * waveSpeed * 1.4)) - 0.5;
    float w2 = noise(vec2(imgUv.x * 54.0 - uTime * waveSpeed * 0.25, imgUv.y * 340.0 + uTime * waveSpeed * 1.8)) - 0.5;
    float w3 = noise(vec2(imgUv.x * 11.0 + uTime * 0.15, imgUv.y * 78.0 - uTime * 0.45)) - 0.5;
    float waveSlope = w1 * 0.55 + w2 * 0.35 + w3 * 0.30;

    float rippleAmp = (0.0032 + uWeather.z * 0.0045) * shoreFade * (0.45 + waterDist * 2.4);
    vec2 ripple = vec2((w1 * 0.7 + w3 * 0.6) * rippleAmp, (w2 * 0.8 + w1 * 0.5) * rippleAmp * 1.85);

    // Expanding raindrop ripple rings on the river
    if (uWeather.x > 0.02) {
      vec2 rGrid = vec2(imgUv.x * 26.0, waterDist * 48.0);
      vec2 rId = floor(rGrid);
      vec2 rFrac = fract(rGrid) - 0.5;
      vec2 rRnd = hash22(rId);
      float dropPhase = fract(uTime * (0.9 + 0.6 * rRnd.x) + rRnd.y);
      float dRing = length((rFrac - (rRnd - 0.5) * 0.45) * vec2(1.0, 1.9));
      float ringWave = sin((dRing - dropPhase * 0.48) * 42.0)
                     * exp(-abs(dRing - dropPhase * 0.48) * 14.0)
                     * (1.0 - dropPhase)
                     * step(1.0 - uWeather.x * 0.85, rRnd.x);
      ripple += vec2(ringWave * 0.0022, ringWave * 0.0032);
    }

    vec2 reflUv = clamp(vec2(imgUv.x + ripple.x * 1.1, horizonV - waterDist * 0.96 + ripple.y), 0.002, 0.998);
    vec4 reflPhoto = texture2D(uPhoto, reflUv);
    vec4 reflMask = texture2D(uMask, reflUv);
    float reflSkyMask = smoothstep(0.24, 0.68, reflMask.r);
    vec3 reflSky = evalSky(reflUv, horizonV, aspect, day, twilight, cloud, sunAlt, sunPos, moonPos, flash, false);
    vec3 reflLand = gradeLandscape(reflPhoto.rgb, reflMask.b, day, twilight, cloud, fog, mistColor, flash);
    vec3 reflCol = mix(reflLand, reflSky, reflSkyMask);

    // Deep jade-teal river absorption & Fresnel reflection mix
    vec3 riverTint = mix(vec3(0.018, 0.046, 0.072), vec3(0.055, 0.145, 0.145), day);
    riverTint = mix(riverTint, vec3(0.11, 0.13, 0.15), cloud * 0.45);
    float fresnel = mix(0.86, 0.48, smoothstep(0.0, 0.30, waterDist));
    vec3 waterCol = mix(riverTint, reflCol, fresnel);

    // Organic horizontal shimmer glints along sun & moon reflection paths
    float glintMask = smoothstep(0.16, 0.42, waveSlope) * (0.55 + 0.45 * smoothstep(0.08, 0.32, abs(w2)));
    float sunColumn = exp(-pow((imgUv.x - sunPos.x) / (0.042 + waterDist * 0.14), 2.0));
    float sunVis = smoothstep(-4.0, 8.0, sunAlt) * (1.0 - cloud * 0.85);
    vec3 sunGlitter = mix(vec3(1.0, 0.64, 0.32), vec3(1.0, 0.95, 0.82), smoothstep(0.0, 20.0, sunAlt));
    waterCol += sunGlitter * sunColumn * glintMask * sunVis * 0.58 * shoreFade;

    float moonColumn = exp(-pow((imgUv.x - moonPos.x) / (0.028 + waterDist * 0.10), 2.0));
    float moonVis = smoothstep(3.0, -7.0, sunAlt) * (1.0 - cloud * 0.82);
    waterCol += vec3(0.70, 0.83, 1.0) * moonColumn * glintMask * moonVis * 0.46 * shoreFade;

    // Gentle river surface mist near far bend
    if (fog > 0.1) {
      waterCol = mix(waterCol, mistColor, fog * 0.55 * (1.0 - smoothstep(0.0, 0.24, waterDist)));
    }

    sceneCol = mix(sceneCol, waterCol, waterMask);

    // Bamboo raft lantern reflection on the river
    vec2 lanternUv = vec2(0.609, 0.789);
    float lanternActive = clamp(1.0 - day * 0.88 + twilight * 0.55 + fog * 0.35 + cloud * 0.20, 0.0, 1.0);
    float flicker = 0.92 + 0.08 * sin(uTime * 5.3) * cos(uTime * 3.1 + 0.7);
    if (imgUv.y > 0.802 && lanternActive > 0.05) {
      float dx = (imgUv.x - lanternUv.x + ripple.x * 1.9) * IMG_ASPECT;
      float dy = imgUv.y - 0.805;
      float colWidth = 0.011 + dy * 0.11;
      float streak = exp(-pow(dx / colWidth, 2.0)) * exp(-dy * 15.0);
      float rippleBreak = 0.42 + 0.58 * smoothstep(-0.22, 0.25, waveSlope);
      vec3 reflGlow = mix(vec3(1.0, 0.46, 0.12), vec3(1.0, 0.78, 0.36), exp(-dy * 24.0));
      sceneCol += reflGlow * streak * rippleBreak * lanternActive * flicker * waterMask * 1.18;
    }
  }

  // 4. Bamboo raft paper lantern bulb & warm rim bounce on bow
  {
    vec2 lanternUv = vec2(0.609, 0.789);
    float lanternActive = clamp(1.0 - day * 0.88 + twilight * 0.55 + fog * 0.35 + cloud * 0.20, 0.0, 1.0);
    float flicker = 0.92 + 0.08 * sin(uTime * 5.3) * cos(uTime * 3.1 + 0.7);
    vec2 dLantern = (imgUv - lanternUv) * vec2(IMG_ASPECT, 1.0);
    float dist = length(dLantern);
    float core = exp(-dist * 155.0);
    float halo = exp(-dist * 32.0) * 0.42 + exp(-dist * 10.5) * 0.12;
    sceneCol += (vec3(1.0, 0.90, 0.62) * core * 1.45 + vec3(1.0, 0.56, 0.18) * halo) * lanternActive * flicker;
  }

  // 5. Crisp multi-layer rain & snow overlay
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
  float vig = smoothstep(1.18, 0.36, length((vUv - 0.5) * vec2(1.05, 1.0)));
  sceneCol *= mix(0.84, 1.0, vig);

  gl_FragColor = vec4(clamp(sceneCol, 0.0, 1.0), 1.0);
}
`;
