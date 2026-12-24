/**
 * GPS maths: which positions to trust and what they add up to.
 * No screen and no storage code, so all of it is tested with made-up runs.
 */
export type Kind = 'run' | 'walk' | 'ride' | 'skate';
export const KINDS: readonly Kind[] = ['run', 'walk', 'ride', 'skate'];
/** Runs and walks are measured in pace, wheels in speed. */
export const usesSpeed = (kind: Kind) => kind === 'ride' || kind === 'skate';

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
/** Time that doesn't count, because nobody runs that fast. It is still going on while `to` is null. */
type Break = { from: number; to: number | null };
type Signal = {
  first: number; last: number; lost: number; breaks: Break[];
  /** Standing still, for example at a red light. Only kept with auto-pause on. */
  rests: Break[];
};
export type Trace = {
  kind: Kind; autoPause: boolean; points: TracePoint[]; metres: number; signal: Signal[];
  /** The newest position of any quality, for "GPS accurate to 6 metres". */
  latest: Fix | null;
  /** The last usable position, counted or not. */
  heard: Fix | null;
  /** Since when every position has been impossible, or slow enough again after a ride. */
  fast: number | null; slow: number | null;
  /** The usable positions of the last ten seconds, or of the last twenty while you stand, and the place where you stand. */
  near: Fix[]; spot: Place | null;
};

/** Worse positions than this are ignored. */
export const MAX_ACCURACY = 35;
/** Nobody is faster than this, in metres per second. A bigger jump is a GPS error. */
const FASTEST: Record<Kind, number> = { run: 12, walk: 8, ride: 30, skate: 25 };
/** Faster than this for a whole minute means an engine. The world record for one kilometre is run at 7.6. */
const STEADY: Record<Kind, number> = { run: 7, walk: 4, ride: 18, skate: 14 };
/** Staying this close to one spot for ten seconds, in metres, means standing. */
const STILL: Record<Kind, number> = { run: 7, walk: 4, ride: 10, skate: 6 };
const STANDING = 10_000;
/** Someone who gets this far in those ten seconds, in metres, is walking slowly. Less, and GPS wandering at a red light looks like walking. */
const DRIFT = 5;
/** A stop shorter than this may turn out to be slow walking after all. */
const BRIEF = 20_000;
const MINUTE = 60_000;
/** Without a usable position for longer than this, the signal counts as lost. */
const GAP = 15_000;
/** After a ride, this long at a normal speed means that you are on your feet again. */
const CALM = 20_000;
const STEP = 5;
/** Metres before a movement counts. Shorter steps add up the shaking of GPS: 1.2 % too much on a run instead of 0.5 %. */
const MOVE = 10;
/** A position that isn't counted is never further than this from the last one that is. */
const NEARBY = 15;
const EARTH = 6_371_000;
const rad = Math.PI / 180;

type Place = Pick<Fix, 'latitude' | 'longitude'>;

export function distance(a: Place, b: Place): number {
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const newTrace = (kind: Kind, autoPause = false): Trace => ({ kind, autoPause, points: [], metres: 0, signal: [], latest: null, heard: null, fast: null, slow: null, near: [], spot: null });

/** The last ten seconds or longer, with one position from before them. */
function lately(fixes: Fix[], time = STANDING): Fix[] {
  const from = fixes.at(-1)!.at - time;
  let i = 0;
  while (i + 1 < fixes.length && fixes[i + 1]!.at <= from) i++;
  return fixes.slice(i);
}

const middleOf = (places: readonly Place[]): Place => ({ latitude: places.reduce((n, p) => n + p.latitude, 0) / places.length, longitude: places.reduce((n, p) => n + p.longitude, 0) / places.length });

/**
 * The position from which someone moved on: the one where "stood until here, then went straight to the last
 * position" fits best. For someone who only moved slowly, that is the first one, so nothing was a stop.
 */
function setOff(fixes: readonly Fix[]): number {
  const end = fixes.at(-1)!;
  let best = 0, least = Infinity;
  for (let i = 0; i < fixes.length - 1; i++) {
    const spot = middleOf(fixes.slice(0, i + 1));
    const off = fixes.reduce((sum, p, n) => {
      const part = n <= i ? 0 : (p.at - fixes[i]!.at) / (end.at - fixes[i]!.at);
      return sum + distance(p, { latitude: between(spot.latitude, end.latitude, part), longitude: between(spot.longitude, end.longitude, part) }) ** 2;
    }, 0);
    if (off < least) { least = off; best = i; }
  }
  return best;
}

/** Which stretch a position belongs to, or -1 when it was taken before the start or during a pause. */
export const legAt = (legs: readonly Leg[], at: number) => legs.findIndex((leg) => at >= leg.started_at && at <= (leg.ended_at ?? Infinity));

/**
 * Adds new positions, oldest first. A position only counts when it is accurate enough,
 * could have been reached in the time, and is clearly away from the last one. That last
 * rule keeps the distance from growing while you wait at a crossing. A stretch that is too
 * fast for a person is left out with its time, so a forgotten Finish doesn't turn the way
 * home into a record. With auto-pause on, standing still stops the clock as well.
 */
export function extend(trace: Trace, fixes: readonly LegFix[]): Trace {
  const points = [...trace.points];
  const signal = trace.signal.map((s) => s && { ...s, breaks: s.breaks.map((b) => ({ ...b })), rests: s.rests.map((b) => ({ ...b })) });
  const limit = STEADY[trace.kind];
  const still = STILL[trace.kind];
  let { metres, latest, heard, fast, slow, near, spot } = trace;
  for (const fix of fixes) {
    if (!latest || fix.at > latest.at) latest = fix;
    if (fix.accuracy === null || fix.accuracy < 0 || fix.accuracy > MAX_ACCURACY) continue;
    const seen = signal[fix.leg];
    if (seen && fix.at <= seen.last) continue;
    const last = points.at(-1);
    if (last && fix.leg < last.leg) continue; // Arrived after recording had already been resumed.
    const measured = fix.altitude !== null && (fix.altitude_accuracy === null ? fix.altitude !== 0 : fix.altitude_accuracy > 0 && fix.altitude_accuracy <= 15);
    const point = { leg: fix.leg, at: fix.at, latitude: fix.latitude, longitude: fix.longitude, altitude: measured ? fix.altitude : null };
    const speed = fix.speed ?? (heard ? distance(heard, fix) / ((fix.at - heard.at) / 1000) : 0);
    heard = fix;
    if (!seen || last?.leg !== fix.leg) {
      signal[fix.leg] = { first: fix.at, last: fix.at, lost: 0, breaks: [], rests: [] };
      points.push({ ...point, metres }); // The way walked during a pause is not counted.
      fast = slow = spot = null;
      near = [fix];
      continue;
    }
    const leave = (from: number, to: number | null) => {
      seen.breaks.push({ from, to });
      seen.rests = seen.rests.filter((r) => r.from < from).map((r) => ({ from: r.from, to: Math.min(r.to ?? from, from) }));
      seen.last = fix.at;
      fast = slow = spot = null;
      near = [fix];
    };
    const ride = seen.breaks.at(-1);
    if (ride?.to === null) {
      seen.last = fix.at;
      slow = speed > limit ? null : slow ?? fix.at;
      if (slow === null || fix.at - slow < CALM) continue;
      ride.to = fix.at;
      slow = null;
      near = [fix];
      points.push({ ...point, metres });
      continue;
    }

    const moved = distance(last, fix);
    // Since the last counted position you were heard close to it, so a far jump after a long wait is a GPS error too.
    const reach = Math.min(fix.at - last.at, fix.at - seen.last + NEARBY / FASTEST[trace.kind] * 1000);
    if ((fix.speed !== null && fix.speed > FASTEST[trace.kind]) || moved > (FASTEST[trace.kind] * reach) / 1000 + Math.max(fix.accuracy, STEP)) {
      fast ??= fix.at;
      if (fix.at - fast > GAP) leave(fast, null);
      continue;
    }
    fast = null;
    const silent = fix.at - seen.last;
    if (silent > GAP && moved > (limit * silent) / 1000 + fix.accuracy) { // Nobody ran this far while the signal was gone.
      leave(seen.last, fix.at);
      points.push({ ...point, metres });
      continue;
    }
    const slowly = fix.speed !== null && fix.speed >= 0 && fix.speed < 0.5;
    const rest = seen.rests.at(-1);
    if (rest?.to === null && spot) {
      const from = spot;
      const away = distance(from, fix);
      // Someone who stood still before the signal went, and comes back close by, was in a shop.
      if (away <= still || (slowly && away < NEARBY)) {
        near = silent > GAP ? [fix] : lately([...near, fix], BRIEF);
        seen.last = fix.at;
        continue;
      }
      spot = null;
      if (silent > GAP && away < silent / 2000) { // Out through another door. The way inside isn't known, so neither it nor its time counts.
        rest.to = seen.last = fix.at;
        near = [fix];
        points.push({ ...point, metres });
        continue;
      }
      // Moving again. The way out began before it left the circle.
      let i = near.length - 1;
      if (silent <= GAP && fix.at - rest.from < BRIEF) i = setOff([...near, fix]);
      else while (i > 0 && distance(from, near[i - 1]!) < distance(from, near[i]!)) i--;
      rest.to = near[i]!.at;
      near = near.slice(i);
    }
    if (silent > GAP) seen.lost += silent;
    seen.last = fix.at;
    near = silent > GAP ? [fix] : lately([...near, fix]);
    const first = near[0]!;
    if (trace.autoPause && fix.at - first.at >= STANDING && !(fix.speed !== null && fix.speed >= 1) && near.every((p) => distance(first, p) <= still)
      && distance(middleOf(near.slice(0, 3)), middleOf(near.slice(-3))) < DRIFT) {
      seen.rests.push({ from: first.at, to: null });
      spot = middleOf(near);
      while (points.at(-1)!.at > first.at) points.pop(); // Shaking, not steps.
      metres = points.at(-1)!.metres;
      continue;
    }
    const standing = slowly && moved < NEARBY;
    if (standing || moved < Math.min(12, Math.max(MOVE, fix.accuracy / 2))) continue;
    metres += moved;
    points.push({ ...point, metres });

    // Slow traffic looks like fast running for a few seconds, but not for a whole minute.
    const start = Math.max(ride?.to ?? 0, seen.first);
    let i = points.length - 1;
    while (points[i]!.at > start && fix.at - points[i]!.at < MINUTE) i--;
    const minute = fix.at - points[i]!.at;
    if (minute < MINUTE || metres - points[i]!.metres <= (limit * minute) / 1000) continue;
    while (points[i + 1]!.metres - points[i]!.metres <= (limit * (points[i + 1]!.at - points[i]!.at)) / 1000) i++;
    points.length = i + 1;
    metres = points[i]!.metres;
    leave(points[i]!.at, null);
  }
  return { ...trace, points, signal, metres, latest, heard, fast, slow, near, spot };
}

/** Whether you are moving too fast for a run right now, for example in a car. Nothing is counted until that is over. */
export const isAway = (trace: Trace) => trace.signal.at(-1)?.breaks.at(-1)?.to === null;

/** Whether auto-pause has stopped the clock right now. */
export const isResting = (trace: Trace, legs: readonly Leg[]) => legs.at(-1)?.ended_at === null && trace.signal[legs.length - 1]?.rests.at(-1)?.to === null;

/** The parts of the way without a gap: a new one starts wherever the way from the last point wasn't counted, as after a pause or a ride. */
export function linesOf(trace: Trace): TracePoint[][] {
  const out: TracePoint[][] = [];
  for (const [i, p] of trace.points.entries()) {
    if (p.metres === trace.points[i - 1]?.metres || !i) out.push([]);
    out.at(-1)!.push(p);
  }
  return out;
}

/** Recorded time without the pauses. */
export const activeSeconds = (legs: readonly Leg[], now: number) => legs.reduce((sum, leg) => sum + Math.max(0, (leg.ended_at ?? now) - leg.started_at), 0) / 1000;

/** Milliseconds of some parts, all of them or those before a moment. */
const lengthOf = (parts: (seen: Signal) => Break[], trace: Trace, legs: readonly Leg[], now: number, until = Infinity) => trace.signal.reduce((sum, seen, leg) =>
  sum + (seen ? parts(seen) : []).reduce((n, b) => n + Math.max(0, Math.min(b.to ?? legs[leg]?.ended_at ?? now, until) - b.from), 0), 0);
const rides = (seen: Signal) => seen.breaks;
const ridesAndRests = (seen: Signal) => [...seen.breaks, ...seen.rests];

/** The time that counts: without pauses, and without rides. */
export const countedSeconds = (trace: Trace, legs: readonly Leg[], now: number) => Math.max(0, activeSeconds(legs, now) - lengthOf(ridesAndRests, trace, legs, now) / 1000);

const secondsAt = (trace: Trace, legs: readonly Leg[], leg: number, at: number) => activeSeconds(legs.slice(0, leg), at) + (at - legs[leg]!.started_at - lengthOf(ridesAndRests, trace, legs, at, at)) / 1000;

const between = (from: number, to: number, part: number) => from + (to - from) * part;

export const hasSignal = (trace: Trace, legs: readonly Leg[], now: number) => {
  const seen = trace.signal[legs.length - 1];
  return !!seen && now - seen.last < 10_000;
};

/** Metres per second over the last 20 seconds, or null when GPS can't tell. */
export function speedNow(trace: Trace, legs: readonly Leg[], now: number): number | null {
  const leg = legs.length - 1;
  if (leg < 0 || legs[leg]!.ended_at !== null || !hasSignal(trace, legs, now) || isAway(trace)) return null;
  if (isResting(trace, legs)) return 0;
  const seen = trace.signal[leg]!;
  const rest = seen.rests.at(-1);
  const back = Math.max(seen.breaks.at(-1)?.to ?? seen.first, rest?.to ?? 0);
  const mine = trace.points.filter((p) => p.leg === leg && p.at >= back && p.at > now - 40_000);
  const last = mine.at(-1);
  const to = last && now - last.at < 10_000 ? last.at : now;
  const from = Math.max(to - 20_000, back);
  if (to - from < 8000) return null;
  if (!last) return 0;
  // Nothing is measured during a rest, so the way out of it starts at the point before.
  let start = (back === rest?.to ? trace.points.findLast((p) => p.at < back) : undefined)?.metres ?? mine[0]!.metres;
  for (const [i, p] of mine.entries()) {
    if (p.at > from) break;
    const next = mine[i + 1];
    start = next ? between(p.metres, next.metres, Math.min(1, (from - p.at) / (next.at - p.at))) : p.metres;
  }
  return (trace.metres - start) / ((to - from) / 1000);
}

/** Seconds for each full kilometre, without pauses and rides. */
export function splitsOf(trace: Trace, legs: readonly Leg[]): number[] {
  const marks = [0];
  for (const [i, p] of trace.points.entries()) {
    const before = trace.points[i - 1];
    if (!before || before.leg !== p.leg) continue;
    while (p.metres >= marks.length * 1000) {
      const part = (marks.length * 1000 - before.metres) / (p.metres - before.metres);
      marks.push(secondsAt(trace, legs, p.leg, between(before.at, p.at, part)));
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
export function climbOf(trace: Trace): number | null {
  const lines = linesOf(trace).map((l) => l.flatMap((p) => (p.altitude === null ? [] : [p.altitude])));
  const known = lines.reduce((n, l) => n + l.length, 0);
  if (known < 20 || known < trace.points.length * 0.8) return null;
  let climb = 0;
  for (const heights of lines) {
    const smooth = heights.map((_, i) => { const some = heights.slice(Math.max(0, i - 4), i + 5); return some.reduce((a, b) => a + b, 0) / some.length; });
    let low = smooth[0] ?? 0;
    for (const h of smooth) {
      if (h < low) low = h;
      else if (h - low >= 3) { climb += h - low; low = h; }
    }
  }
  return Math.round(climb);
}

/** The distances with their own record. */
export const EFFORTS = [1000, 5000, 10000] as const;
export type Efforts = Partial<Record<`${(typeof EFFORTS)[number]}`, number>>;
export type Summary = {
  metres: number; seconds: number; climb: number | null; top_speed: number | null; splits: number[]; efforts: Efforts;
  /** Without a signal, or too fast for a person. */
  lost_seconds: number;
};

/** What is kept about a finished recording. It contains no places. */
export function summarise(trace: Trace, legs: readonly Leg[], now: number): Summary {
  const lost = legs.reduce((sum, leg, i) => {
    const end = leg.ended_at ?? now;
    const seen = trace.signal[i];
    if (!seen) return sum + (end - leg.started_at);
    const tail = seen.breaks.at(-1)?.to === null || seen.rests.at(-1)?.to === null ? 0 : end - seen.last;
    return sum + seen.lost + [seen.first - leg.started_at, tail].filter((gap) => gap > GAP).reduce((a, b) => a + b, 0);
  }, lengthOf(rides, trace, legs, now));
  return {
    metres: Math.round(trace.metres), seconds: Math.round(countedSeconds(trace, legs, now)), climb: climbOf(trace), top_speed: topSpeed(trace),
    splits: splitsOf(trace, legs), lost_seconds: Math.round(lost / 1000),
    efforts: Object.fromEntries(EFFORTS.flatMap((metres) => { const seconds = fastest(trace, metres); return seconds === null ? [] : [[String(metres), seconds]]; })) as Efforts,
  };
}

/** A saved route: one line for each stretch between pauses or rides, as [latitude, longitude, seconds, height]. */
export type RouteLeg = [number, number, number, number | null][];

export function routeOf(trace: Trace, legs: readonly Leg[]): RouteLeg[] {
  return linesOf(trace).filter((l) => l.length > 1).map((l) => l.map((p) => [Number(p.latitude.toFixed(6)), Number(p.longitude.toFixed(6)), Math.round(secondsAt(trace, legs, p.leg, p.at)), p.altitude === null ? null : Math.round(p.altitude)]));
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
