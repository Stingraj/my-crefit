import type { Day } from './dates';
import { addDays, fromDay, toDay, weekdayIndex, weekOf } from './dates';
import { mealsOn } from './food';
import { sleepMinutes } from './sleep';
import { sessionMinutes, type History } from './today';

export type Range = 'week' | 'month' | 'year';
export type Bucket = { key: string; /** Under the bar. */ label: string; /** Read out and shown when touched. */ name: string; from: Day; to: Day };

const MONTHS = 'JFMAMJJASOND';
const long = (day: Day, options: Intl.DateTimeFormatOptions) => fromDay(day).toLocaleDateString('en-IN', options);

/** Week: seven days from Monday. Month: the last thirty days. Year: the last twelve months. */
export function buckets(range: Range, today: Day): Bucket[] {
  if (range === 'week') return weekOf(today).map((day) => ({ key: day, label: 'MTWTFSS'[weekdayIndex(day)]!, name: long(day, { weekday: 'long' }), from: day, to: day }));
  if (range === 'month') return Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)).map((day, i) => ({ key: day, label: (29 - i) % 7 === 0 ? String(Number(day.slice(8))) : '', name: long(day, { day: 'numeric', month: 'long' }), from: day, to: day }));
  const [y, m] = today.split('-').map(Number) as [number, number];
  return Array.from({ length: 12 }, (_, i) => {
    const first = new Date(y, m - 12 + i, 1, 12), last = new Date(y, m - 11 + i, 0, 12);
    return { key: toDay(first).slice(0, 7), label: MONTHS[first.getMonth()]!, name: long(toDay(first), { month: 'long', year: 'numeric' }), from: toDay(first), to: toDay(last) };
  });
}

export type Metric = 'training' | 'sleep' | 'energy' | 'protein' | 'water' | 'weight';
/** null means nothing was saved, which is not the same as zero. */
export type Point = Bucket & { value: number | null };

const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

/** Training adds up. Everything else is the average of the days that were logged. Weight is the last one. */
export function series(metric: Metric, h: History, range: Range): Point[] {
  const inside = (b: Bucket) => (x: { day: Day }) => x.day >= b.from && x.day <= b.to;
  const daily = (days: Day[], value: (day: Day) => number) => mean([...new Set(days)].map(value));
  return buckets(range, h.today).map((b) => {
    const mine = inside(b);
    let value: number | null;
    if (metric === 'training') value = b.from > h.today ? null : h.sessions.filter(mine).reduce((n, s) => n + sessionMinutes(s, h.sets), 0);
    else if (metric === 'sleep') value = mean(h.nights.filter(mine).map((n) => sleepMinutes(n.bed_time, n.wake_time) / 60));
    else if (metric === 'water') value = mean(h.water.filter((w) => w.ml > 0 && mine(w)).map((w) => w.ml / 1000));
    else if (metric === 'weight') value = h.weights.filter(mine).at(-1)?.kg ?? null;
    else { const key = metric === 'energy' ? 'kcal' : 'protein'; value = daily(h.meals.filter(mine).map((m) => m.day), (day) => mealsOn(h.meals, day).reduce((n, m) => n + m[key], 0)); }
    return { ...b, value: value === null ? null : Math.round(value * 10) / 10 };
  });
}
