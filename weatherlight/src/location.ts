import { defaultCoordinates, parseCoordinates, type Coordinates } from './solar';

export interface Place {
  label: string;
  coordinates: Coordinates;
}

export const defaultPlace: Place = {
  label: 'Guilin (Li River), China',
  coordinates: parseCoordinates(defaultCoordinates)!,
};

const storageKey = 'weatherlight.city';
const normalize = (query: string) => query.trim().toLowerCase().replace(/\s*,\s*/g, ', ');
const localCities: ReadonlyArray<readonly [string, string, string, number, number]> = [
  ['Guilin', 'China', 'CN', 25.2736, 110.2900],
  ['Yangshuo', 'China', 'CN', 24.7784, 110.4966],
  ['Xingping', 'China', 'CN', 24.9225, 110.5250],
  ['Hangzhou', 'China', 'CN', 30.2741, 120.1551],
  ['Beijing', 'China', 'CN', 39.9042, 116.4074],
  ['Shanghai', 'China', 'CN', 31.2304, 121.4737],
  ['Chengdu', 'China', 'CN', 30.5728, 104.0668],
  ['Zhangjiajie', 'China', 'CN', 29.1171, 110.4792],
  ['Lijiang', 'China', 'CN', 26.8550, 100.2277],
  ['London', 'United Kingdom', 'GB', 51.5074, -0.1278],
  ['Edinburgh', 'United Kingdom', 'GB', 55.9533, -3.1883],
  ['Glasgow', 'United Kingdom', 'GB', 55.8642, -4.2518],
  ['Manchester', 'United Kingdom', 'GB', 53.4808, -2.2426],
  ['Cardiff', 'United Kingdom', 'GB', 51.4816, -3.1791],
  ['Belfast', 'United Kingdom', 'GB', 54.5973, -5.9301],
  ['Dublin', 'Ireland', 'IE', 53.3498, -6.2603],
  ['Paris', 'France', 'FR', 48.8566, 2.3522],
  ['Berlin', 'Germany', 'DE', 52.5200, 13.4050],
  ['New York', 'United States', 'US', 40.7128, -74.0060],
  ['Toronto', 'Canada', 'CA', 43.6532, -79.3832],
  ['Tokyo', 'Japan', 'JP', 35.6762, 139.6503],
  ['Sydney', 'Australia', 'AU', -33.8688, 151.2093],
];

export async function findPlace(query: string, signal: AbortSignal): Promise<Place | undefined> {
  const key = normalize(query);
  if (['guilin', 'guilin, cn', 'guilin, china', 'li river', 'xingping, guilin'].includes(key)) {
    return defaultPlace;
  }
  const [city, ...qualifiers] = key.replace(/, uk$/, ', gb').split(', ');
  const countryName = qualifiers.join(', ');
  const local = localCities.find(([name, country, code]) => name.toLowerCase() === city
    && (!countryName || countryName === country.toLowerCase() || countryName === code.toLowerCase()));
  if (local) {
    const [name, country, , latitude, longitude] = local;
    return { label: `${name}, ${country}`, coordinates: { latitude, longitude } };
  }
  try {
    const cached = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    const coordinates = parseCoordinates(cached?.coordinates);
    if (cached?.key === key && coordinates && typeof cached.label === 'string') {
      return { coordinates, label: cached.label };
    }
  } catch {
    // Local storage can be unavailable in embedded browsers.
  }
  const queryParams = new URLSearchParams({ name: query, count: '10', language: 'en' });
  const country = /^(.*),\s*([a-z]{2})$/i.exec(query);
  // US postal abbreviations can also be country codes. Leave those to the API's qualifier matching.
  if (country && ['GB', 'UK', 'US'].includes(country[2].toUpperCase())) {
    queryParams.set('name', country[1].trim());
    queryParams.set('countryCode', country[2].toUpperCase().replace('UK', 'GB'));
  }
  const result = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${queryParams}`, { signal });
  if (!result.ok) throw new Error('City search failed.');
  const { results } = await result.json();
  if (!Array.isArray(results)) return;
  for (const entry of results) {
    if (typeof entry?.name !== 'string' || !entry.name || !Number.isFinite(entry.latitude)
      || !Number.isFinite(entry.longitude)) continue;
    const text = `${entry.latitude}, ${entry.longitude}`;
    const coordinates = parseCoordinates(text);
    if (!coordinates) continue;
    const label = [...new Set([entry.name, entry.admin1, entry.country])]
      .filter((part): part is string => typeof part === 'string' && !!part).join(', ');
    try {
      localStorage.setItem(storageKey, JSON.stringify({ key, label, coordinates: text }));
    } catch {
      // The selected city still works for the current session.
    }
    return { coordinates, label };
  }
}
