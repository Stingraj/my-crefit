import { clock } from './dates';

/** Time and distance of a recorded activity, worked out from its saved positions and button presses. */

export type Sport = 'run' | 'walk' | 'ride' | 'skate';
/** Where the phone was. `at` is when it was measured, in milliseconds. */
export type Position = { at: number; latitude: number; longitude: number; accuracy: number | null; altitude: number | null };
export type Press = { at: number; press: 'start' | 'pause' | 'resume' | 'finish' };
export type TrackEvent = Position | Press;

/** `fastest` in metres per second: anything quicker is a GPS mistake. `still`: staying this close to one spot means standing. */
const RULES: Record<Sport, { fastest: number; still: number }> = {
  run: { fastest: 12, still: 7 }, walk: { fastest: 12, still: 4 }, ride: { fastest: 30, still: 10 }, skate: { fastest: 22, still: 6 },
};
/** A position with a larger possible error, in metres, is not used. */
export const WEAK = 40;
/** Up to this long without a position, a straight line is close enough to the truth. */
const LONGEST_GAP = 60_000;
/** Standing this long pauses the activity. */
const STANDING = 10_000;
/** After this many impossible positions in a row, the last good one is no longer where you are. */
const LOST_TRACK = 4;
/** Metres before a movement counts. Measured on 300 kinds of GPS shaking: shorter steps add up the shaking. */
const STEP = 14;
/** A detour larger than this part of a step is a real corner, so long steps don't cut it off. */
const BEND = 0.15;
/** The clock on the screen waits when no position came in for this long. */
export const QUIET = 10_000;

/** A position with the totals at that moment, so that standing still can be taken back. */
type Seen = Position & { metres: number; ms: number };

export type Track = {
  sport: Sport; autoPause: boolean;
  /** `still` is the automatic pause. */
  state: 'ready' | 'recording' | 'still' | 'paused' | 'finished';
  /** The last moment that was used. */
  at: number;
  movingMs: number;
  /** Time that isn't in the totals because no position came in. */
  lostMs: number;
  /** Metres up to `from`. The bit from there to `last` is still open, because it may be GPS shaking. */
  counted: number; countedMs: number;
  from: Position | null; last: Position | null;
  recent: Seen[];
  /** Impossibly far positions in a row. */
  odd: number;
  /** Moving time at the end of each full kilometre. */
  kilometres: number[];
};

const RADIUS = 6_371_000;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
type Place = Pick<Position, 'latitude' | 'longitude'>;

export function metresBetween(a: Place, b: Place): number {
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function newTrack(sport: Sport, autoPause: boolean): Track {
  return { sport, autoPause, state: 'ready', at: 0, movingMs: 0, lostMs: 0, counted: 0, countedMs: 0, from: null, last: null, recent: [], odd: 0, kilometres: [] };
}

export function replay(sport: Sport, autoPause: boolean, events: readonly TrackEvent[]): Track {
  return [...events].sort((a, b) => a.at - b.at).reduce(step, newTrack(sport, autoPause));
}

/** Adds one event. Events must come in the order in which they happened. */
export function step(t: Track, event: TrackEvent): Track {
  return 'press' in event ? onPress(t, event) : onPosition(t, event);
}

export function metresOf(t: Track): number {
  return t.counted + (t.state === 'recording' && t.from && t.last ? metresBetween(t.from, t.last) : 0);
}

/** Moving time for a clock on the screen. It runs between positions, but not on and on without them. */
export function timeOf(t: Track, now: number): number {
  return t.movingMs + (t.state === 'recording' ? Math.min(QUIET, Math.max(0, now - t.at)) : 0);
}

/** Sets the counted distance, and notes the time of every kilometre that was passed on the way. */
function count(t: Track, metres: number, ms: number): Track {
  let { kilometres } = t;
  while (metres >= (kilometres.length + 1) * 1000) {
    const part = ((kilometres.length + 1) * 1000 - t.counted) / (metres - t.counted);
    kilometres = [...kilometres, Math.round(t.countedMs + (ms - t.countedMs) * Math.max(0, part))];
  }
  return { ...t, counted: metres, countedMs: ms, kilometres };
}

/** Closes the line at a moment in time. The next position starts a new one. */
function close(t: Track, at: number): Track {
  const gap = t.state === 'recording' ? at - t.at : 0;
  const ms = t.movingMs + (gap <= LONGEST_GAP ? gap : 0);
  return { ...count(t, metresOf(t), ms), at, movingMs: ms, lostMs: t.lostMs + (gap > LONGEST_GAP ? gap : 0), from: null, last: null, recent: [], odd: 0 };
}

/** Starts a new line at a position. */
function begin(t: Track, p: Position): Track {
  const closed = close({ ...t, state: 'recording', last: t.state === 'still' ? t.from : t.last }, p.at);
  return { ...closed, from: p, last: p, recent: [{ ...p, metres: closed.counted, ms: closed.movingMs }] };
}

function onPress(t: Track, { press, at }: Press): Track {
  const going = t.state === 'recording' || t.state === 'still';
  if (press === 'start' || press === 'resume') return going || t.state === 'finished' ? t : { ...close(t, at), state: 'recording' };
  if (press === 'pause') return going ? { ...close(t, at), state: 'paused' } : t;
  return { ...close(t, at), state: 'finished' };
}

/** The last ten seconds, with one position from before them. */
function lately(seen: Seen[], at: number): Seen[] {
  let first = 0;
  while (first + 1 < seen.length && seen[first + 1]!.at <= at - STANDING) first++;
  return seen.slice(first);
}

function onPosition(t: Track, p: Position): Track {
  if ((t.state !== 'recording' && t.state !== 'still') || p.at <= t.at || (p.accuracy ?? 0) > WEAK) return t;
  if (!t.last || !t.from) return begin(t, p);
  const { fastest, still } = RULES[t.sport];
  const gap = p.at - t.at;
  const away = metresBetween(t.from, p);

  if (gap > LONGEST_GAP) return t.state === 'still' && away <= still ? { ...t, at: p.at, last: p, recent: [], odd: 0 } : begin(t, p);

  if (metresBetween(t.last, p) / (gap / 1000) > fastest) {
    return t.odd + 1 < LOST_TRACK ? { ...t, odd: t.odd + 1 } : begin({ ...t, from: null, last: null, counted: metresOf(t) }, p);
  }

  if (t.state === 'still') {
    const recent = lately([...t.recent, { ...p, metres: t.counted, ms: t.movingMs }], p.at);
    if (away <= still) return { ...t, at: p.at, last: p, recent, odd: 0 };
    // Moving again. Look back to where the way out began, so the first steps count too.
    const spot = t.from;
    let i = recent.length - 1;
    while (i > 0 && metresBetween(spot, recent[i - 1]!) < metresBetween(spot, recent[i]!)) i--;
    const left = recent[i]!;
    const since = recent.slice(i).map((r) => ({ ...r, metres: t.counted + metresBetween(left, r), ms: t.movingMs + r.at - left.at }));
    return { ...t, state: 'recording', at: p.at, movingMs: since.at(-1)!.ms, from: left, last: p, recent: since, odd: 0 };
  }

  const ms = t.movingMs + gap;
  // A step smaller than the GPS error may be no step at all, so it waits until it is larger.
  const enough = Math.min(25, Math.max(STEP, p.accuracy ?? 0));
  // A corner makes the way there clearly longer than the straight line. Shaking makes it a little longer.
  const bend = away < enough ? 0 : Math.max(0, ...t.recent.filter((r) => r.at > t.from!.at).map((r) => metresBetween(t.from!, r) + metresBetween(r, p) - away));
  const next: Track = { ...(away >= enough ? { ...count(t, t.counted + away + (bend > enough * BEND ? bend : 0), ms), from: p } : t), at: p.at, movingMs: ms, last: p, odd: 0 };
  const recent = lately([...t.recent, { ...p, metres: metresOf(next), ms }], p.at);
  const first = recent[0]!;
  if (t.autoPause && p.at - first.at >= STANDING && recent.every((r) => metresBetween(first, r) <= still)) {
    const middle = { ...p, latitude: recent.reduce((n, r) => n + r.latitude, 0) / recent.length, longitude: recent.reduce((n, r) => n + r.longitude, 0) / recent.length };
    return { ...next, state: 'still', movingMs: first.ms, counted: first.metres, countedMs: first.ms, from: middle, recent };
  }
  return { ...next, recent };
}

/** Kilometres with two decimals, rounded down: 4.99 is not 5 yet. */
export const distanceText = (metres: number) => (Math.floor(metres / 10) / 100).toFixed(2);

const TOO_SHORT = 50;
/** Minutes and seconds per kilometre. */
export function paceText(metres: number, ms: number): string {
  const seconds = ms / metres;
  return metres < TOO_SHORT || seconds >= 3600 ? '–' : clock(seconds);
}
/** Kilometres an hour. */
export function speedText(metres: number, ms: number): string {
  return metres < TOO_SHORT || ms <= 0 ? '–' : ((metres * 3600) / ms).toFixed(1);
}
/** Runs and walks are measured in pace, wheels in speed. */
export const usesSpeed = (sport: Sport) => sport === 'ride' || sport === 'skate';

const some = (n: number, name: string) => (n ? [`${n} ${name}${n === 1 ? '' : 's'}`] : []);
function sayTime(ms: number): string {
  const s = Math.round(ms / 1000);
  return [...some(Math.floor(s / 3600), 'hour'), ...some(Math.floor((s % 3600) / 60), 'minute'), ...some(s % 60, 'second')].join(' ') || '0 seconds';
}

/** What the voice says after a full kilometre. */
export function sayKilometre({ sport, kilometres }: Track): string {
  const time = kilometres.at(-1) ?? 0;
  const lap = time - (kilometres.at(-2) ?? 0);
  return `${some(kilometres.length, 'kilometre')[0] ?? 'Started'}. Time, ${sayTime(time)}. Last kilometre, ${usesSpeed(sport) ? `${Math.round(3_600_000 / Math.max(1, lap))} kilometres an hour` : sayTime(lap)}.`;
}
