import { kindOf, needsOf, type CategoryId, type Exercise, type Kind, type Library } from '@/content/library';
import type { WorkoutDef } from '@/content/workouts';
import type { PlanItem } from '@/db/repo';

import { bestOf } from './evidence';
import { readiness, type Intensity } from './sleep';
import { sorePlaces } from './sore';
import { allProgress, itemMinutes, lighten, nextRun, planItem, runItem, type History } from './today';

const HARD_KINDS: Kind[] = ['push', 'pull', 'legs', 'cardio'];
/** Upside down or on wheels is never light work, also not on the first step. */
const neverLight = (step: Exercise) => step.ladder === 'handstand' || step.ladder === 'skateboard' || step.category === 'skating';
const START = { new: 0.7, some: 1, regular: 1.2 } as const;

/** Round numbers are easier to follow: 8 reps, 25 seconds. */
const tidy = (step: Exercise, amount: number) => (step.measure === 'hold' ? Math.max(10, Math.round(amount / 5) * 5) : Math.max(3, Math.round(amount)));

/**
 * How much to do in one set.
 * Ladder steps, skills, distances, yoga poses and your own exercises keep the target you see on their page. Other exercises start from
 * your experience and grow with your records: about 80% of your best set, but never more than double the usual amount.
 * A run is never much longer than what you ran lately.
 */
export function targetFor(step: Exercise, h: Pick<History, 'profile' | 'sets' | 'library' | 'today'>): number {
  if (step.category === 'running' && step.measure === 'distance' && step.rule.sets === 1 && !step.own) { const { metres } = nextRun(h); return metres >= step.rule.amount ? step.rule.amount : metres; }
  if (step.ladder || step.skill || step.own || step.asana || step.measure === 'attempts' || step.measure === 'distance') return step.rule.amount;
  const usual = step.rule.amount * START[h.profile.experience];
  const best = bestOf(step, h.sets)?.amount ?? 0;
  return tidy(step, Math.min(step.rule.amount * 2, Math.max(usual, best * 0.8)));
}

/** More than light work, which is all a health condition allows. */
export const tooHard = (step: Exercise, profile: Pick<History['profile'], 'medical_flag'>) => profile.medical_flag && (HARD_KINDS.includes(kindOf(step)) || neverLight(step) || step.level > 1 || !!step.doctorFirst);

export type Built = { plan: PlanItem[]; minutes: number; intensity: Intensity; /** Exercises that were left out, and why. */ left: { title: string; why: string }[] };

/** Why an exercise is not for this person now, or null when nothing speaks against it. */
export function allowed(step: Exercise, h: Pick<History, 'profile' | 'checks'>): string | null {
  const missing = needsOf(step).find((n) => !h.profile.equipment.includes(n));
  if (missing) return missing === 'weights' ? 'needs dumbbells' : missing === 'bar' ? 'needs a bar' : 'needs equipment';
  return sorePlaces(h).why(step) ?? (!tooHard(step, h.profile) ? null : step.doctorFirst ? 'needs your doctor’s okay first' : 'is too hard with your health condition');
}

/** Turns a ready workout into a plan for you: your level, your equipment, nothing that hurts, and last night's sleep. */
export function buildWorkout(def: WorkoutDef, h: History): Built {
  const progress = allProgress(h);
  const left: Built['left'] = [];
  let plan: PlanItem[] = [];
  for (const slot of def.slots) {
    const at = 'ladder' in slot ? progress[slot.ladder] : null;
    const first = h.library.find(at ? at.ladder.steps[h.profile.medical_flag ? Math.min(1, at.current) : at.current]!.id : (slot as { exercise: string }).exercise)!;
    const options = [first, slot.or ? h.library.find(slot.or) : null].filter((s): s is Exercise => !!s);
    const pick = options.find((s) => !allowed(s, h));
    if (!pick) { left.push({ title: first.title, why: allowed(first, h)! }); continue; }
    if (plan.some((p) => p.step_id === pick.id) && !def.slots.every((s) => 'exercise' in s)) continue;
    if (pick.ladder === 'engine') { plan.push(runItem(h)); continue; }
    const base = planItem(pick);
    plan.push({ ...base, sets: def.sets && pick.measure !== 'distance' ? Math.min(def.sets, base.sets) : base.sets, amount: targetFor(pick, h), rest: Math.min(base.rest, def.rest ?? base.rest) });
  }
  const intensity = readiness(h.nights.find((n) => n.day === h.today));
  if (intensity === 'light' && def.effort !== 'Easy') plan = lighten(plan, h.library);
  return { plan, minutes: planMinutes(plan, h.library), intensity, left };
}

/** Rounded to five minutes, with a few minutes to warm up. */
export function planMinutes(plan: readonly PlanItem[], library: Library): number {
  if (!plan.length) return 0;
  return Math.max(5, Math.round((plan.reduce((n, p) => n + itemMinutes(p, library), 0) + 2) / 5) * 5);
}

/** How hard each kind of work is, compared with sitting still. From the Compendium of Physical Activities, rest between sets included. */
export const EFFORT: Record<Kind, number> = { push: 4.5, pull: 4.5, legs: 5, core: 3.8, cardio: 7.5, mobility: 2.5, skill: 4 };
export const OUTDOOR_EFFORT: Partial<Record<CategoryId, number>> = { walking: 3.5, cycling: 5.8 };

/** Energy used, as an estimate. Needs your weight. */
export function planKcal(plan: readonly PlanItem[], kg: number | null, library: Library): number | null {
  if (!kg || !plan.length) return null;
  const kcal = plan.reduce((n, p) => { const step = library.find(p.step_id); return step ? n + (OUTDOOR_EFFORT[step.category] ?? EFFORT[kindOf(step)]) * kg * (itemMinutes(p, library) / 60) : n; }, 0);
  return Math.round(kcal / 5) * 5;
}

/** Weeks usually go hard, easy, hard. Three to five sets per part and week is a good start. */
export function weekPlan(daysPerWeek: number): string[] {
  const plans: Record<number, string[]> = {
    1: ['full-body'], 2: ['full-body', 'full-body'], 3: ['full-body', 'core-burner', 'full-body'], 4: ['push-day', 'leg-day', 'pull-day', 'hiit-15'],
    5: ['push-day', 'leg-day', 'pull-day', 'core-burner', 'hiit-15'], 6: ['push-day', 'leg-day', 'pull-day', 'desk', 'core-burner', 'hiit-15'],
  };
  return plans[Math.min(6, Math.max(1, daysPerWeek))]!;
}
