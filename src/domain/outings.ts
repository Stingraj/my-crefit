import type { Exercise, Library } from '@/content/library';
import type { BodyCheck, Outing, Session, TrainingSet } from '@/db/repo';

import { clock, describeDay, type Day } from './dates';
import { formatAmount, formatPace } from './evidence';
import { DISTANCES, effortsOf, isCorrected, recordRows, recordsOf, type Efforts } from './runs';
import type { Kind } from './track';

export const WORDS: Record<Kind, { title: string; one: string; many: string; category: 'running' | 'skating'; ladder: 'engine' | 'skateboard' }> = {
  run: { title: 'Run', one: 'run', many: 'runs', category: 'running', ladder: 'engine' },
  skate: { title: 'Skate', one: 'skate', many: 'skates', category: 'skating', ladder: 'skateboard' },
};

/** What GPS can record for an exercise: one long run, or a free skate. Sprints and intervals are too short for phone GPS. */
export function outdoorKind(e: Pick<Exercise, 'category' | 'measure' | 'rule'>): Kind | null {
  if (e.rule.sets !== 1 || (e.measure !== 'distance' && e.measure !== 'hold')) return null;
  return e.category === 'running' ? 'run' : e.category === 'skating' ? 'skate' : null;
}

/** One session outdoors, whether GPS recorded it or it was typed in. */
export type Trip = {
  session: Session; metres: number; seconds: number; tries: number; clean: number;
  /** What GPS measured. Missing for typed runs, and for runs whose numbers were corrected by hand. */
  outing?: Outing;
  /** The recording, also when its numbers were corrected. Routes are saved under this id. */
  recording?: string;
  /** The longest single run in the session. */
  longest: number;
  /** The best time in the session for each distance that has one. */
  efforts: Efforts;
};
type Records = { sessions: readonly Session[]; sets: readonly TrainingSet[]; library: Library; outings: readonly Outing[] };

/** All runs or skates, newest first. */
export function tripsOf(kind: Kind, { sessions, sets, library, outings }: Records): Trip[] {
  const { category } = WORDS[kind];
  return sessions.flatMap((session): Trip[] => {
    const mine = sets.filter((s) => s.session_id === session.id && library.find(s.step_id)?.category === category);
    if (!mine.length) return [];
    const sum = (key: 'metres' | 'seconds' | 'attempts' | 'successes') => mine.reduce((n, s) => n + (s[key] ?? 0), 0);
    const recorded = outings.find((o) => o.session_id === session.id);
    const outing = recorded && mine.some((s) => s.id === recorded.id && !isCorrected(recorded, s)) ? recorded : undefined;
    const times = kind === 'run' ? mine.map((s) => effortsOf(s, outings.find((o) => o.id === s.id))) : [];
    const efforts: Efforts = Object.fromEntries(DISTANCES.flatMap((d) => { const all = times.flatMap((t) => t[d] ?? []); return all.length ? [[d, Math.min(...all)]] : []; }));
    return [{ session, efforts, metres: sum('metres'), seconds: sum('seconds'), tries: sum('attempts'), clean: sum('successes'), longest: Math.max(...mine.map((s) => s.metres ?? 0)), ...(outing && { outing }), ...(recorded && { recording: recorded.id }) }];
  });
}

export const pace = (metres: number, seconds: number): number | null => (metres >= 100 && seconds > 0 ? seconds / (metres / 1000) : null);
export const kmh = (metresPerSecond: number) => `${(metresPerSecond * 3.6).toFixed(1)} km/h`;
export const distanceText = (metres: number) => formatAmount({ measure: 'distance' }, metres);

/** What a trip was, in a few words. */
export function tripText(kind: Kind, trip: Pick<Trip, 'metres' | 'seconds' | 'tries' | 'clean'>): string {
  const speed = kind === 'run' ? pace(trip.metres, trip.seconds) : null;
  return [trip.metres ? distanceText(trip.metres) : '', trip.seconds ? clock(trip.seconds) : '', speed ? formatPace(speed) : '', trip.tries ? `${trip.clean} of ${trip.tries} clean` : ''].filter(Boolean).join(', ');
}

/** A record and the screen that shows where it came from. */
export type OutdoorRecord = { title: string; value: string; day: Day; open: string };
const pageOf = (trip: Trip) => `/session/${trip.session.id}`;

/** The best of everything outdoors. For runs these are the same records as in the history. */
export function outdoorRecords(kind: Kind, trips: readonly Trip[], checks: readonly BodyCheck[] = []): OutdoorRecord[] {
  if (kind === 'run') {
    const runs = trips.map((t) => ({ day: t.session.day, open: pageOf(t), metres: t.longest, efforts: t.efforts })).reverse();
    return recordRows(recordsOf(runs, checks)).flatMap(({ title, record, text }) => (record ? [{ title, value: text(record.value), day: record.day, open: record.open }] : []));
  }
  const best = (title: string, value: (t: Trip) => number | null | undefined, text: (n: number) => string): OutdoorRecord[] => {
    let top: { trip: Trip; n: number } | null = null;
    for (const trip of [...trips].reverse()) {
      const n = value(trip);
      if (n && (!top || n > top.n)) top = { trip, n };
    }
    return top ? [{ title, value: text(top.n), day: top.trip.session.day, open: pageOf(top.trip) }] : [];
  };
  return [
    ...best('Longest distance', (t) => t.longest, distanceText),
    ...best('Longest session', (t) => t.seconds, clock),
    ...best('Top speed', (t) => t.outing?.top_speed, kmh),
  ];
}

const NEAR = 0.15;

/** One sentence that sets a run or skate next to an earlier one. A pace is only compared over a similar distance. */
export function comparison(kind: Kind, trip: Trip, trips: readonly Trip[], today: Day): string | null {
  const earlier = trips.filter((t) => t.session.id !== trip.session.id && t.session.started_at < trip.session.started_at && t.metres > 0);
  if (!earlier.length || !trip.metres) return null;
  const last = earlier[0]!;
  const word = WORDS[kind].one;
  if (kind === 'run') {
    const mine = pace(trip.metres, trip.seconds);
    const alike = earlier.find((t) => Math.abs(t.metres / trip.metres - 1) <= NEAR && pace(t.metres, t.seconds));
    if (mine && alike) {
      const change = Math.round(pace(alike.metres, alike.seconds)! - mine);
      const when = `your ${distanceText(alike.metres)} run ${describeDay(alike.session.day, today)}`;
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
  return outdoorRecords(kind, until, known).filter((r) => r.open === pageOf(trip) && before.some((b) => b.title === r.title));
}
