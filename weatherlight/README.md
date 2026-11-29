# Weatherlight

An atmospheric live wallpaper set at **Xingping Bend on the Li River in Guilin, China** (`24.9225, 110.5250`), lit in real time by solar elevation, twilight glow, moonlight, drifting valley mist, animated river reflections, and optional live weather. Solar position is calculated from UTC time, latitude, and longitude using [NOAA's solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) and works year-round and offline.

## Setup

1. Run `pnpm --filter wallpaper-engine-weatherlight build` from the workspace root.
2. Import the built `weatherlight/dist/index.html` as a web wallpaper or link the `dist` directory into your local Wallpaper Engine projects. The build includes `project.json`.
3. Enter a **City or town**, such as `Guilin, China` or `Hangzhou, China`. In Chrome, open the local HTML file and use **Settings**. Existing **Latitude, longitude** values apply when the city field is blank. Guilin (Li River), China is the default.
4. Turn on **Live weather (Open-Meteo)** to enable live cloud cover, fog, rain, snow, and thunderstorm effects. **Show weather status** controls the condition and temperature text.

Live weather sends the configured coordinates directly to [Open-Meteo](https://open-meteo.com/en/docs) roughly every 15 minutes while visible. City lookup includes built-in offline coordinates for major Chinese and international cities (`Guilin`, `Yangshuo`, `Hangzhou`, `Beijing`, `Shanghai`, `Chengdu`, `Zhangjiajie`, `Lijiang`, `London`, `Edinburgh`, `Tokyo`, etc.) and uses [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) for other queries.

## Rendering & Landscape Assets

`src/assets/li-river-guilin.webp` and `src/assets/li-river-mask.webp` are inlined into the standalone build and rendered with a WebGL atmospheric shader (with a Canvas 2D fallback if WebGL is unavailable):

- Dynamic sky gradients, twinkling night stars, solar corona, and crescent moon aligned to NOAA solar math
- Perspective-projected drifting clouds and valley mist layered across the karst depth map
- Real-time animated Li River water reflections, raindrop ripple rings, and sun/moon glitter paths
- Warm glowing bamboo-raft paper lantern and water reflection at dusk, night, and fog
