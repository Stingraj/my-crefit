import { findExercise, kindOf, type Kind } from '@/content/exercises';
import type { Step } from '@/content/path';
import type { WorkoutDef } from '@/content/workouts';
import type { PlanItem, TrainingSet } from '@/db/repo';

import type { Area } from './bodyCheck';
import { bestOf } from './evidence';
import { readiness, type Intensity } from './sleep';
import { allProgress, itemMinutes, planItem, sorePlaces, type History } from './today';

const HARD_KINDS: Kind[] = ['push', 'pull', 'legs', 'cardio'];
const START = { new: 0.7, some: 1, regular: 1.2 } as const;

/** Round numbers are easier to follow: 8 reps, 25 seconds. */
const tidy = (step: Step, amount: number) => (step.measure === 'hold' ? Math.max(10, Math.round(amount / 5) * 5) : Math.max(3, Math.round(amount)));

/**
 * How much to do in one set.
 * A ladder step keeps the amount it needs for moving up. Other exercises start from your experience
 * and grow with your records: about 80% of your best set, but never more than double the usual amount.
 */
export function targetFor(step: Step, h: Pick<History, 'profile' | 'sets'>): number {
  if (!findExercise(step.id)?.extra) return step.rule.amount;
  const usual = step.rule.amount * START[h.profile.experience];
  const best = bestOf(step, h.sets)?.amount ?? 0;
  return tidy(step, Math.min(step.rule.amount * 2, Math.max(usual, best * 0.8)));
}

/** One set less for each exercise. */
export const lighten = (plan: readonly PlanItem[]): PlanItem[] => plan.map((p) => ({ ...p, sets: Math.max(1, p.sets - 1) }));

export type Built = { plan: PlanItem[]; minutes: number; intensity: Intensity; /** Exercises that were left out, and why. */ left: { title: string; why: string }[] };

function allowed(step: Step, h: History): string | null {
  if (step.needs && !h.profile.equipment.includes(step.needs)) return step.needs === 'weights' ? 'needs dumbbells' : step.needs === 'bar' ? 'needs a bar' : 'needs equipment';
  const sore = sorePlaces(h);
  const part = step.loads.find((l) => sore.parts.has(l));
  if (part) return `loads your ${part}`;
  if (sore.areas.has(kindOf(step.id) as Area)) return 'hurt in your Body Check';
  if (h.profile.medical_flag && HARD_KINDS.includes(kindOf(step.id))) return 'is too hard with your health condition';
  return null;
}

/** Turns a ready workout into a plan for you: your level, your equipment, nothing that hurts, and last night's sleep. */
export function buildWorkout(def: WorkoutDef, h: History): Built {
  const progress = allProgress(h);
  const left: Built['left'] = [];
  let plan: PlanItem[] = [];
  for (const slot of def.slots) {
    const first = 'ladder' in slot ? progress[slot.ladder].ladder.steps[progress[slot.ladder].current] : findExercise(slot.exercise)!.step;
    const options = [first, slot.or ? findExercise(slot.or)!.step : null].filter((s): s is Step => !!s);
    const pick = options.find((s) => !allowed(s, h));
    if (!pick) { left.push({ title: first.title, why: allowed(first, h)! }); continue; }
    if (plan.some((p) => p.step_id === pick.id) && !def.slots.every((s) => 'exercise' in s)) continue;
    const base = planItem(pick);
    plan.push({ ...base, sets: def.sets && pick.measure !== 'distance' ? Math.min(def.sets, base.sets) : base.sets, amount: targetFor(pick, h) });
  }
  const intensity = readiness(h.nights.find((n) => n.day === h.today));
  if (intensity === 'light' && def.effort !== 'Easy') plan = lighten(plan);
  return { plan, minutes: planMinutes(plan), intensity, left };
}

/** Rounded to five minutes, with a few minutes to warm up. */
export function planMinutes(plan: readonly PlanItem[]): number {
  if (!plan.length) return 0;
  return Math.max(5, Math.round((plan.reduce((n, p) => n + itemMinutes(p), 0) + 2) / 5) * 5);
}

/** How hard each kind of work is, compared with sitting still. From the Compendium of Physical Activities, rest between sets included. */
const EFFORT: Record<Kind, number> = { push: 4.5, pull: 4.5, legs: 5, core: 3.8, cardio: 7.5, mobility: 2.5, skill: 4 };

/** Energy used, as an estimate. Needs your weight. */
export function planKcal(plan: readonly PlanItem[], kg: number | null): number | null {
  if (!kg || !plan.length) return null;
  const kcal = plan.reduce((n, p) => n + EFFORT[kindOf(p.step_id)] * kg * (itemMinutes(p) / 60), 0);
  return Math.round(kcal / 5) * 5;
}

export { recordOf, type BestSet } from './evidence';

/** Weeks usually go hard, easy, hard. Three to five sets per part and week is a good start. */
export function weekPlan(daysPerWeek: number): string[] {
  const plans: Record<number, string[]> = {
    1: ['full-body'], 2: ['full-body', 'full-body'], 3: ['full-body', 'core-burner', 'full-body'], 4: ['push-day', 'leg-day', 'pull-day', 'hiit-15'],
    5: ['push-day', 'leg-day', 'pull-day', 'core-burner', 'hiit-15'], 6: ['push-day', 'leg-day', 'pull-day', 'desk', 'core-burner', 'hiit-15'],
  };
  return plans[Math.min(6, Math.max(1, daysPerWeek))]!;
}
