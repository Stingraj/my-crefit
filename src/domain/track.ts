/**
 * GPS maths: which positions to trust and what they add up to.
 * No screen and no storage code, so all of it is tested with made-up runs.
 */
export type Kind = 'run' | 'skate';

export type Fix = {
  /** Milliseconds since 1970. */
  at: number; latitude: number; longitude: number; accuracy: number | null;
  altitude: number | null; altitude_accuracy: number | null; speed: number | null;
};
/** A position that belongs to one stretch between starting and pausing. */
export type LegFix = Fix & { leg: number };
export type Leg = { started_at: number; ended_at: number | null };

/** A position that counts, with the metres covered up to there. */
export type TracePoint = { leg: number; at: number; latitude: number; longitude: number; altitude: number | null; metres: number };
type Signal = { first: number; last: number; lost: number };
export type Trace = {
  kind: Kind; points: TracePoint[]; metres: number; signal: Signal[];
  /** The newest position of any quality, for "GPS accurate to 6 metres". */
  latest: Fix | null;
};

/** Worse positions than this are ignored. */
export const MAX_ACCURACY = 35;
/** Nobody runs or skates faster than this, in metres per second. A bigger jump is a GPS error. */
const FASTEST: Record<Kind, number> = { run: 12, skate: 25 };
/** Without a usable position for longer than this, the signal counts as lost. */
const GAP = 15_000;
const STEP = 5;
const EARTH = 6_371_000;
const rad = Math.PI / 180;

type Place = Pick<Fix, 'latitude' | 'longitude'>;

export function distance(a: Place, b: Place): number {
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const newTrace = (kind: Kind): Trace => ({ kind, points: [], metres: 0, signal: [], latest: null });

/** Which stretch a position belongs to, or -1 when it was taken before the start or during a pause. */
export const legAt = (legs: readonly Leg[], at: number) => legs.findIndex((leg) => at >= leg.started_at && at <= (leg.ended_at ?? Infinity));

/**
 * Adds new positions, oldest first. A position only counts when it is accurate enough,
 * could have been reached in the time, and is clearly away from the last one. That last
 * rule keeps the distance from growing while you wait at a crossing.
 */
export function extend(trace: Trace, fixes: readonly LegFix[]): Trace {
  const points = [...trace.points];
  const signal = trace.signal.map((s) => s && { ...s });
  let { metres, latest } = trace;
  for (const fix of fixes) {
    if (!latest || fix.at > latest.at) latest = fix;
    if (fix.accuracy === null || fix.accuracy > MAX_ACCURACY) continue;
    const seen = signal[fix.leg];
    if (seen && fix.at <= seen.last) continue;
    const last = points.at(-1);
    if (last && fix.leg < last.leg) continue; // Arrived after recording had already been resumed.
    const altitude = fix.altitude !== null && (fix.altitude_accuracy === null || fix.altitude_accuracy <= 15) ? fix.altitude : null;
    const point = { leg: fix.leg, at: fix.at, latitude: fix.latitude, longitude: fix.longitude, altitude };
    if (!seen || last?.leg !== fix.leg) {
      signal[fix.leg] = { first: fix.at, last: fix.at, lost: 0 };
      points.push({ ...point, metres }); // The way walked during a pause is not counted.
      continue;
    }
    const moved = distance(last, fix);
    if (fix.speed !== null && fix.speed > FASTEST[trace.kind]) continue; // Sitting in a car, for example.
    if (moved > (FASTEST[trace.kind] * (fix.at - last.at)) / 1000 + Math.max(fix.accuracy, STEP)) continue;
    if (fix.at - seen.last > GAP) seen.lost += fix.at - seen.last;
    seen.last = fix.at;
    const standing = fix.speed !== null && fix.speed >= 0 && fix.speed < 0.5 && moved < 15;
    if (standing || moved < Math.min(12, Math.max(STEP, fix.accuracy / 2))) continue;
    metres += moved;
    points.push({ ...point, metres });
  }
  return { ...trace, points, signal, metres, latest };
}

/** Recorded time without the pauses. */
export const activeSeconds = (legs: readonly Leg[], now: number) => legs.reduce((sum, leg) => sum + Math.max(0, (leg.ended_at ?? now) - leg.started_at), 0) / 1000;

const secondsAt = (legs: readonly Leg[], leg: number, at: number) => activeSeconds(legs.slice(0, leg), at) + (at - legs[leg]!.started_at) / 1000;

const between = (from: number, to: number, part: number) => from + (to - from) * part;

export const hasSignal = (trace: Trace, legs: readonly Leg[], now: number) => {
  const seen = trace.signal[legs.length - 1];
  return !!seen && now - seen.last < 10_000;
};

/** Metres per second over the last 20 seconds, or null when GPS can't tell. */
export function speedNow(trace: Trace, legs: readonly Leg[], now: number): number | null {
  const leg = legs.length - 1;
  if (leg < 0 || legs[leg]!.ended_at !== null || !hasSignal(trace, legs, now)) return null;
  const mine = trace.points.filter((p) => p.leg === leg && p.at > now - 40_000);
  const last = mine.at(-1);
  const to = last && now - last.at < 6000 ? last.at : now;
  const from = Math.max(to - 20_000, trace.signal[leg]!.first);
  if (to - from < 8000) return null;
  if (!last) return 0;
  let start = mine[0]!.metres;
  for (const [i, p] of mine.entries()) {
    if (p.at > from) break;
    const next = mine[i + 1];
    start = next ? between(p.metres, next.metres, Math.min(1, (from - p.at) / (next.at - p.at))) : p.metres;
  }
  return (trace.metres - start) / ((to - from) / 1000);
}

/** Seconds for each full kilometre, without the pauses. */
export function splitsOf(trace: Trace, legs: readonly Leg[]): number[] {
  const marks = [0];
  for (const [i, p] of trace.points.entries()) {
    const before = trace.points[i - 1];
    if (!before || before.leg !== p.leg) continue;
    while (p.metres >= marks.length * 1000) {
      const part = (marks.length * 1000 - before.metres) / (p.metres - before.metres);
      marks.push(secondsAt(legs, p.leg, between(before.at, p.at, part)));
    }
  }
  return marks.slice(1).map((mark, i) => Math.round(mark - marks[i]!));
}

/** Fastest seconds for a distance anywhere in the run. Pauses count here, because resting in between would be cheating. */
export function fastest(trace: Trace, metres: number): number | null {
  const { points } = trace;
  let best: number | null = null;
  let j = 0;
  for (const end of points) {
    const from = end.metres - metres;
    if (from < 0) continue;
    while (points[j + 1]!.metres <= from) j++;
    const a = points[j]!;
    const b = points[j + 1]!;
    const seconds = (end.at - between(a.at, b.at, (from - a.metres) / (b.metres - a.metres))) / 1000;
    if (best === null || seconds < best) best = seconds;
  }
  return best === null ? null : Math.round(best);
}

/** Highest speed held for at least four seconds, in metres per second. A single GPS reading is too jumpy. */
export function topSpeed(trace: Trace): number | null {
  const { points } = trace;
  let best = 0;
  let j = 0;
  for (const [i, end] of points.entries()) {
    while (j < i && (points[j]!.leg !== end.leg || (points[j + 1]!.leg === end.leg && end.at - points[j + 1]!.at >= 4000))) j++;
    const seconds = (end.at - points[j]!.at) / 1000;
    if (points[j]!.leg === end.leg && seconds >= 4) best = Math.max(best, (end.metres - points[j]!.metres) / seconds);
  }
  return best > 0 ? Math.round(best * 100) / 100 : null;
}

/** Metres climbed, or null when the phone gave too few heights. Rough, because GPS height is. */
export function climbOf(points: readonly TracePoint[]): number | null {
  const heights = points.flatMap((p) => (p.altitude === null ? [] : [p.altitude]));
  if (heights.length < 20 || heights.length < points.length * 0.8) return null;
  const smooth = heights.map((_, i) => { const some = heights.slice(Math.max(0, i - 4), i + 5); return some.reduce((a, b) => a + b, 0) / some.length; });
  let climb = 0;
  let low = smooth[0]!;
  for (const h of smooth) {
    if (h < low) low = h;
    else if (h - low >= 3) { climb += h - low; low = h; }
  }
  return Math.round(climb);
}

/** The distances with their own record. */
export const EFFORTS = [1000, 5000, 10000] as const;
export type Efforts = Partial<Record<`${(typeof EFFORTS)[number]}`, number>>;
export type Summary = { metres: number; seconds: number; climb: number | null; top_speed: number | null; splits: number[]; efforts: Efforts; lost_seconds: number };

/** What is kept about a finished run or skate. It contains no places. */
export function summarise(trace: Trace, legs: readonly Leg[], now: number): Summary {
  const lost = legs.reduce((sum, leg, i) => {
    const end = leg.ended_at ?? now;
    const seen = trace.signal[i];
    if (!seen) return sum + (end - leg.started_at);
    return sum + seen.lost + [seen.first - leg.started_at, end - seen.last].filter((gap) => gap > GAP).reduce((a, b) => a + b, 0);
  }, 0);
  return {
    metres: Math.round(trace.metres), seconds: Math.round(activeSeconds(legs, now)), climb: climbOf(trace.points), top_speed: topSpeed(trace),
    splits: splitsOf(trace, legs), lost_seconds: Math.round(lost / 1000),
    efforts: Object.fromEntries(EFFORTS.flatMap((metres) => { const seconds = fastest(trace, metres); return seconds === null ? [] : [[String(metres), seconds]]; })) as Efforts,
  };
}

/** A saved route: one line for each stretch between pauses, as [latitude, longitude, seconds, height]. */
export type RouteLeg = [number, number, number, number | null][];

export function routeOf(trace: Trace, legs: readonly Leg[]): RouteLeg[] {
  const out: RouteLeg[] = [];
  for (const p of trace.points) (out[p.leg] ??= []).push([Number(p.latitude.toFixed(6)), Number(p.longitude.toFixed(6)), Math.round(secondsAt(legs, p.leg, p.at)), p.altitude === null ? null : Math.round(p.altitude)]);
  return out.filter((leg) => leg?.length > 1);
}

export type Flat = [x: number, y: number];

/** Lays places flat in metres, with north up, so they can be drawn. */
export function flatten(legs: readonly (readonly (readonly [latitude: number, longitude: number, ...unknown[]])[])[]): Flat[][] {
  const all = legs.flat();
  if (!all.length) return [];
  const lat = all.reduce((sum, p) => sum + p[0], 0) / all.length;
  const lng = all[0]![1];
  return legs.map((leg) => leg.map((p) => [(p[1] - lng) * rad * EARTH * Math.cos(lat * rad), -(p[0] - lat) * rad * EARTH]));
}

/** Leaves out points that lie on the line between their neighbours, give or take `tolerance` metres. */
export function simplify(points: readonly Flat[], tolerance: number): Flat[] {
  if (points.length < 3) return [...points];
  const keep = new Set([0, points.length - 1]);
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    const [ax, ay] = points[from]!;
    const [bx, by] = points[to]!;
    const length = Math.hypot(bx - ax, by - ay);
    let far = tolerance;
    let index = -1;
    for (let i = from + 1; i < to; i++) {
      const [x, y] = points[i]!;
      const off = length ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length : Math.hypot(x - ax, y - ay);
      if (off > far) { far = off; index = i; }
    }
    if (index > 0) { keep.add(index); stack.push([from, index], [index, to]); }
  }
  return points.filter((_, i) => keep.has(i));
}

export type Box = { x: number; y: number; size: number };
export function boxOf(legs: readonly (readonly Flat[])[]): Box {
  const xs = legs.flatMap((leg) => leg.map((p) => p[0]));
  const ys = legs.flatMap((leg) => leg.map((p) => p[1]));
  if (!xs.length) return { x: 0, y: 0, size: 1 };
  const [left, right, top, bottom] = [xs, ys].flatMap((all) => [all.reduce((a, b) => Math.min(a, b)), all.reduce((a, b) => Math.max(a, b))]) as [number, number, number, number];
  return { x: (left + right) / 2, y: (top + bottom) / 2, size: Math.max(right - left, bottom - top, 1) };
}

/** The route as a small drawing in a 100 by 100 frame, for lists. It says nothing about where it was. */
export function shapeOf(route: readonly RouteLeg[]): string {
  const flat = flatten(route);
  const box = boxOf(flat);
  const scale = 88 / box.size;
  return flat.map((leg) => simplify(leg, box.size / 60).map(([x, y], i) => `${i ? 'L' : 'M'}${Math.round((x - box.x) * scale + 50)} ${Math.round((y - box.y) * scale + 50)}`).join('')).join('');
}
