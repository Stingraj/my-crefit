import type { Exercise, Library } from '@/content/library';
import type { BodyCheck, Outing, TrainingSet } from '@/db/repo';

import { clock, daysBetween, describeDay, weekOf, type Day } from './dates';
import { formatAmount } from './evidence';

/** The distances with a best time, in metres. */
export const DISTANCES = ['1000', '5000', '10000'] as const;
export type Distance = (typeof DISTANCES)[number];
/** Best times inside one run, in seconds. */
export type Efforts = Partial<Record<Distance, number>>;

type Source = { sets: readonly TrainingSet[]; library: Library; checks?: readonly BodyCheck[]; outings?: readonly Outing[] };

/** A typed run may be this much longer than a distance and still count as a time for it. */
const CLOSE = 1.05;

export const isRun = (exercise: Pick<Exercise, 'category'> | null) => exercise?.category === 'running';

/** One steady run, not a set of sprints or intervals and not a walk with some running. */
export const isWholeRun = (e: Exercise | null) => !!e && isRun(e) && e.measure === 'distance' && e.rule.sets === 1;

/**
 * The sets that count for one exercise. Usually its own. A distance step of the running ladder
 * also takes every other whole run, because 6 km is 6 km whatever it was logged as.
 */
export function proof(step: Exercise, sets: readonly TrainingSet[], library: Library): TrainingSet[] {
  if (step.ladder !== 'engine' || !isWholeRun(step)) return sets.filter((s) => s.step_id === step.id);
  return sets.filter((s) => s.step_id === step.id || isWholeRun(library.find(s.step_id))).map((s) => ({ ...s, step_id: step.id }));
}

/** A record, the day it happened and the screen that shows where it came from. */
export type RunRecord = { value: number; day: Day; open: string };
export type RunRecords = { longest: RunRecord | null; best: Record<Distance, RunRecord | null> };

/** After a correction by hand, the splits and best times of the recording are no longer true. */
export const isCorrected = (outing: Outing, set: Pick<TrainingSet, 'metres' | 'seconds'>) =>
  Math.abs((set.metres ?? 0) - outing.metres) > 10 || Math.abs((set.seconds ?? 0) - outing.seconds) > 1; // Forms round a little.

/** GPS knows the fastest stretches inside a run. A typed run only has a time for the distance it matches. */
export function effortsOf(set: Pick<TrainingSet, 'metres' | 'seconds'>, outing?: Outing): Efforts {
  if (outing && !isCorrected(outing, set)) return outing.efforts;
  const { metres, seconds } = set;
  const distance = metres && seconds ? DISTANCES.find((d) => metres >= Number(d) && metres <= Number(d) * CLOSE) : undefined;
  return distance ? { [distance]: seconds! } : {};
}

/** All-time records of some runs. The first of two equal results keeps the record. */
export function recordsOf(runs: readonly { day: Day; open: string; metres: number; efforts: Efforts }[], checks: readonly BodyCheck[] = []): RunRecords {
  const first = (list: RunRecord[], better: (a: number, b: number) => boolean) =>
    [...list].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).reduce<RunRecord | null>((best, x) => (!best || better(x.value, best.value) ? x : best), null);

  const timed = (distance: Distance) => {
    const list = runs.flatMap(({ day, open, efforts }) => (efforts[distance] ? [{ value: efforts[distance], day, open }] : []));
    if (distance === '1000') for (const c of checks) for (const r of c.results) if (r.test === 'run_1km' && r.value && !r.pain) list.push({ value: r.value, day: c.day, open: `/body-check/${c.id}` });
    return first(list, (a, b) => a < b);
  };
  return { longest: first(runs.flatMap(({ day, open, metres }) => (metres ? [{ value: metres, day, open }] : [])), (a, b) => a > b), best: { '1000': timed('1000'), '5000': timed('5000'), '10000': timed('10000') } };
}

export function runRecords({ sets, library, checks, outings = [] }: Source): RunRecords {
  const runs = sets.filter((s) => isRun(library.find(s.step_id)) && s.metres);
  return recordsOf(runs.map((s) => ({ day: s.day, open: `/session/${s.session_id}`, metres: s.metres!, efforts: effortsOf(s, outings.find((o) => o.id === s.id)) })), checks);
}

/** The records in the order and the words that every screen uses. */
export const recordRows = ({ longest, best }: RunRecords): { title: string; record: RunRecord | null; text: (n: number) => string }[] => [
  { title: 'Longest run', record: longest, text: formatKm },
  ...DISTANCES.map((d) => ({ title: `Best ${Number(d) / 1000} km`, record: best[d], text: clock })),
];

export const formatKm = (metres: number) => formatAmount({ measure: 'distance' }, metres);

/** What the coach may say about running. Every number comes from saved runs. */
export function runFacts(h: Source & { today: Day }): { text: string; from: string }[] {
  const { longest } = runRecords(h);
  if (!longest) return [];
  const week = weekOf(h.today);
  const now = h.sets.filter((s) => week.includes(s.day) && s.metres && isRun(h.library.find(s.step_id)));
  const runs = new Set(now.map((s) => s.session_id)).size;
  return [
    { text: runs ? `${formatKm(now.reduce((n, s) => n + s.metres!, 0))} in ${runs} ${runs === 1 ? 'run' : 'runs'} this week` : 'No run this week yet', from: 'Your runs' },
    { text: `Longest run: ${formatKm(longest.value)}`, from: `Your runs, ${describeDay(longest.day, h.today)}` },
  ];
}

/** Whether running was part of the last four weeks, so the coach has something to say about it. */
export const runsLately = (h: Source & { today: Day }) => h.sets.some((s) => daysBetween(s.day, h.today) < 28 && s.metres && isRun(h.library.find(s.step_id)));
