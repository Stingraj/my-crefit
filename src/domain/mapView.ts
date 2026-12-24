import type { RoutePoint } from './route';

/**
 * Where a route sits on a map of a given size. The street map is asked for the same
 * centre and zoom, so the route that the app draws lies exactly on the streets.
 */
export type MapView = { lon: number; lat: number; zoom: number; line: [number, number][] };

/** The whole world is a square of this many pixels at zoom 0, as in MapLibre. */
const WORLD = 512;
const CLOSEST = 17;

const mercatorY = (lat: number) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
const latitude = (y: number) => (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * 360) / Math.PI - 90;

export function fitRoute(points: readonly RoutePoint[], width: number, height: number, padding: number): MapView {
  const first = points[0];
  if (!first) return { lon: 0, lat: 0, zoom: 0, line: [] };
  // Longitude jumps from 180 to -180 in the Pacific. Counting from the first point avoids the jump.
  const world = points.map((p) => ({ x: (first.lon + ((p.lon - first.lon + 540) % 360)) / 360, y: mercatorY(p.lat) }));
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const { x, y } of world) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  const x = (left + right) / 2, y = (top + bottom) / 2;
  const zoom = Math.min(CLOSEST, Math.log2(Math.min((width - 2 * padding) / (right - left), (height - 2 * padding) / (bottom - top)) / WORLD));
  const size = WORLD * 2 ** zoom;
  return { lon: x * 360 - 180, lat: latitude(y), zoom, line: world.map((p) => [width / 2 + (p.x - x) * size, height / 2 + (p.y - y) * size]) };
}

const round = (n: number) => Math.round(n * 10) / 10;

/** An SVG path. Steps shorter than a pixel are left out, so a run of many hours still draws quickly. */
export function linePath(line: readonly (readonly [number, number])[]): string {
  const kept: (readonly [number, number])[] = [];
  line.forEach((point, i) => {
    const last = kept.at(-1);
    if (!last || i === line.length - 1 || Math.hypot(point[0] - last[0], point[1] - last[1]) >= 1) kept.push(point);
  });
  return kept.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join('');
}
