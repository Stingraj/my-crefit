import type { CategoryId, Exercise, Library } from '@/content/library';
import type { LadderId } from '@/content/path';
import type { Outing, Session, TrainingSet } from '@/db/repo';

import { clock, describeDay, type Day } from './dates';
import { formatAmount, formatPace } from './evidence';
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
    return [{
      session, metres: sum('metres'), seconds: sum('seconds'), tries: sum('attempts'), clean: sum('successes'), longest: Math.max(...mine.map((s) => s.metres ?? 0)),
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

export type OutdoorRecord = { title: string; value: string; day: Day; session: string };

/** The fastest time over a distance in any recording of a session. */
const fastest = (trip: Trip, metres: '1000' | '5000' | '10000') => { const all = trip.outings.flatMap((o) => o.efforts[metres] ?? []); return all.length ? Math.min(...all) : null; };
/** The highest speed held in any recording of a session. */
export const topOf = (trip: Pick<Trip, 'outings'>) => Math.max(0, ...trip.outings.map((o) => o.top_speed ?? 0)) || null;

/** The best of everything outdoors. Best times come from GPS runs only, because only they know every kilometre. */
export function outdoorRecords(kind: Kind, trips: readonly Trip[]): OutdoorRecord[] {
  const best = (title: string, value: (t: Trip) => number | null | undefined, text: (n: number) => string, lowest = false): OutdoorRecord[] => {
    let top: { trip: Trip; n: number } | null = null;
    for (const trip of [...trips].reverse()) {
      const n = value(trip);
      if (n && (!top || (lowest ? n < top.n : n > top.n))) top = { trip, n };
    }
    return top ? [{ title, value: text(top.n), day: top.trip.session.day, session: top.trip.session.id }] : [];
  };
  return kind === 'run'
    ? [
        ...best('Longest run', (t) => t.longest, distanceText),
        ...best('Fastest 1 km', (t) => fastest(t, '1000'), clock, true),
        ...best('Fastest 5 km', (t) => fastest(t, '5000'), clock, true),
        ...best('Fastest 10 km', (t) => fastest(t, '10000'), clock, true),
      ]
    : [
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
export function newRecords(kind: Kind, trip: Trip, trips: readonly Trip[]): OutdoorRecord[] {
  const until = trips.filter((t) => t.session.started_at <= trip.session.started_at);
  const before = outdoorRecords(kind, until.filter((t) => t.session.id !== trip.session.id));
  return outdoorRecords(kind, until).filter((r) => r.session === trip.session.id && before.some((b) => b.title === r.title));
}
