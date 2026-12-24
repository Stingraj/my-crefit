import type { Day } from './dates';
import { dayTarget } from './energy';
import { mealsOn } from './food';
import { sleepMinutes } from './sleep';
import { minutesPerBucket, rangeOf, type Bucket, type Period } from './stats';
import type { History } from './today';

export type Metric = 'training' | 'sleep' | 'energy' | 'protein' | 'water' | 'weight';
/** null means nothing was saved, which is not the same as zero. */
export type Point = Bucket & { value: number | null };

const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

/** Training adds up. Everything else is the average of the days that were logged. Weight is the last one. `back` goes to earlier periods. */
export function series(metric: Metric, h: History, period: Period, back = 0): Point[] {
  const range = rangeOf(period, h.today, back);
  const minutes = metric === 'training' ? minutesPerBucket(h, range) : [];
  const daily = (days: Day[], value: (day: Day) => number) => mean([...new Set(days)].map(value));
  return range.buckets.map((b, i) => {
    const mine = (x: { day: Day }) => x.day >= b.from && x.day <= b.to;
    let value: number | null;
    if (metric === 'training') value = b.from > h.today ? null : minutes[i]!;
    else if (metric === 'sleep') value = mean(h.nights.filter(mine).map((n) => sleepMinutes(n.bed_time, n.wake_time) / 60));
    else if (metric === 'water') value = mean(h.water.filter((w) => w.ml > 0 && mine(w)).map((w) => w.ml / 1000));
    else if (metric === 'weight') value = h.weights.filter(mine).at(-1)?.kg ?? null;
    else { const key = metric === 'energy' ? 'kcal' : 'protein'; value = daily(h.meals.filter(mine).map((m) => m.day), (day) => mealsOn(h.meals, day).reduce((n, m) => n + m[key], 0)); }
    return { ...b, value: value === null ? null : Math.round(value * 10) / 10 };
  });
}

/** The average target of the days with food in a period, because the target follows each day's training. Without any, today's. */
export function averageTarget(h: History, range: { from: Day; to: Day }): { kcal: number; protein: number } | null {
  const days = [...new Set(h.meals.filter((m) => m.day >= range.from && m.day <= range.to).map((m) => m.day))];
  const targets = (days.length ? days : [h.today]).flatMap((day) => dayTarget(h, day) ?? []);
  return targets.length ? { kcal: Math.round(mean(targets.map((t) => t.kcal))! / 10) * 10, protein: Math.round(mean(targets.map((t) => t.protein))!) } : null;
}
