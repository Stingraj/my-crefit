import type { CategoryId, Exercise, Library } from '@/content/library';
import type { LadderId } from '@/content/path';
import type { BodyCheck, Outing, Session, TrainingSet } from '@/db/repo';

import { clock, describeDay, type Day } from './dates';
import { formatAmount, formatPace, WORLD_RECORD } from './evidence';
import { KINDS, usesSpeed, type Kind } from './track';

export const WORDS: Record<Kind, { title: string; one: string; many: string; category: CategoryId; ladder?: LadderId; /** What people do, as in "faster than anyone runs". */ does: string }> = {
  run: { title: 'Run', one: 'run', many: 'runs', category: 'running', ladder: 'engine', does: 'runs' },
  walk: { title: 'Walk', one: 'walk', many: 'walks', category: 'walking', does: 'walks' },
  ride: { title: 'Ride', one: 'ride', many: 'rides', category: 'cycling', does: 'cycles' },
  skate: { title: 'Skate', one: 'skate', many: 'skates', category: 'skating', ladder: 'skateboard', does: 'skates' },
};

/** What GPS can record for an exercise: one long run, walk or ride, or a free skate. Sprints and intervals are too short for phone GPS. */
export function outdoorKind(e: Pick<Exercise, 'category' | 'measure' | 'rule' | 'style' | 'areas' | 'parts'>): Kind | null {
  return e.rule.sets !== 1 || (e.measure !== 'distance' && e.measure !== 'hold') ? null : wayOf(e);
}
/** Whether something is done running, walking, riding or skating. Joggling is a run too. */
export function wayOf(e: Pick<Exercise, 'category' | 'style' | 'areas' | 'parts'>): Kind | null {
  if (e.category !== 'combos') return KINDS.find((kind) => WORDS[kind].category === e.category) ?? null;
  return e.style !== 'together' ? null : e.areas?.includes('engine') ? 'run' : e.areas?.includes('skateboard') ? 'skate' : e.parts?.includes('walk-easy') ? 'walk' : null;
}

/** One steady run, not a set of sprints or intervals and not a walk with some running. */
export const isWholeRun = (e: Exercise | null) => !!e && e.measure === 'distance' && outdoorKind(e) === 'run';

/** The longest run ever saved, in metres. */
export const longestRun = (sets: readonly TrainingSet[], library: Library) => sets.reduce((far, s) => { const e = s.metres && s.metres > far ? library.find(s.step_id) : null; return e && wayOf(e) === 'run' ? s.metres! : far; }, 0);

/**
 * The sets that count for one exercise. Usually its own. A distance step of the running ladder
 * also takes every other whole run, because 6 km is 6 km whatever it was logged as.
 */
export function proof(step: Exercise, sets: readonly TrainingSet[], library: Library): TrainingSet[] {
  if (step.ladder !== 'engine' || !isWholeRun(step)) return sets.filter((s) => s.step_id === step.id);
  return sets.flatMap((s) => (s.step_id === step.id ? [s] : s.metres && isWholeRun(library.find(s.step_id)) ? [{ ...s, step_id: step.id }] : []));
}

/** The distances with a best time, in metres. */
const DISTANCES = ['1000', '5000', '10000'] as const;
type Distance = (typeof DISTANCES)[number];
/** A typed run may be this much longer than a distance and still count as a time for it. */
const CLOSE = 1.05;

/** GPS knows the fastest stretches inside a run. A typed or corrected run only has a time for the distance it matches. */
function effortsOf(set: Pick<TrainingSet, 'metres' | 'seconds'>, outing?: Outing): Partial<Record<Distance, number>> {
  if (outing && !isCorrected(outing, set)) return outing.efforts;
  const { metres, seconds } = set;
  const distance = metres && seconds && seconds / (metres / 1000) >= WORLD_RECORD ? DISTANCES.find((d) => metres >= Number(d) && metres <= Number(d) * CLOSE) : undefined;
  return distance ? { [distance]: seconds! } : {};
}

/** One session outdoors, whether GPS recorded it or it was typed in. */
export type Trip = {
  session: Session; metres: number; seconds: number; tries: number; clean: number;
  /** Seconds per kilometre, from the sets that have both a distance and a time. */
  pace: number | null;
  /** What GPS measured, oldest first. Without typed runs, and without runs whose numbers were corrected by hand. */
  outings: Outing[];
  /** All recordings, also corrected ones. Routes are saved under these ids. */
  recordings: string[];
  /** The longest single run in the session. */
  longest: number;
  /** The best time in the session for each distance that has one. Only for runs. */
  efforts: Partial<Record<Distance, number>>;
};
type Records = { sessions: readonly Session[]; sets: readonly TrainingSet[]; library: Library; outings: readonly Outing[] };

/** After a correction by hand, the splits and best times of the recording are no longer true. */
export const isCorrected = (outing: Outing, set: Pick<TrainingSet, 'metres' | 'seconds'>) =>
  Math.abs((set.metres ?? 0) - outing.metres) > 10 || Math.abs((set.seconds ?? 0) - outing.seconds) > 1; // Forms round a little.

/** All runs, walks, rides or skates, newest first. */
export function tripsOf(kind: Kind, { sessions, sets, library, outings }: Records): Trip[] {
  return sessions.flatMap((session): Trip[] => {
    const mine = sets.filter((s) => { const e = s.session_id === session.id ? library.find(s.step_id) : null; return !!e && wayOf(e) === kind; });
    if (!mine.length) return [];
    const sum = (key: 'metres' | 'seconds' | 'attempts' | 'successes', of = mine) => of.reduce((n, s) => n + (s[key] ?? 0), 0);
    const timed = mine.filter((s) => s.metres && s.seconds);
    const recorded = mine.flatMap((s) => { const o = outings.find((x) => x.id === s.id && x.kind === kind); return o ? [{ o, true: !isCorrected(o, s) }] : []; });
    const times = kind === 'run' ? mine.map((s) => effortsOf(s, outings.find((o) => o.id === s.id))) : [];
    return [{
      session, efforts: Object.fromEntries(DISTANCES.flatMap((d) => { const all = times.flatMap((t) => t[d] ?? []); return all.length ? [[d, Math.min(...all)]] : []; })), metres: sum('metres'), seconds: sum('seconds'), tries: sum('attempts'), clean: sum('successes'), longest: Math.max(...mine.map((s) => s.metres ?? 0)),
      pace: pace(sum('metres', timed), sum('seconds', timed)), outings: recorded.filter((r) => r.true).map((r) => r.o), recordings: recorded.map((r) => r.o.id),
    }];
  });
}

export const pace = (metres: number, seconds: number): number | null => (metres >= 100 && seconds > 0 ? seconds / (metres / 1000) : null);
export const kmh = (metresPerSecond: number) => `${(metresPerSecond * 3.6).toFixed(1)} km/h`;
export const distanceText = (metres: number) => formatAmount({ measure: 'distance' }, metres);

/** What a trip was, in a few words. */
export function tripText(kind: Kind, trip: Pick<Trip, 'metres' | 'seconds' | 'tries' | 'clean' | 'pace'>): string {
  const speed = kind === 'skate' ? null : trip.pace;
  return [trip.metres ? distanceText(trip.metres) : '', trip.seconds ? clock(trip.seconds) : '', speed ? (usesSpeed(kind) ? kmh(1000 / speed) : formatPace(speed)) : '', trip.tries ? `${trip.clean} of ${trip.tries} clean` : ''].filter(Boolean).join(', ');
}

/** A record and the screen that shows where it came from. */
export type OutdoorRecord = { title: string; value: string; day: Day; open: `/session/${string}` | `/body-check/${string}` };

/** The highest speed held in any recording of a session. */
export const topOf = (trip: Pick<Trip, 'outings'>) => Math.max(0, ...trip.outings.map((o) => o.top_speed ?? 0)) || null;

/** The best of everything outdoors. The first of two equal results keeps the record. The kilometre of a Body Check is a run too. */
export function outdoorRecords(kind: Kind, trips: readonly Trip[], checks: readonly BodyCheck[] = []): OutdoorRecord[] {
  type Result = { n: number; day: Day; open: OutdoorRecord['open'] };
  const oldest = [...trips].reverse();
  const best = (title: string, value: (t: Trip) => number | null | undefined, text: (n: number) => string, lowest = false, more: Result[] = []): OutdoorRecord[] => {
    const all = [...oldest.flatMap((t): Result[] => { const n = value(t); return n ? [{ n, day: t.session.day, open: `/session/${t.session.id}` }] : []; }), ...more].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
    const top = all.reduce<Result | null>((a, b) => (!a || (lowest ? b.n < a.n : b.n > a.n) ? b : a), null);
    return top ? [{ title, value: text(top.n), day: top.day, open: top.open }] : [];
  };
  if (kind === 'run') {
    const tested = checks.flatMap((c) => c.results.flatMap((r): Result[] => (r.test === 'run_1km' && r.value && !r.pain ? [{ n: r.value, day: c.day, open: `/body-check/${c.id}` }] : [])));
    return [
      ...best('Longest run', (t) => t.longest, distanceText),
      ...DISTANCES.flatMap((d) => best(`Fastest ${Number(d) / 1000} km`, (t) => t.efforts[d], clock, true, d === '1000' ? tested : [])),
    ];
  }
  return [
    ...best('Longest distance', (t) => t.longest, distanceText),
    ...best('Longest session', (t) => t.seconds, clock),
    ...(usesSpeed(kind) ? best('Top speed', topOf, kmh) : []),
  ];
}

const NEAR = 0.15;

/** One sentence that sets a trip next to an earlier one. A pace is only compared over a similar distance. */
export function comparison(kind: Kind, trip: Trip, trips: readonly Trip[], today: Day): string | null {
  const earlier = trips.filter((t) => t.session.id !== trip.session.id && t.session.started_at < trip.session.started_at && t.metres > 0);
  if (!earlier.length || !trip.metres) return null;
  const last = earlier[0]!;
  const word = WORDS[kind].one;
  if (!usesSpeed(kind)) {
    const mine = trip.pace;
    const alike = earlier.find((t) => Math.abs(t.metres / trip.metres - 1) <= NEAR && t.pace);
    if (mine && alike) {
      const change = Math.round(alike.pace! - mine);
      const when = `your ${distanceText(alike.metres)} ${word} ${describeDay(alike.session.day, today)}`;
      if (Math.abs(change) < 3) return `The same pace as ${when}.`;
      return `${clock(Math.abs(change))} per km ${change > 0 ? 'faster' : 'slower'} than ${when}.`;
    }
  }
  const more = trip.metres - last.metres;
  if (Math.abs(more) < 100) return `As far as your last ${word}, ${describeDay(last.session.day, today)}.`;
  return `${distanceText(Math.abs(more))} ${more > 0 ? 'further' : 'shorter'} than your last ${word}, ${describeDay(last.session.day, today)}.`;
}

/** Records that this trip set, compared with everything before it. */
export function newRecords(kind: Kind, trip: Trip, trips: readonly Trip[], checks: readonly BodyCheck[] = []): OutdoorRecord[] {
  const known = checks.filter((c) => c.finished_at && c.finished_at <= trip.session.started_at);
  const until = trips.filter((t) => t.session.started_at <= trip.session.started_at);
  const before = outdoorRecords(kind, until.filter((t) => t.session.id !== trip.session.id), known);
  return outdoorRecords(kind, until, known).filter((r) => r.open === `/session/${trip.session.id}` && before.some((b) => b.title === r.title));
}
