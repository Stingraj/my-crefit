import { kindOf, type Exercise } from '@/content/library';
import type { Weight } from '@/db/repo';

import type { Day } from './dates';
import { targetOf, type Target } from './food';
import { wayOf } from './outings';
import { sessionMinutes, type History } from './today';
import { EFFORT, OUTDOOR_EFFORT } from './workouts';

type Trained = Pick<History, 'sessions' | 'sets' | 'library' | 'weights'>;

/** The weight that counted on a day: the last one saved until then, or else the first one after it. */
export const weightOn = (weights: readonly Weight[], day: Day): number | null => (weights.filter((w) => w.day <= day).at(-1) ?? weights[0])?.kg ?? null;

/** A session that was left open is not hours of training. */
const LONGEST = 180;
/** Walking and running in turns. */
const WALK_RUN = 6;
const isRun = (step: Exercise | null | undefined) => !!step && wayOf(step) === 'run'; // Joggling too.
const effortOf = (step: Exercise | null | undefined) => (!step ? EFFORT.skill : isRun(step) ? WALK_RUN : (OUTDOOR_EFFORT[step.category] ?? EFFORT[kindOf(step)]));

/**
 * Energy for each kilo and kilometre, on top of what the body uses at rest.
 * Walking costs about half of running (ACSM equations). In between it changes step by step.
 */
function perKm(metres: number, seconds: number | null): number {
  if (!seconds) return 1;
  const speed = (metres / seconds) * 3.6;
  return Math.min(1, Math.max(0.5, 0.5 + (speed - 6) / 4));
}

/** Energy that training on one day used on top of rest, from what was really recorded. An estimate, and 0 without a weight. */
export function burnedOn(h: Trained, day: Day): number {
  const kg = weightOn(h.weights, day);
  if (!kg) return 0;
  let kcal = 0;
  for (const session of h.sessions.filter((s) => s.day === day)) {
    let onFoot = 0;
    const efforts: number[] = [];
    for (const set of h.sets.filter((s) => s.session_id === session.id)) {
      const step = h.library.find(set.step_id);
      if (isRun(step) && set.metres) { kcal += (perKm(set.metres, set.seconds) * kg * set.metres) / 1000; onFoot += set.seconds ?? set.metres * 0.42; }
      else efforts.push(effortOf(step));
    }
    if (!efforts.length) continue;
    const minutes = Math.min(LONGEST, Math.max(0, sessionMinutes(session, h.sets) - onFoot / 60));
    kcal += (efforts.reduce((a, b) => a + b, 0) / efforts.length - 1) * kg * (minutes / 60);
  }
  return Math.round(kcal / 5) * 5;
}

export type DayTarget = Target & { /** How much of it is there because of training on this day. */ trained: number };

/** What to eat on one day. It goes up with the training of that day, and back down when that training is deleted. */
export function dayTarget(h: Trained & Pick<History, 'profile'>, day: Day): DayTarget | null {
  const kg = weightOn(h.weights, day);
  const base = targetOf(h.profile, kg, day);
  const target = targetOf(h.profile, kg, day, burnedOn(h, day));
  return base && target ? { ...target, trained: target.kcal - base.kcal } : null;
}
