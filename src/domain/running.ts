import type { Library } from '@/content/library';
import type { Workout } from '@/content/runPlans';
import type { Session, TrainingSet } from '@/db/repo';

import { addDays, weekOf, type Day } from './dates';
import { wayOf } from './outings';

/** Stands in for the missing half when a run was saved with only a distance or only a time. */
const SECONDS_PER_KM = 480;
/** Running and walking in turns is slower. Used wherever a guess must not be too far. */
export const WALK_RUN = 600;

/** One run: everything recorded as running in one session. */
export type Run = {
  session_id: string; day: Day; metres: number; seconds: number;
  /** The longest part done in one go, in metres. */
  longest: number;
  /** Distance and time with the missing one estimated. Only for comparing with a plan, never shown. */
  like: { metres: number; seconds: number };
};

export function runsOf(sets: readonly TrainingSet[], library: Library): Run[] {
  const runs = new Map<string, Run>();
  for (const set of sets) {
    const step = library.find(set.step_id);
    if (!step || wayOf(step) !== 'run') continue;
    const metres = set.metres ?? 0;
    const seconds = set.seconds ?? 0;
    if (metres <= 0 && seconds <= 0) continue;
    const run = runs.get(set.session_id) ?? { session_id: set.session_id, day: set.day, metres: 0, seconds: 0, longest: 0, like: { metres: 0, seconds: 0 } };
    run.metres += metres;
    run.seconds += seconds;
    run.longest = Math.max(run.longest, metres);
    run.like.metres += metres || (seconds / SECONDS_PER_KM) * 1000;
    run.like.seconds += seconds || (metres / 1000) * SECONDS_PER_KM;
    runs.set(set.session_id, run);
  }
  return [...runs.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** Rounded down, so a run never looks as if it reached a goal it missed. */
export const formatKm = (metres: number) => `${Math.floor(metres / 10) / 100} km`;

export const distanceIn = (runs: readonly Run[], from: Day, to: Day) => runs.reduce((n, r) => (r.day >= from && r.day <= to ? n + r.metres : n), 0);

/** A weekly goal counts from its Monday until a newer one replaces it. 0 metres means no goal. */
export type DistanceGoal = { id: string; from_day: Day; metres: number };

/** The goal of the week around `day`. Expects the goals oldest first, as the database returns them. */
export function goalOn(goals: readonly DistanceGoal[], day: Day): number | null {
  const monday = weekOf(day)[0]!;
  const latest = goals.reduce<DistanceGoal | null>((best, g) => (g.from_day <= monday && (!best || g.from_day >= best.from_day) ? g : best), null);
  return latest?.metres || null;
}

/** For every week that reached its goal, the day it was reached. */
export function goalWeeks(goals: readonly DistanceGoal[], runs: readonly Run[], today: Day): Day[] {
  const mondays = [...new Set(runs.map((r) => weekOf(r.day)[0]!))].filter((m) => m <= today);
  return mondays.flatMap((monday) => {
    const goal = goalOn(goals, monday);
    return goal ? reachedOn(runs, monday, addDays(monday, 6), goal, (r) => r.metres) ?? [] : [];
  });
}

/** The day on which the runs from one day to another first add up to `target`. */
export function reachedOn(runs: readonly Run[], from: Day, to: Day, target: number, value: (run: Run) => number): Day | null {
  let sum = 0;
  for (const run of runs) {
    if (run.day < from || run.day > to) continue;
    sum += value(run);
    if (sum >= target) return run.day;
  }
  return null;
}

/** A first weekly goal for someone without runs. */
const GENTLE_WEEK = 3000;

/** Whole kilometres: what the plan asks for this week, or the average of the last four weeks, from the first one with a run. */
export function suggestGoal(planned: readonly { workout: Workout }[] | null, runs: readonly Run[], today: Day): number {
  if (planned?.length) return Math.ceil(planned.reduce((n, { workout: w }) => n + (w.unit === 'metres' ? w.amount / 1000 : w.amount / WALK_RUN), 0)) * 1000;
  const all = [28, 21, 14, 7].map((back) => weekOf(addDays(today, -back))).map((w) => distanceIn(runs, w[0]!, w[6]!));
  // Weeks off count too. Otherwise one big week a month ago would be the goal for the first week back.
  const weeks = all.slice(all.findIndex((metres) => metres > 0));
  const sum = weeks.reduce((a, b) => a + b, 0);
  return sum ? Math.max(1, Math.round(sum / weeks.length / 1000)) * 1000 : GENTLE_WEEK;
}

export type Shoe = { id: string; name: string; start_metres: number; limit_metres: number; worn_at: string; retired_on: Day | null };

/** Many running shoes are worn out somewhere between 500 and 800 km. */
export const SHOE_LIMIT = 700_000;

/** The pair picked last that is still in use. New runs go to it. */
export const currentShoe = (shoes: readonly Shoe[]): Shoe | null =>
  shoes.filter((s) => !s.retired_on).reduce<Shoe | null>((best, s) => (!best || s.worn_at > best.worn_at ? s : best), null);

export function shoeMetres(shoe: Pick<Shoe, 'id' | 'start_metres'>, sessions: readonly Pick<Session, 'id' | 'shoe_id'>[], sets: readonly TrainingSet[], library: Library): number {
  const worn = new Set(sessions.filter((s) => s.shoe_id === shoe.id).map((s) => s.id));
  return shoe.start_metres + runsOf(sets, library).reduce((n, r) => (worn.has(r.session_id) ? n + r.metres : n), 0);
}
