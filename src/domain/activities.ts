import type { Library } from '@/content/library';
import type { Session, TrainingSet } from '@/db/repo';

import { clock, dayLabel, type Day } from './dates';
import { formatPace } from './evidence';
import { distanceText, kmh, wayOf, WORDS } from './outings';
import type { Period } from './stats';
import { sessionMinutes } from './today';
import { KINDS, usesSpeed, type Kind } from './track';

/** What a set belongs to. Everything that isn't done outdoors on foot or on wheels is a workout. */
export type Part = Kind | 'workout';
export type Filter = 'all' | Part;
export const PARTS: readonly Part[] = [...KINDS, 'workout'];

/** One session in the history, or the part of it that fits the filter. */
export type Activity = {
  session: Session; kind: Part | 'mixed'; sets: number; metres: number; seconds: number; tries: number; clean: number;
  /** The recorded time to the second, when every set has one. `seconds` is what counts in the totals. */
  timed: number | null;
  /** The sets it is made of. */
  ids: string[]; steps: string[];
};
type Records = { sessions: readonly Session[]; sets: readonly TrainingSet[]; library: Library };

const partOf = (set: TrainingSet, library: Library): Part => { const e = library.find(set.step_id); return (e && wayOf(e)) ?? 'workout'; };
const add = (sets: readonly TrainingSet[], key: 'metres' | 'seconds' | 'attempts' | 'successes') => sets.reduce((n, s) => n + (s[key] ?? 0), 0);

/** The kinds of activity someone has ever saved. */
export const partsIn = ({ sets, library }: Pick<Records, 'sets' | 'library'>): Part[] => { const have = new Set(sets.map((s) => partOf(s, library))); return PARTS.filter((p) => have.has(p)); };

/** The sessions of a period, newest first. A session with a run and strength work appears under both filters, each with its own part. */
export function activities(h: Records, filter: Filter, from: Day, to: Day): Activity[] {
  const bySession = new Map<string, TrainingSet[]>();
  for (const set of h.sets) { const mine = bySession.get(set.session_id); if (mine) mine.push(set); else bySession.set(set.session_id, [set]); }
  return h.sessions.filter((s) => s.day >= from && s.day <= to).sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).flatMap((session): Activity[] => {
    const all = bySession.get(session.id) ?? [];
    const mine = filter === 'all' ? all : all.filter((s) => partOf(s, h.library) === filter);
    if (!mine.length) return [];
    const parts = new Set(all.map((s) => partOf(s, h.library)));
    const whole = sessionMinutes(session, all) * 60;
    const every = mine.every((s) => s.seconds) ? add(mine, 'seconds') : null;
    const seconds = filter === 'all' ? whole
      : filter === 'workout' ? (parts.size === 1 ? whole : Math.max(0, whole - add(all.filter((s) => partOf(s, h.library) !== 'workout'), 'seconds')))
        // A run has its own clock. One without a time took as long as its session.
        : every ?? (parts.size === 1 ? whole : add(mine, 'seconds'));
    return [{
      session, kind: filter !== 'all' ? filter : parts.size > 1 ? 'mixed' : [...parts][0]!, sets: mine.length, seconds, timed: every, tries: add(mine, 'attempts'), clean: add(mine, 'successes'),
      metres: add(mine.filter((s) => partOf(s, h.library) !== 'workout'), 'metres'), ids: mine.map((s) => s.id), steps: [...new Set(mine.map((s) => s.step_id))],
    }];
  });
}

/** One line of the list: when it was, the numbers behind it, and the one that matters most. */
export function describeActivity({ session, kind, sets, metres, seconds, timed, tries, clean }: Activity, today: Day): { detail: string; value: string } {
  const line = (...parts: string[]) => [dayLabel(session.day, today), ...parts].filter(Boolean).join(', ');
  const time = seconds ? timeText(seconds) : '';
  const count = `${sets} ${sets === 1 ? 'set' : 'sets'}`;
  const way = metres ? distanceText(metres) : '';
  const landed = kind === 'skate' && tries ? `${clean} of ${tries} clean` : '';
  if (kind === 'workout' || kind === 'mixed' || !way) return { detail: line(landed || count, way), value: time };
  const speed = kind === 'skate' || !timed || metres < 1000 ? '' : usesSpeed(kind) ? kmh(metres / timed) : formatPace(timed / (metres / 1000));
  return { detail: line(timed ? clock(timed) : time, speed, landed), value: way };
}

export type Sum = { count: number; metres: number; seconds: number };
export const sumUp = (list: readonly Activity[]): Sum => list.reduce((n, a) => ({ count: n.count + 1, metres: n.metres + a.metres, seconds: n.seconds + a.seconds }), { count: 0, metres: 0, seconds: 0 });

/** Distances in totals. */
export const kmText = (metres: number) => `${Number((metres / 1000).toFixed(1))} km`;

export function timeText(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return [hours ? `${hours} h` : '', minutes % 60 || !hours ? `${minutes % 60} min` : ''].filter(Boolean).join(' ');
}

/** Runs, walks and rides are about how far, everything else is about how long. */
export const byDistance = (filter: Filter) => filter === 'run' || filter === 'walk' || filter === 'ride';
export const nounOf = (filter: Filter, count: number): string => {
  const [one, many] = filter === 'all' ? ['session', 'sessions'] : filter === 'workout' ? ['workout', 'workouts'] : [WORDS[filter].one, WORDS[filter].many];
  return count === 1 ? one : many;
};

/** How a period differs from the one before. `back` counts whole periods into the past. */
export function compareText(filter: Filter, now: Sum, then: Sum, period: Period, back: number): string {
  const before = back ? `the ${period} before` : `by this point last ${period}`;
  if (!then.count) return `Nothing ${before}`;
  const far = byDistance(filter) && now.metres + then.metres > 0;
  const gap = far ? now.metres - then.metres : now.seconds - then.seconds;
  const size = far ? kmText(Math.abs(gap)) : timeText(Math.abs(gap));
  if (size === (far ? '0 km' : '0 min')) return `The same as ${before}`;
  return `${size} ${gap > 0 ? 'more' : 'less'} than ${before}`;
}
