/** One GPS position of a run. `t` counts seconds of running since the start. */
export type RoutePoint = { t: number; lat: number; lon: number; alt: number | null };

/** How much of the route is left out at each end of a shared image, so it doesn't show where someone lives. */
export const HIDDEN_METRES = 200;

const EARTH = 6_371_000;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

function metresBetween(a: RoutePoint, b: RoutePoint): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Metres from the start to every point, along the route. */
export function distances(points: readonly RoutePoint[]): number[] {
  const along: number[] = [];
  points.forEach((p, i) => along.push(i ? along[i - 1]! + metresBetween(points[i - 1]!, p) : 0));
  return along;
}

/** Reads a value at any distance, between the two nearest entries. `along` must not go down. */
function reader(along: readonly number[], values: readonly number[]) {
  return (metres: number): number => {
    let low = 0, high = along.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (along[middle]! < metres) low = middle + 1;
      else high = middle;
    }
    if (low === 0 || along[low]! <= metres) return values[low]!;
    const part = (metres - along[low - 1]!) / (along[low]! - along[low - 1]!);
    return values[low - 1]! + part * (values[low]! - values[low - 1]!);
  };
}

/** The route without its first and last `metres`. Nothing is left when it is too short for that. */
export function trimEnds(points: readonly RoutePoint[], metres: number): RoutePoint[] {
  const along = distances(points);
  const total = along.at(-1) ?? 0;
  if (total - 2 * metres < 1) return [];
  const t = reader(along, points.map((p) => p.t)), lat = reader(along, points.map((p) => p.lat)), lon = reader(along, points.map((p) => p.lon));
  // The two new ends lie between recorded points. Their height is not needed for drawing.
  const cut = (at: number): RoutePoint => ({ t: t(at), lat: lat(at), lon: lon(at), alt: null });
  return [cut(metres), ...points.filter((_, i) => along[i]! > metres && along[i]! < total - metres), cut(total - metres)];
}

/** A value at a distance from the start. */
export type Sample = { metres: number; value: number };

const STEP = 25;
/** Too short to say anything about pace. */
const SHORTEST = 100;

/** Every 25 m from the start to the very end. */
function steps(total: number): number[] {
  const out = Array.from({ length: Math.ceil(total / STEP) }, (_, i) => i * STEP);
  return [...out, total];
}

/** Seconds per kilometre. Read over 200 m, because single GPS positions jump. */
export function paceSeries(points: readonly RoutePoint[]): Sample[] {
  const along = distances(points);
  const total = along.at(-1) ?? 0;
  if (total < SHORTEST) return [];
  const time = reader(along, points.map((p) => p.t));
  return steps(total).map((metres) => {
    const from = Math.max(0, metres - 100), to = Math.min(total, metres + 100);
    return { metres, value: ((time(to) - time(from)) / (to - from)) * 1000 };
  });
}

/** Slower than this is standing, not walking. In metres per second. */
const STANDING = 0.6;

/** The slowest pace the chart has to show. Time spent standing is left out, so a stop doesn't flatten the running. */
export function paceLimit(points: readonly RoutePoint[]): number {
  let t = 0;
  const moving = points.map((p, i) => {
    const before = points[i - 1];
    if (before && metresBetween(before, p) >= (p.t - before.t) * STANDING) t += p.t - before.t;
    return { ...p, t };
  });
  const slowest = Math.max(0, ...paceSeries(moving).map((s) => s.value));
  // GPS that jumps around can look like standing all the time. Half of the run always stays on the chart.
  const all = paceSeries(points).map((s) => s.value).sort((a, b) => a - b);
  return Math.max(slowest, all[all.length >> 1] ?? 0);
}

/** Height above the sea, averaged over 100 m. Empty when the phone recorded no heights. */
export function heightSeries(points: readonly RoutePoint[]): Sample[] {
  const along = distances(points);
  const known = points.flatMap((p, i) => (p.alt === null ? [] : [{ at: along[i]!, alt: p.alt }]));
  if (!known.length) return [];
  const height = reader(known.map((k) => k.at), known.map((k) => k.alt));
  const total = along.at(-1)!;
  return steps(total).map((metres) => {
    const around = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50].map((d) => metres + d).filter((m) => m >= 0 && m <= total);
    return { metres, value: around.reduce((sum, m) => sum + height(m), 0) / around.length };
  });
}

/** All climbs together. A change under 3 m can be noise, so it doesn't count. */
function climbOf(heights: readonly Sample[]): number | null {
  if (!heights.length) return null;
  let climb = 0, low = heights[0]!.value, high = low, rising = false;
  for (const { value } of heights) {
    if (rising) {
      high = Math.max(high, value);
      if (high - value >= 3) { climb += high - low; low = value; rising = false; }
    } else {
      low = Math.min(low, value);
      if (value - low >= 3) { high = value; rising = true; }
    }
  }
  return Math.round(climb + (rising ? high - low : 0));
}

export function summary(points: readonly RoutePoint[]): { metres: number; seconds: number; pace: number | null; climb: number | null } {
  const metres = distances(points).at(-1) ?? 0;
  const seconds = points.length ? points.at(-1)!.t - points[0]!.t : 0;
  return { metres, seconds, pace: metres >= SHORTEST ? seconds / (metres / 1000) : null, climb: climbOf(heightSeries(points)) };
}

export type Split = { metres: number; seconds: number; pace: number; climb: number | null; fastest: boolean };

/** One row for each kilometre and one for the rest, unless the rest is under 50 m. A run too short for a pace has none. */
export function splits(points: readonly RoutePoint[]): Split[] {
  const along = distances(points);
  const total = along.at(-1) ?? 0;
  if (total < SHORTEST) return [];
  const time = reader(along, points.map((p) => p.t));
  const heights = heightSeries(points);
  const height = reader(heights.map((h) => h.metres), heights.map((h) => h.value));
  const rows: Split[] = [];
  for (let from = 0; total - from >= 50; from += 1000) {
    const to = Math.min(from + 1000, total);
    const seconds = time(to) - time(from);
    rows.push({ metres: to - from, seconds, pace: seconds / ((to - from) / 1000), climb: heights.length ? Math.round(height(to) - height(from)) : null, fastest: false });
  }
  const full = rows.filter((r) => r.metres > 999);
  if (full.length > 1) full.reduce((best, r) => (r.pace < best.pace ? r : best)).fastest = true;
  return rows;
}

/** Round values for the lines behind a chart, from below the smallest value to above the largest. */
export function axis(values: readonly number[], sizes: readonly number[]): number[] {
  const low = Math.min(...values), high = Math.max(...values);
  const lines = (size: number) => Math.max(1, Math.ceil(high / size) - Math.floor(low / size));
  let size = sizes.find((s) => lines(s) <= 4) ?? sizes.at(-1)!;
  while (lines(size) > 5) size *= 2;
  return Array.from({ length: lines(size) + 1 }, (_, i) => (Math.floor(low / size) + i) * size);
}
