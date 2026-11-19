# Weatherlight

An animated photographic mountain lake that follows daylight, twilight, and darkness for your chosen location. The wallpaper calculates solar elevation from UTC time, latitude, and longitude using [NOAA's solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF). The calculation works year-round and offline.

## Setup

1. Run `pnpm --filter wallpaper-engine-weatherlight build` from the workspace root.
2. Import the built `weatherlight/dist/index.html` as a web wallpaper or link the `dist` directory into your local Wallpaper Engine projects. The build includes `project.json`.
3. Enter a **City or town**, such as `Edinburgh, UK`. The scene briefly displays the matching place. If several towns share a name, add a country or region. In Chrome, open the local HTML file and use **Settings**. Existing **Latitude, longitude** values apply when the city field is blank. London is the default.
4. Turn on **Live weather (Open-Meteo)** to enable cloud cover, fog, rain, snow, and storms. **Show weather status** controls the condition and temperature text.

Live weather sends the configured coordinates directly to [Open-Meteo](https://open-meteo.com/en/docs). The wallpaper requests current conditions about every 15 minutes while visible. Open-Meteo provides model estimates for a grid cell, so local conditions can differ, especially in showers. The free API is for non-commercial use.

City lookup works offline for London and a small set of common cities, including Edinburgh. Other queries are sent to [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api), which uses [GeoNames](https://www.geonames.org/) data. The wallpaper remembers the most recent successful online result where local storage is available. If a lookup fails, it keeps using the previous location.

Weatherlight can keep showing the last conditions in the current session during a brief outage. Once the data is over 90 minutes old, the scene returns to its neutral sky and shows **Weather unavailable**. Daylight continues to track the sun.

## Landscape asset

`public/alpine-lake.webp` was generated with the built-in ImageGen tool, then encoded as WebP. The generation prompt was:

> Create a photorealistic wide landscape photograph for the Weatherlight animated desktop wallpaper. A quiet alpine lake, rocky mountain ridges behind a distant conifer shoreline, and their soft reflections in calm water. Compose for a wide 16:9 wallpaper, with the waterline around 62% from the top, the main peak slightly left of centre and fully visible in a narrow centre crop, open pale blue sky across the top quarter, and natural foreground water texture. Use diffuse neutral daylight and subtle atmospheric perspective, detailed rock and pine textures, restrained natural colors, and fine ripples. Keep the sky mostly clear. Exclude the sun disc, strong directional shadows, people, buildings, text, and logos so the runtime can add weather and time-of-day lighting.
