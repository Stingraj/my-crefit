import type { Exercise, Library } from '@/content/library';
import type { Session, TrainingSet } from '@/db/repo';

import { addDays, daysBetween, fromDay, toDay, weekOf, type Day } from './dates';
import { amountOf, beats, bestOf, type Best } from './evidence';
import { wayOf } from './outings';
import { sessionMinutes, trainedDays } from './today';

export type Period = 'week' | 'month' | 'year';
/** One bar of a chart. */
export type Bucket = { from: Day; to: Day; label: string; name: string };
export type Range = { from: Day; to: Day; name: string; buckets: Bucket[] };

const monthStart = (day: Day, shift = 0) => { const d = fromDay(day); return toDay(new Date(d.getFullYear(), d.getMonth() + shift, 1, 12)); };
const monthEnd = (day: Day) => { const d = fromDay(day); return toDay(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); };
const text = (day: Day, options: Intl.DateTimeFormatOptions) => fromDay(day).toLocaleDateString('en-IN', options);

/** The week, month or year around today. `back` counts whole periods into the past. */
export function rangeOf(period: Period, today: Day, back = 0): Range {
  if (period === 'week') {
    const days = weekOf(addDays(today, -7 * back));
    return {
      from: days[0]!, to: days[6]!, name: back === 0 ? 'This week' : back === 1 ? 'Last week' : `Week of ${text(days[0]!, { day: 'numeric', month: 'long' })}`,
      buckets: days.map((d) => ({ from: d, to: d, label: text(d, { weekday: 'narrow' }), name: text(d, { weekday: 'long', day: 'numeric', month: 'long' }) })),
    };
  }
  if (period === 'month') {
    const from = monthStart(today, -back);
    const to = monthEnd(from);
    return {
      from, to, name: back === 0 ? 'This month' : back === 1 ? 'Last month' : text(from, { month: 'long', year: 'numeric' }),
      buckets: Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => { const d = addDays(from, i); return { from: d, to: d, label: i % 7 === 0 ? String(i + 1) : '', name: text(d, { day: 'numeric', month: 'long' }) }; }),
    };
  }
  const year = Number(today.slice(0, 4)) - back;
  return {
    from: `${year}-01-01`, to: `${year}-12-31`, name: back === 0 ? 'This year' : back === 1 ? 'Last year' : String(year),
    buckets: Array.from({ length: 12 }, (_, i) => { const from = toDay(new Date(year, i, 1, 12)); return { from, to: monthEnd(from), label: text(from, { month: 'narrow' }), name: text(from, { month: 'long' }) }; }),
  };
}

/** The dates of a period in words, such as "2 to 8 March" or "March 2026". */
export function datesOf(period: Period, { from, to }: Pick<Range, 'from' | 'to'>): string {
  if (period === 'year') return from.slice(0, 4);
  if (period === 'month') return text(from, { month: 'long', year: 'numeric' });
  const end = { day: 'numeric', month: 'long' } as const;
  return `${text(from, from.slice(0, 7) === to.slice(0, 7) ? { day: 'numeric' } : end)} to ${text(to, end)}`;
}

/** The same stretch of the period before, so an unfinished week is not compared with a full one. */
export function sameStretchBefore(period: Period, today: Day): { from: Day; to: Day } {
  const now = rangeOf(period, today);
  const before = rangeOf(period, today, 1);
  if (period !== 'year') return { from: before.from, to: [addDays(before.from, daysBetween(now.from, today)), before.to].sort()[0]! };
  const day = `${before.from.slice(0, 4)}${today.slice(4)}`;
  return { from: before.from, to: day.endsWith('02-29') ? `${day.slice(0, 4)}-02-28` : day };
}

/** What to compare a period with. Older periods are complete, so they are compared with a complete one. */
export function stretchBefore(period: Period, today: Day, back: number): { from: Day; to: Day } {
  return back ? rangeOf(period, today, back + 1) : sameStretchBefore(period, today);
}

export type Totals = { sessions: number; days: number; minutes: number; sets: number; runMetres: number; walkMetres: number; rideMetres: number; pace: number | null; skates: number; skateMetres: number; tries: number; clean: number };
type Records = { sessions: readonly Session[]; sets: readonly TrainingSet[]; library: Library };

export function totals({ sessions, sets, library }: Records, from: Day, to: Day): Totals {
  const inside = (x: { day: Day }) => x.day >= from && x.day <= to;
  const mine = sets.filter(inside);
  const done = sessions.filter(inside);
  const skates = new Set<string>();
  let skateMetres = 0, runMetres = 0, walkMetres = 0, rideMetres = 0, timedMetres = 0, timedSeconds = 0, tries = 0, clean = 0;
  for (const set of mine) {
    const e = library.find(set.step_id);
    const way = e && wayOf(e);
    if (way === 'run' && set.metres) {
      runMetres += set.metres;
      if (set.seconds) { timedMetres += set.metres; timedSeconds += set.seconds; }
    }
    if (way === 'walk') walkMetres += set.metres ?? 0;
    if (way === 'ride') rideMetres += set.metres ?? 0;
    if (way === 'skate') { skates.add(set.session_id); skateMetres += set.metres ?? 0; }
    tries += set.attempts ?? 0;
    clean += set.successes ?? 0;
  }
  return {
    sessions: done.length, days: trainedDays(mine, library).length, minutes: done.reduce((n, s) => n + sessionMinutes(s, mine), 0), sets: mine.length,
    runMetres, walkMetres, rideMetres, pace: timedMetres >= 100 ? timedSeconds / (timedMetres / 1000) : null, skates: skates.size, skateMetres, tries, clean,
  };
}

/** Minutes trained in every bucket of a range. */
export function minutesPerBucket({ sessions, sets }: Records, range: Range): number[] {
  return range.buckets.map((b) => sessions.filter((s) => s.day >= b.from && s.day <= b.to).reduce((n, s) => n + sessionMinutes(s, sets), 0));
}

export type Point = { day: Day; value: number; text: string };

/** One point per day of practice: the success rate for tricks, the heaviest set for lifts, otherwise the best set. */
export function dailyPoints(step: Exercise, sets: readonly TrainingSet[]): Point[] {
  const byDay = new Map<Day, TrainingSet[]>();
  for (const set of sets) if (set.step_id === step.id) byDay.set(set.day, [...(byDay.get(set.day) ?? []), set]);
  const lifted = step.weighted && sets.some((s) => s.step_id === step.id && s.weight_kg);
  return [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([day, list]): Point[] => {
    if (step.measure === 'attempts') {
      const tries = list.reduce((n, s) => n + (s.attempts ?? 0), 0);
      const clean = list.reduce((n, s) => n + (s.successes ?? 0), 0);
      return tries ? [{ day, value: Math.round((clean / tries) * 100), text: `${clean} of ${tries} clean` }] : [];
    }
    const value = Math.max(...list.map((s) => (lifted ? (s.weight_kg ?? 0) : amountOf(step, s))));
    return value > 0 ? [{ day, value, text: '' }] : [];
  });
}

/** Exercises whose best since `from` beats everything before it. The biggest change comes first. */
export function improvements({ sets, library }: Records, from: Day): { exercise: Exercise; now: Best; before: Best }[] {
  return [...new Set(sets.filter((s) => s.day >= from).map((s) => s.step_id))].flatMap((id) => {
    const exercise = library.find(id);
    if (!exercise) return [];
    const now = bestOf(exercise, sets.filter((s) => s.day >= from));
    const before = bestOf(exercise, sets.filter((s) => s.day < from));
    return now && before && beats(now, before) ? [{ exercise, now, before }] : [];
  }).sort((a, b) => growth(b) - growth(a));
}
const growth = ({ now, before }: { now: Best; before: Best }) => (now.weight && before.weight ? now.weight / before.weight : now.amount / before.amount);
