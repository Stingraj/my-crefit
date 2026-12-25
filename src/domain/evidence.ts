import type { Exercise } from '@/content/library';
import { type Ladder, type LevelIndex, type Rule, type Step } from '@/content/path';

import { clock, type Day } from './dates';

/** One recorded set. Exactly the columns of `training_sets` that matter here. */
export type SetEntry = {
  step_id: string; day: Day; reps: number | null; seconds: number | null; metres: number | null;
  attempts: number | null; successes: number | null; weight_kg: number | null;
  /** Rest taken before this set, when the rest timer ran. */
  rest_seconds: number | null;
  /** What the camera counted: reps, or seconds of a hold. Null without the camera. Stays as it was when the set is corrected, so its mistakes can be seen. */
  camera_count: number | null;
};

export const EMPTY_SET: Omit<SetEntry, 'step_id' | 'day'> = { reps: null, seconds: null, metres: null, attempts: null, successes: null, weight_kg: null, rest_seconds: null, camera_count: null };

/** The parts of an exercise that decide how its sets are counted. */
export type Measured = Pick<Exercise, 'id' | 'measure' | 'rule' | 'perSide' | 'weighted'>;

export function amountOf(step: Pick<Step, 'measure'>, set: SetEntry): number {
  return (step.measure === 'reps' ? set.reps : step.measure === 'hold' ? set.seconds : step.measure === 'distance' ? set.metres : set.successes) ?? 0;
}

/** Days on which the recorded sets meet the rule of a step. */
export function qualifyingDays(step: Measured, sets: readonly SetEntry[]): Day[] {
  const byDay = new Map<Day, SetEntry[]>();
  for (const set of sets) if (set.step_id === step.id) byDay.set(set.day, [...(byDay.get(set.day) ?? []), set]);
  const { rule } = step;
  return [...byDay].filter(([, list]) => {
    if (step.measure === 'attempts') {
      const tries = list.reduce((n, x) => n + (x.attempts ?? 0), 0);
      const clean = list.reduce((n, x) => n + (x.successes ?? 0), 0);
      return tries >= rule.tries! && clean / tries >= rule.amount / rule.tries!;
    }
    return list.filter((x) => amountOf(step, x) >= rule.amount).length >= rule.sets * (step.perSide ? 2 : 1);
  }).map(([day]) => day).sort();
}

export type StepState = 'done' | 'placed' | 'current' | 'ahead';
export type LadderProgress = {
  ladder: Ladder;
  /** The step to work on now. Stays on the last step once everything is done. */
  current: LevelIndex;
  complete: boolean;
  steps: { step: Step; state: StepState; days: Day[] }[];
};

/**
 * Where someone is on a ladder. A step is `done` only when recorded sets prove it.
 * Steps below a Body Check level are shown as `placed`, which is not the same claim.
 */
export function ladderProgress(ladder: Ladder, sets: readonly SetEntry[], start: LevelIndex = 0): LadderProgress {
  const days = ladder.steps.map((step) => qualifyingDays(step, sets));
  const done = ladder.steps.map((step, i) => days[i]!.length >= step.rule.days);
  const highest = done.lastIndexOf(true);
  const current = Math.min(4, Math.max(start, highest + 1)) as LevelIndex;
  return {
    ladder, current, complete: done[4]!,
    steps: ladder.steps.map((step, i) => ({ step, days: days[i]!, state: done[i] ? 'done' : i < current ? 'placed' : i === current ? 'current' : 'ahead' })),
  };
}

export type Stage = 'Not started' | 'Learning' | 'Practicing' | 'Consistent' | 'Mastered';

export const masteredAfter = (rule: Rule) => Math.max(rule.days, rule.mastered ?? rule.days * 2);

/** A skill's stage, from recorded sets only. The app shows this rule to the user, who can change it. */
export function stageOf(step: Measured, sets: readonly SetEntry[]): Stage {
  if (!sets.some((set) => set.step_id === step.id)) return 'Not started';
  const days = qualifyingDays(step, sets).length;
  if (days >= masteredAfter(step.rule)) return 'Mastered';
  if (days >= step.rule.days) return 'Consistent';
  return days > 0 ? 'Practicing' : 'Learning';
}

/** Kilometres with two decimals, never rounded up: 4,996 metres are not yet 5 km. */
export const km = (metres: number) => Math.floor(metres / 10) / 100;

export function formatAmount(step: Pick<Step, 'measure'>, amount: number): string {
  if (step.measure === 'reps') return `${amount} ${amount === 1 ? 'rep' : 'reps'}`;
  if (step.measure === 'attempts') return `${amount} clean`;
  if (step.measure === 'distance') return amount >= 1000 ? `${km(amount)} km` : `${Math.floor(amount)} m`;
  if (amount >= 600) return `${Number((amount / 60).toFixed(1))} minutes`;
  return amount >= 120 && amount % 60 === 0 ? `${amount / 60} minutes` : `${amount} ${amount === 1 ? 'second' : 'seconds'}`;
}

export function describeRule(step: Measured, rule: Rule = step.rule): string {
  const days = rule.days === 1 ? 'on one day' : `on ${rule.days} different days`;
  if (step.measure === 'attempts') return `${rule.amount} clean out of ${rule.tries} tries, ${days}`;
  const sets = rule.sets === 1 ? '' : `${rule.sets} sets of `;
  return `${sets}${formatAmount(step, rule.amount)}${step.perSide ? ' on each side' : ''}, ${days}`;
}

export type Best = { amount: number; day: Day; tries?: number; weight?: number };

/** Best single set of an exercise, with the day it happened. For lifts, the heaviest one. */
export function bestOf(step: Measured, sets: readonly SetEntry[]): Best | null {
  let best: Best | null = null;
  for (const set of sets) {
    if (set.step_id !== step.id) continue;
    const amount = amountOf(step, set);
    if (amount <= 0) continue;
    const weight = step.weighted ? (set.weight_kg ?? 0) : 0;
    if (!best || beats({ amount, weight }, best)) best = { amount, day: set.day, ...(step.measure === 'attempts' && { tries: set.attempts ?? 0 }), ...(weight > 0 && { weight }) };
  }
  return best;
}

/** Whether one best is better than another: more weight first, then more reps. */
export function beats(a: Pick<Best, 'amount' | 'weight'>, b: Pick<Best, 'amount' | 'weight'>): boolean {
  const weight = (a.weight ?? 0) - (b.weight ?? 0);
  return weight > 0 || (weight === 0 && a.amount > b.amount);
}

export function formatBest(step: Measured, best: Pick<Best, 'amount' | 'tries' | 'weight'>): string {
  if (step.measure === 'attempts' && best.tries) return `${best.amount} clean of ${best.tries}`;
  return best.weight ? `${formatKg(best.weight)} for ${formatAmount(step, best.amount)}` : formatAmount(step, best.amount);
}

/** One recorded set in words. */
export function setText(step: Measured & Pick<Exercise, 'category'>, set: SetEntry): string {
  if (step.measure === 'attempts') return `${set.successes ?? 0} clean of ${set.attempts ?? 0}`;
  const amount = formatAmount(step, amountOf(step, set));
  const time = step.measure === 'distance' && set.seconds ? ` in ${clock(set.seconds)}` : '';
  const pace = (step.category === 'running' || step.category === 'walking') && set.seconds && set.metres && set.metres >= 1000 ? `, ${formatPace(set.seconds / (set.metres / 1000))}` : '';
  const way = step.measure === 'hold' && set.metres ? `, ${km(set.metres)} km` : '';
  return (set.weight_kg ? `${formatKg(set.weight_kg)}, ${amount}` : amount) + time + way + pace;
}

/** Nobody has run a kilometre in fewer seconds than this. */
export const WORLD_RECORD = 130;
/** From here on, a run far beyond everything before it is more likely a slip than a surprise. */
const FAR = 10_000;

/** Asks back when a typed run is most likely a typing mistake, because it would change records, the level and the plan. `longest` is the longest run saved so far. */
export function oddRun(step: Pick<Exercise, 'category'>, set: Pick<SetEntry, 'metres' | 'seconds'>, longest?: number): string | null {
  if (step.category !== 'running' || !set.metres) return null;
  const distance = `${km(set.metres)} km`;
  if (set.metres >= 1000 && set.seconds && set.seconds / (set.metres / 1000) < WORLD_RECORD) return `${distance} in ${clock(set.seconds)} is faster than the world record.`;
  if (set.metres > 50_000) return `${distance} is further than a marathon.`;
  if (longest === undefined || set.metres < FAR || set.metres <= longest * 2) return null;
  return longest ? `${distance} is more than twice your longest run, ${km(longest)} km.` : `${distance} is far for the first run you save here.`;
}

/** Seconds for one kilometre, the way runners say it. */
export const formatPace = (secondsPerKm: number) => `${clock(secondsPerKm)} per km`;

export const formatKg = (kg: number) => `${Number(kg.toFixed(2))} kg`;
