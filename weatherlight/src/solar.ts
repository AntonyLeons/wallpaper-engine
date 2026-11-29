export interface Coordinates {
  latitude: number;
  longitude: number;
}

export const defaultCoordinates = '24.9225, 110.5250';
const radians = Math.PI / 180;
const day = 86_400_000;

export function parseCoordinates(text: unknown): Coordinates | undefined {
  if (typeof text !== 'string' || !/^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*,\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*$/.test(text)) return;
  const [latitude, longitude] = text.split(',').map(Number);
  if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) return { latitude, longitude };
}

// NOAA general solar position equations, using UTC throughout.
export function sunPosition(timestamp: number, { latitude, longitude }: Coordinates) {
  const year = new Date(timestamp).getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const daysInYear = (Date.UTC(year + 1, 0, 1) - start) / day;
  const angle = 2 * Math.PI / daysInYear * ((timestamp - start) / day - 0.5);
  const equationOfTime = 229.18 * (0.000075 + 0.001868 * Math.cos(angle) - 0.032077 * Math.sin(angle)
    - 0.014615 * Math.cos(2 * angle) - 0.040849 * Math.sin(2 * angle));
  const declination = 0.006918 - 0.399912 * Math.cos(angle) + 0.070257 * Math.sin(angle)
    - 0.006758 * Math.cos(2 * angle) + 0.000907 * Math.sin(2 * angle)
    - 0.002697 * Math.cos(3 * angle) + 0.00148 * Math.sin(3 * angle);
  const minutes = ((timestamp % day + day) % day) / 60_000;
  const hourAngle = ((minutes + equationOfTime + 4 * longitude) / 4 - 180) * radians;
  const lat = latitude * radians;
  const sinAltitude = Math.sin(lat) * Math.sin(declination)
    + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  return {
    altitude: Math.asin(Math.max(-1, Math.min(1, sinAltitude))) / radians,
    east: -Math.cos(declination) * Math.sin(hourAngle),
  };
}
