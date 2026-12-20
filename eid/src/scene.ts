// Positions in the original artwork, before the centered cover crop.
export interface Scene {
  horizon: number;
  greeting: number;
  unit: number;
  lamps: [number, number, number][];
  jewels: [number, number][];
  reflections: number[];
}

const bay: Scene = {
  horizon: 750, greeting: 602, unit: 941,
  lamps: [[78, 360, 186], [243, 202, 85], [876, 312, 106], [1492, 309, 78], [1604, 260, 171]],
  jewels: [[875, 109], [669, 229], [628, 302], [681, 440], [756, 442], [831, 501], [952, 479]],
  reflections: [113, 160, 288, 409, 732, 798, 824, 877, 1200, 1275, 1349, 1394, 1499, 1635],
};

const panorama: Scene = {
  horizon: 584, greeting: 475, unit: 724,
  lamps: [[65, 200, 91], [155, 135, 46], [1112, 264, 81], [2024, 175, 52], [2109, 165, 96]],
  jewels: [[1112, 123], [976, 206], [961, 276], [1009, 378], [1080, 401], [1136, 387], [1180, 391]],
  reflections: [77, 113, 349, 503, 654, 738, 1039, 1081, 1100, 1145, 1427, 1484, 1558, 1678, 1793, 2028],
};

const portrait: Scene = {
  horizon: 1310, greeting: 937, unit: 1300,
  lamps: [[58, 311, 134], [160, 207, 66], [529, 542, 122], [807, 273, 60], [888, 221, 130]],
  jewels: [[529, 314], [361, 410], [312, 536], [335, 644], [425, 694], [476, 759], [636, 734]],
  reflections: [78, 118, 163, 215, 385, 427, 448, 463, 496, 539, 667, 740, 800, 896],
};

export function getScene(image: HTMLImageElement): Scene {
  if (image.currentSrc.endsWith('portrait.png')) return portrait;
  if (image.currentSrc.endsWith('panorama.png')) return panorama;
  return bay;
}
