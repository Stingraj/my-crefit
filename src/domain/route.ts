/** What a saved route says about pace and height, and which part of it may be shared. */
import { boxOf, distance, flatten, type RouteLeg } from './track';

/** Everything this close to where a recording started or stopped is left out of a shared picture, because it is often someone's home. */
export const HIDDEN_METRES = 200;

const straight = (a: RouteLeg[number], b: RouteLeg[number]) => distance({ latitude: a[0], longitude: a[1] }, { latitude: b[0], longitude: b[1] });

/** Metres and seconds from the start to one point. */
type Way = { metres: number; seconds: number };

/** The way to every point. Neither the distance nor the time between two stretches counts, because nobody ran there. */
function follow(legs: readonly RouteLeg[]): Way[][] {
  let metres = 0, seconds = 0;
  return legs.map((leg) => leg.map((p, i) => {
    const before = leg[i - 1];
    if (before) {
      metres += straight(before, p);
      seconds += p[2] - before[2];
    }
    return { metres, seconds };
  }));
}

const between = (from: number, to: number, part: number) => from + (to - from) * part;

/** Metres of a route, without the jumps over pauses. */
export const lengthOf = (legs: readonly RouteLeg[]): number => follow(legs).flat().at(-1)?.metres ?? 0;

const DEGREE = (Math.PI / 180) * 6_371_000;
const across = (latitude: number) => DEGREE * Math.cos((latitude * Math.PI) / 180);

/** Side of the map squares behind the hidden circles, in metres. */
const SQUARE = 150;
/** The furthest any place in a square can be from its middle, and the hidden metres around that place. */
const REACH = HIDDEN_METRES + SQUARE * Math.SQRT1_2;

/**
 * The middle of the map square a place is in. The hidden circle lies around this, not around the place itself:
 * from the ends of the line someone could work out the middle of the circle, and that must not be a front door.
 */
function middleOf([latitude, longitude]: RouteLeg[number]): [latitude: number, longitude: number] {
  const middle = (degrees: number, metres: number) => ((Math.floor((degrees * metres) / SQUARE) + 0.5) * SQUARE) / metres;
  const row = middle(latitude, DEGREE);
  return [row, middle(longitude, across(row))];
}

/** Whether the straight line between two points comes into the hidden circle around `middle`. */
function hides([latitude, longitude]: readonly [number, number], from: RouteLeg[number], to: RouteLeg[number]): boolean {
  const flat = (p: RouteLeg[number]) => [(p[1] - longitude) * across(latitude), (p[0] - latitude) * DEGREE] as const;
  const [ax, ay] = flat(from), [bx, by] = flat(to);
  const dx = bx - ax, dy = by - ay;
  const length = dx * dx + dy * dy;
  const part = length ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length)) : 0;
  return Math.hypot(ax + part * dx, ay + part * dy) < REACH;
}

/** A shorter piece is only a dot, and a smaller drawing would blow up one street corner to fill the picture. */
const PIECE = 20, DRAWING = 200;

/**
 * What may be seen of the routes of a session. Everything near a start or finish is left out, also when someone
 * passes it again later or in another recording. Only recorded points are drawn, and no line crosses a hidden place.
 */
export function shareable(recordings: readonly (readonly RouteLeg[])[]): RouteLeg[] {
  const hidden = recordings.flatMap((legs) => { const points = legs.flat(); return points.length ? [middleOf(points[0]!), middleOf(points.at(-1)!)] : []; });
  const seen: RouteLeg[] = [];
  for (const leg of recordings.flat()) {
    let open = false;
    for (const [i, to] of leg.entries()) {
      const from = leg[i - 1];
      if (!from) continue;
      if (hidden.some((middle) => hides(middle, from, to))) { open = false; continue; }
      if (!open) seen.push([from]);
      seen.at(-1)!.push(to);
      open = true;
    }
  }
  const pieces = seen.filter((leg) => lengthOf([leg]) >= PIECE);
  return pieces.length && boxOf(flatten(pieces)).size >= DRAWING ? pieces : [];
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
    return between(values[low - 1]!, values[low]!, (metres - along[low - 1]!) / (along[low]! - along[low - 1]!));
  };
}

/** A value at a distance from the start. */
export type Sample = { metres: number; value: number };

const STEP = 25;
/** Too short to say anything about pace. */
const SHORTEST = 100;

/** Every 25 m from the start to the very end. */
const steps = (total: number): number[] => [...Array.from({ length: Math.ceil(total / STEP) }, (_, i) => i * STEP), total];

/** Seconds per kilometre, read over 200 m because single GPS positions jump. */
function paceAlong(way: readonly Way[]): Sample[] {
  const total = way.at(-1)?.metres ?? 0;
  if (total < SHORTEST) return [];
  const time = reader(way.map((w) => w.metres), way.map((w) => w.seconds));
  return steps(total).map((metres) => {
    const from = Math.max(0, metres - 100), to = Math.min(total, metres + 100);
    return { metres, value: ((time(to) - time(from)) / (to - from)) * 1000 };
  });
}
export const paceSeries = (legs: readonly RouteLeg[]): Sample[] => paceAlong(follow(legs).flat());

/** Slower than this is standing, not walking. In metres per second. */
const STANDING = 0.6;

/** The slowest pace the chart has to show. Time spent standing is left out, so a stop doesn't flatten the running. */
export function paceLimit(legs: readonly RouteLeg[]): number {
  const way = follow(legs).flat();
  let seconds = 0;
  const moving = way.map((w, i) => {
    const before = way[i - 1];
    if (before && w.metres - before.metres >= (w.seconds - before.seconds) * STANDING) seconds += w.seconds - before.seconds;
    return { metres: w.metres, seconds };
  });
  const slowest = Math.max(0, ...paceAlong(moving).map((s) => s.value));
  // GPS that jumps around can look like standing all the time. Half of the run always stays on the chart.
  const all = paceAlong(way).map((s) => s.value).sort((a, b) => a - b);
  return Math.max(slowest, all[all.length >> 1] ?? 0);
}

/**
 * Metres above or below the start, averaged over 100 m. Not above the sea: Android counts from a smooth
 * earth, which in India is tens of metres away from it. Empty when the phone measured too few heights.
 */
export function heightSeries(legs: readonly RouteLeg[]): Sample[] {
  const points = legs.flat();
  const way = follow(legs).flat();
  const known = points.flatMap((p, i) => (p[3] === null ? [] : [{ at: way[i]!.metres, height: p[3] }]));
  if (!known.length || known.length < points.length * 0.8) return [];
  const height = reader(known.map((k) => k.at), known.map((k) => k.height));
  const total = way.at(-1)!.metres;
  const smooth = (metres: number) => {
    const around = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50].map((d) => metres + d).filter((m) => m >= 0 && m <= total);
    return around.reduce((sum, m) => sum + height(m), 0) / around.length;
  };
  const start = smooth(0);
  return steps(total).map((metres) => ({ metres, value: smooth(metres) - start }));
}

/** Round values for the lines behind a chart, from below the smallest value to above the largest. */
export function axis(values: readonly number[], sizes: readonly number[]): number[] {
  const low = Math.min(...values), high = Math.max(...values);
  const lines = (size: number) => Math.max(1, Math.ceil(high / size) - Math.floor(low / size));
  let size = sizes.find((s) => lines(s) <= 4) ?? sizes.at(-1)!;
  while (lines(size) > 5) size *= 2;
  return Array.from({ length: lines(size) + 1 }, (_, i) => (Math.floor(low / size) + i) * size);
}
