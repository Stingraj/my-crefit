import { type Ladder, type LevelIndex, type Rule, type Step } from '@/content/path';

import type { Day } from './dates';

/** One recorded set. Exactly the columns of `training_sets` that matter here. */
export type SetEntry = {
  step_id: string; day: Day; reps: number | null; seconds: number | null; metres: number | null;
  attempts: number | null; successes: number | null;
};

export function amountOf(step: Pick<Step, 'measure'>, set: SetEntry): number {
  return (step.measure === 'reps' ? set.reps : step.measure === 'hold' ? set.seconds : step.measure === 'distance' ? set.metres : set.successes) ?? 0;
}

/** Days on which the recorded sets meet the rule of a step. */
export function qualifyingDays(step: Step, sets: readonly SetEntry[]): Day[] {
  const byDay = new Map<Day, SetEntry[]>();
  for (const set of sets) if (set.step_id === step.id) byDay.set(set.day, [...(byDay.get(set.day) ?? []), set]);
  const { rule } = step;
  return [...byDay].filter(([, list]) => {
    if (step.measure === 'attempts') {
      const tries = list.reduce((n, x) => n + (x.attempts ?? 0), 0);
      const clean = list.reduce((n, x) => n + (x.successes ?? 0), 0);
      return tries >= rule.tries! && clean / tries >= rule.amount / rule.tries!;
    }
    return list.filter((x) => amountOf(step, x) >= rule.amount).length >= rule.sets;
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

/** A skill's stage, from recorded sets only. The app shows this rule to the user. */
export function stageOf(step: Step, sets: readonly SetEntry[]): Stage {
  if (!sets.some((set) => set.step_id === step.id)) return 'Not started';
  const days = qualifyingDays(step, sets).length;
  if (days >= step.rule.days * 2) return 'Mastered';
  if (days >= step.rule.days) return 'Consistent';
  return days > 0 ? 'Practicing' : 'Learning';
}

export function formatAmount(step: Pick<Step, 'measure'>, amount: number): string {
  if (step.measure === 'reps') return `${amount} ${amount === 1 ? 'rep' : 'reps'}`;
  if (step.measure === 'attempts') return `${amount} clean`;
  if (step.measure === 'distance') return amount >= 1000 ? `${Number((amount / 1000).toFixed(2))} km` : `${amount} m`;
  if (amount >= 600) return `${Number((amount / 60).toFixed(1))} minutes`;
  return amount >= 120 && amount % 60 === 0 ? `${amount / 60} minutes` : `${amount} seconds`;
}

export function describeRule(step: Step, rule: Rule = step.rule): string {
  const days = rule.days === 1 ? 'on one day' : `on ${rule.days} different days`;
  if (step.measure === 'attempts') return `${rule.amount} clean out of ${rule.tries} tries, ${days}`;
  const sets = rule.sets === 1 ? '' : `${rule.sets} sets of `;
  return `${sets}${formatAmount(step, rule.amount)}${step.perSide ? ' on each side' : ''}, ${days}`;
}

/** Best single set of a step, with the day it happened. For attempts, the best day. */
export function bestOf(step: Step, sets: readonly SetEntry[]): { amount: number; day: Day; tries?: number } | null {
  const mine = sets.filter((set) => set.step_id === step.id);
  let best: { amount: number; day: Day; tries?: number } | null = null;
  for (const set of mine) {
    const amount = amountOf(step, set);
    if (amount > 0 && (!best || amount > best.amount)) best = { amount, day: set.day, ...(step.measure === 'attempts' && { tries: set.attempts ?? 0 }) };
  }
  return best;
}

export type BestSet = { amount: number; kg: number | null; day: Day };
/** Your record for one exercise: the heaviest weight first, then the most in one set. */
export function recordOf(step: Step, sets: readonly (SetEntry & { kg: number | null })[]): BestSet | null {
  const mine = sets.filter((s) => s.step_id === step.id);
  for (const kg of [...new Set(mine.map((s) => s.kg ?? 0))].sort((a, b) => b - a)) {
    const best = bestOf(step, mine.filter((s) => (s.kg ?? 0) === kg));
    if (best) return { amount: best.amount, day: best.day, kg: kg || null };
  }
  return null;
}

/** More weight always counts as better, then more reps, time or distance. */
export const beats = (now: BestSet, old: BestSet) => (now.kg ?? 0) > (old.kg ?? 0) || (now.kg === old.kg && now.amount > old.amount);
