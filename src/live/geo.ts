/**
 * Map maths for the live map (OpenStreetMap tiles, "slippy map" / Web Mercator, 256 px tiles).
 * Kept free of React so it can be tested.
 */

export const TILE = 256;
export const MIN_ZOOM = 3;
export const MAX_ZOOM = 19;

export type LatLng = { lat: number; lng: number };

/** Position in world pixels at this zoom level */
export function project({ lat, lng }: LatLng, zoom: number) {
  const size = TILE * 2 ** zoom;
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const sin = Math.sin((clamped * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/**
 * Highest zoom at which all points fit into width × height (minus padding), at most `max`.
 * One point (or all in the same place) gets `max`.
 */
export function fitZoom(points: LatLng[], width: number, height: number, padding = 40, max = 17): number {
  if (points.length === 0 || width <= 0 || height <= 0) return 15;
  for (let z = max; z > MIN_ZOOM; z--) {
    const px = points.map((p) => project(p, z));
    const w = Math.max(...px.map((p) => p.x)) - Math.min(...px.map((p) => p.x));
    const h = Math.max(...px.map((p) => p.y)) - Math.min(...px.map((p) => p.y));
    if (w <= width - 2 * padding && h <= height - 2 * padding) return z;
  }
  return MIN_ZOOM;
}

/** Middle of the points' bounding box */
export function center(points: LatLng[]): LatLng | undefined {
  if (points.length === 0) return undefined;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    lat: (Math.min(...lats) + Math.max(...lats)) / 2,
    lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
  };
}

export type Tile = { key: string; url: string; left: number; top: number };

/** The tiles that cover a width × height view around `mid`, with their position in the view */
export function tilesFor(mid: LatLng, zoom: number, width: number, height: number): Tile[] {
  const c = project(mid, zoom);
  const originX = c.x - width / 2;
  const originY = c.y - height / 2;
  const count = 2 ** zoom;
  const tiles: Tile[] = [];
  for (let ty = Math.floor(originY / TILE); ty <= Math.floor((originY + height) / TILE); ty++) {
    if (ty < 0 || ty >= count) continue;
    for (let tx = Math.floor(originX / TILE); tx <= Math.floor((originX + width) / TILE); tx++) {
      const wrapped = ((tx % count) + count) % count;
      tiles.push({
        key: `${zoom}/${tx}/${ty}`,
        url: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${ty}.png`,
        left: tx * TILE - originX,
        top: ty * TILE - originY,
      });
    }
  }
  return tiles;
}

/** Where a point lands in the view */
export function toView(point: LatLng, mid: LatLng, zoom: number, width: number, height: number) {
  const c = project(mid, zoom);
  const p = project(point, zoom);
  return { left: p.x - c.x + width / 2, top: p.y - c.y + height / 2 };
}

/** Distance in metres (haversine) */
export function distance(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** "80 m", "1,2 km" (decimal comma for German) */
export function formatDistance(metres: number, locale: string): string {
  if (metres < 1000) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  return `${(metres / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km`;
}

/** Link to the point on openstreetmap.org, e.g. to open in a browser or maps app */
export function osmLink({ lat, lng }: LatLng, zoom = 18): string {
  const la = lat.toFixed(5);
  const lo = lng.toFixed(5);
  return `https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=${zoom}/${la}/${lo}`;
}
