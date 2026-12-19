# Weatherlight

An atmospheric live wallpaper set at **Xingping Bend on the Li River in Guilin, China** (`24.9225, 110.5250`), lit in real time by solar elevation, twilight glow, moonlight, drifting valley mist, animated river reflections, and optional live weather. Solar position is calculated from UTC time, latitude, and longitude using [NOAA's solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) and works year-round and offline.

## Setup

1. Run `pnpm --filter wallpaper-engine-weatherlight build` from the workspace root.
2. Import the built `weatherlight/dist/index.html` as a web wallpaper or link the `dist` directory into your local Wallpaper Engine projects. The build includes `project.json`.
3. Enter a **City or town**, such as `Guilin, China` or `Hangzhou, China`. In Chrome, open the local HTML file and use **Settings**. Existing **Latitude, longitude** values apply when the city field is blank. Guilin (Li River), China is the default.
4. Turn on **Live weather (Open-Meteo)** to enable live cloud cover, fog, rain, snow, and thunderstorm effects. **Show weather status** controls the condition and temperature text.
5. **Rendering quality** (`quality`) controls the maximum canvas edge and pixel density: Low (`low`, 1280 px / 1×), Balanced (`medium`, 1920 px / 1.25×), High (`high`, 2560 px / 1.5×, default), and Ultra (`ultra`, 3840 px / 1.5× on WebGL). Available in Chrome Settings and Wallpaper Engine. Ultra can render a 3840 × 2160 canvas and costs more GPU time. Canvas fallback stays capped at 2560 px.

Live weather sends the configured coordinates directly to [Open-Meteo](https://open-meteo.com/en/docs) roughly every 15 minutes while visible. City lookup includes built-in offline coordinates for major Chinese and international cities (`Guilin`, `Yangshuo`, `Hangzhou`, `Beijing`, `Shanghai`, `Chengdu`, `Zhangjiajie`, `Lijiang`, `London`, `Edinburgh`, `Tokyo`, etc.) and uses [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) for other queries.

## Rendering & Landscape Assets

Two lossless WebP layers are embedded in the standalone build. The **sky** (2172 × 724) drifts behind the transparent skyline of the **landscape** (1672 × 941). Both are regenerated from the Li River composition. Ultra scales the landscape with a cubic filter. The original photo and RGB mask are no longer loaded.

- The live sky adds sun, moon, stars, twilight and weather above the mountain silhouette.
- The river retains the artwork’s natural reflections. Wind and rain move the open water while the raft, lantern pole, banks and reeds stay in place.
- The Canvas fallback composites both layers and caches the result between changes. A missing sky falls back to a gradient.

Hidden or paused wallpapers stop rendering and cancel pending network requests. On resume, animation timing resets and interrupted lookups restart.

## Validation and previews

After building, run `pnpm --filter wallpaper-engine-weatherlight test`. The regression script uses the workspace's Puppeteer installation to open the production HTML directly over `file://`, test offline startup, configured FPS, pause/resume, six viewport sizes, quality bounds, existing listener preservation, context restoration, mocked weather, Canvas fallback, and a failed image. It checks browser console errors and saves day, dusk, night, rain and Ultra 4K previews in `.temp/weatherlight/` at the workspace root. Weather tests use intercepted responses and send no coordinates to external services.

Append `?preview=day` to the browser URL for a fixed daylight view. The normal URL and Wallpaper Engine follow the sun at the configured location.

No linter is configured in this package. Run `typecheck` and `build` along with the browser regression script. Native Wallpaper Engine playback and GPU behavior still require a manual check inside Wallpaper Engine.
