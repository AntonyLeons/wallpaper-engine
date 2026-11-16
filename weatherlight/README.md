# Weatherlight

An animated mountain lake that follows daylight, twilight, and darkness for your chosen location. The wallpaper calculates solar elevation from UTC time, latitude, and longitude using [NOAA's solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF). The calculation works year-round and offline.

## Setup

1. Run `pnpm --filter wallpaper-engine-weatherlight build` from the workspace root.
2. Import the built `weatherlight/dist/index.html` as a web wallpaper or link the `dist` directory into your local Wallpaper Engine projects. The build includes `project.json`.
3. Set **Latitude, longitude** to your location in decimal degrees. The default is central London, `51.5074, -0.1278`. In Chrome, open the local HTML file and use **Settings**.
4. Turn on **Live weather (Open-Meteo)** to enable cloud cover, fog, rain, snow, and storms. **Show weather status** controls the condition and temperature text.

Live weather sends the configured coordinates directly to [Open-Meteo](https://open-meteo.com/en/docs). The wallpaper requests current conditions about every 15 minutes while visible. Open-Meteo provides model estimates for a grid cell, so local conditions can differ, especially in showers. The free API is for non-commercial use.

Weatherlight can keep showing the last conditions in the current session during a brief outage. Once the data is over 90 minutes old, the scene returns to its neutral sky and shows **Weather unavailable**. Daylight continues to track the sun.
