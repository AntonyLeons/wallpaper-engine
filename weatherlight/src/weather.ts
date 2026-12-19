import type { Coordinates } from './solar';

export interface Weather {
  time: number;
  code: number;
  cloud: number;
  precipitation: number;
  wind: number;
  temperature: number;
}

const labels: Record<number, string> = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
  77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers',
  86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail',
};

export function describeWeather(weather: Weather) {
  return `${labels[weather.code]} · ${Math.round(weather.temperature)} °C`;
}

export function freshWeather(weather: Weather | undefined, now: number) {
  return weather && weather.time <= now + 15 * 60_000 && now - weather.time <= 90 * 60_000
    ? weather : undefined;
}

export async function fetchWeather(coordinates: Coordinates, signal: AbortSignal): Promise<Weather> {
  const query = new URLSearchParams({
    latitude: String(coordinates.latitude),
    longitude: String(coordinates.longitude),
    current: 'temperature_2m,weather_code,cloud_cover,precipitation,wind_speed_10m',
    timeformat: 'unixtime',
    forecast_days: '1',
  });
  const result = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal });
  if (!result.ok) throw new Error('Weather request failed.');
  const { current } = await result.json();
  const weather: Weather = {
    time: Number.isFinite(current?.time) ? current.time * 1000 : NaN,
    code: current?.weather_code,
    cloud: current?.cloud_cover,
    precipitation: current?.precipitation,
    wind: current?.wind_speed_10m,
    temperature: current?.temperature_2m,
  };
  if (!Object.values(weather).every(Number.isFinite) || !Object.hasOwn(labels, weather.code)) {
    throw new Error('Incomplete weather data.');
  }
  weather.cloud = Math.max(0, Math.min(100, weather.cloud));
  weather.precipitation = Math.max(0, Math.min(100, weather.precipitation));
  weather.wind = Math.max(0, Math.min(300, weather.wind));
  weather.temperature = Math.max(-100, Math.min(70, weather.temperature));
  return weather;
}
