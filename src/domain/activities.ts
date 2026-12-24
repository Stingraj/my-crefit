import type { Library } from '@/content/library';
import type { Session, TrainingSet } from '@/db/repo';

import { clock, dayLabel, type Day } from './dates';
import { formatPace } from './evidence';
import { formatKm } from './runs';
import type { Period } from './stats';
import { sessionMinutes } from './today';

/** What a set belongs to. Everything that isn't running or skating is a workout. */
export type Part = 'run' | 'skate' | 'workout';
export type Filter = 'all' | Part;

/** One session in the history, or the part of it that fits the filter. */
export type Activity = {
  session: Session; kind: Part | 'mixed'; sets: number; metres: number; seconds: number;
  /** The recorded time to the second, when every set has one. `seconds` is what counts in the totals. */
  timed: number | null;
};

const partOf = (set: TrainingSet, library: Library): Part => {
  const category = library.find(set.step_id)?.category;
  return category === 'running' ? 'run' : category === 'skating' ? 'skate' : 'workout';
};
const add = (sets: readonly TrainingSet[], key: 'metres' | 'seconds') => sets.reduce((n, s) => n + (s[key] ?? 0), 0);

/** The sessions of a period, newest first. A session with a run and strength work appears under both filters, each with its own part. */
export function activities(h: { sessions: readonly Session[]; sets: readonly TrainingSet[]; library: Library }, filter: Filter, from: Day, to: Day): Activity[] {
  return h.sessions.filter((s) => s.day >= from && s.day <= to).sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).flatMap((session): Activity[] => {
    const all = h.sets.filter((s) => s.session_id === session.id);
    const mine = filter === 'all' ? all : all.filter((s) => partOf(s, h.library) === filter);
    if (!mine.length) return [];
    const parts = new Set(all.map((s) => partOf(s, h.library)));
    const whole = sessionMinutes(session, h.sets) * 60;
    const timed = add(mine, 'seconds');
    const seconds = filter === 'all' ? whole
      // Running has its own clock. A run without one took as long as its session.
      : filter === 'run' ? (parts.size > 1 || mine.every((s) => s.seconds) ? timed : whole)
        : parts.size === 1 ? whole
          : filter === 'skate' ? timed : Math.max(0, whole - add(all.filter((s) => partOf(s, h.library) !== 'workout'), 'seconds'));
    return [{ session, kind: filter !== 'all' ? filter : parts.size > 1 ? 'mixed' : [...parts][0]!, sets: mine.length, metres: add(mine.filter((s) => partOf(s, h.library) !== 'workout'), 'metres'), seconds, timed: mine.every((s) => s.seconds) ? timed : null }];
  });
}

/** One line of the list: when it was, the numbers behind it, and the one that matters most. */
export function describeActivity({ session, kind, sets, metres, seconds, timed }: Activity, today: Day): { detail: string; value: string } {
  const line = (...parts: string[]) => [dayLabel(session.day, today), ...parts].filter(Boolean).join(', ');
  const time = seconds ? timeText(seconds) : '';
  const count = `${sets} ${sets === 1 ? 'set' : 'sets'}`;
  const way = metres ? formatKm(metres) : '';
  if (kind === 'run' && way) return { detail: line(timed ? clock(timed) : time, timed && metres >= 1000 ? formatPace(timed / (metres / 1000)) : ''), value: way };
  if (kind === 'skate' && way) return { detail: line(time), value: way };
  return { detail: line(count, way), value: time };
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

/** How a period differs from the one before: runs by distance, everything else by time. `back` counts whole periods into the past. */
export function compareText(filter: Filter, now: Sum, then: Sum, period: Period, back: number): string {
  const before = back ? `the ${period} before` : `by this point last ${period}`;
  if (!then.count) return `Nothing ${before}`;
  const far = filter === 'run' && now.metres + then.metres > 0;
  const gap = far ? now.metres - then.metres : now.seconds - then.seconds;
  const size = far ? kmText(Math.abs(gap)) : timeText(Math.abs(gap));
  if (size === (far ? '0 km' : '0 min')) return `The same as ${before}`;
  return `${size} ${gap > 0 ? 'more' : 'less'} than ${before}`;
}
