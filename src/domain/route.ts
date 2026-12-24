/** What a saved route says about pace and height, and which part of it may be shared. */
import { distance, type RouteLeg } from './track';

/** How much of the route is left out at each end of a shared picture, so it doesn't show where someone lives. */
export const HIDDEN_METRES = 200;

/** Metres and seconds from the start to one point. */
type Way = { metres: number; seconds: number };

/** The way to every point. Neither the distance nor the time between two stretches counts, because nobody ran there. */
function follow(legs: readonly RouteLeg[]): Way[][] {
  let metres = 0, seconds = 0;
  return legs.map((leg) => leg.map((p, i) => {
    const before = leg[i - 1];
    if (before) {
      metres += distance({ latitude: before[0], longitude: before[1] }, { latitude: p[0], longitude: p[1] });
      seconds += p[2] - before[2];
    }
    return { metres, seconds };
  }));
}

const between = (from: number, to: number, part: number) => from + (to - from) * part;

/** Metres of a route, without the jumps over pauses. */
export const lengthOf = (legs: readonly RouteLeg[]): number => follow(legs).flat().at(-1)?.metres ?? 0;

/** The route of one recording without its first and last `metres`. Nothing is left when it is too short for that. */
export function trimEnds(legs: readonly RouteLeg[], metres: number): RouteLeg[] {
  const ways = follow(legs);
  const from = metres, to = (ways.flat().at(-1)?.metres ?? 0) - metres;
  if (to - from < 1) return [];
  return legs.flatMap((leg, n) => {
    const kept = leg.flatMap((p, i): RouteLeg => {
      const at = ways[n]![i]!.metres;
      const before = leg[i - 1];
      const start = before ? ways[n]![i - 1]!.metres : at;
      // The new ends lie between recorded points.
      const cuts = [from, to].filter((cut) => start < cut && cut < at).map((cut): RouteLeg[number] => {
        const part = (cut - start) / (at - start);
        return [between(before![0], p[0], part), between(before![1], p[1], part), between(before![2], p[2], part), null];
      });
      return at >= from && at <= to ? [...cuts, p] : cuts;
    });
    return lengthOf([kept]) >= 1 ? [kept] : [];
  });
}

/** What may be seen of the routes of a session. Every recording has its own start and finish, so each one loses both ends. */
export const shareable = (recordings: readonly (readonly RouteLeg[])[]): RouteLeg[] => recordings.flatMap((legs) => trimEnds(legs, HIDDEN_METRES));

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
