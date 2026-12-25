import { MAX_RUN_DAYS, RACES, type RaceId, type Workout } from '@/content/runPlans';

import { daysBetween, describeDay, fromDay, type Day } from './dates';
import type { Challenge, ChallengeState } from './rewards';
import { attemptSoon } from './officialRecords';
import { runToday, type PlannedRun, type PlanState, type RunPlan } from './runPlan';
import { formatKm } from './running';
import type { History } from './today';

const date = (day: Day, options: Intl.DateTimeFormatOptions) => fromDay(day).toLocaleDateString('en-IN', options);
export const weekday = (day: Day) => date(day, { weekday: 'long' });
export const shortDate = (day: Day) => date(day, { day: 'numeric', month: 'long' });
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const amountText = ({ unit, amount }: Pick<Workout, 'unit' | 'amount'>) => (unit === 'metres' ? formatKm(amount) : `${Math.round(amount / 60)} minutes`);
/** "Easy run, 4 km". A race is called by its distance alone. */
export const workoutText = (w: Workout) => (w.kind === 'race' ? `Your ${small(w.title)}` : `${w.title}, ${amountText(w)}`);

/** A day from today on, for use inside a sentence. */
export function comingDay(day: Day, today: Day): string {
  const gap = daysBetween(today, day);
  return gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : gap < 7 ? `on ${weekday(day)}` : `on ${shortDate(day)}`;
}

/** Why the week is not simply the next one. */
export function planChange({ changed, week, finish }: Pick<PlanState, 'changed' | 'week' | 'finish'>): string | null {
  if (changed === 'build') return `This week builds up to week 1, so that no long run is a big jump.`;
  if (changed === 'long') return `Last week’s long run was missed or too short, so week ${week} repeats. The finish is now ${shortDate(finish)}.`;
  if (changed === 'reach') return `The next long run would be a big jump from your latest runs, so the plan goes back to week ${week}. The finish is now ${shortDate(finish)}.`;
  if (changed === 'repeat') return `Most of last week’s runs were missed, so week ${week} repeats. The finish is now ${shortDate(finish)}.`;
  if (changed === 'back') return `Welcome back. After the break the plan starts again at week ${week}.`;
  return changed === 'race' ? 'The race is still open, so the last week repeats.' : null;
}

/** "Week 3 of 9", or a week before the plan itself begins. */
export const weekName = ({ builds, week, weeks }: Pick<PlanState, 'builds' | 'week' | 'weeks'>) => (builds ? 'Build-up week' : `Week ${week} of ${weeks}`);

export type RunCardText = {
  label: string; week: string | null; title: string; text: string; note: string | null;
  /** `main` when it is the most important thing to do today. */
  action: { title: string; main: boolean; run?: Workout; to?: '/running' | '/body-check' | '/profile/safety' } | null;
};

/** The running plan in a few words for the Today screen. Null when there is nothing to say. */
export function todayCard(h: History): RunCardText | null {
  const day = runToday(h);
  if (!day) return null;
  const { today } = h;
  const { state, due, catchUp, next, ranToday, paused } = day;
  const base = { week: weekName(state), note: planChange(state), action: null };
  const upcoming = next && `${small(workoutText(next.workout))}`;
  const attempt = attemptSoon(h);

  if (state.status === 'finished') {
    if (daysBetween(state.finishedOn!, today) >= 7) return null;
    return { ...base, note: null, label: 'Plan finished', title: `You ran your ${small(RACES[day.plan.race].title)}`, text: 'Take a few easy days before the next one.', action: { title: 'Choose your next plan', main: false, to: '/running' } };
  }
  if (paused) {
    return { ...base, note: null, label: 'Today’s run', title: 'Your running plan is paused', text: paused.text, action: { title: paused.fix === 'check' ? 'Repeat the Body Check' : 'It’s better now', main: false, to: paused.fix === 'check' ? '/body-check' : '/profile/safety' } };
  }
  if (due && attempt) return { ...base, label: 'Today’s run', title: workoutText(due.workout), text: `Your record attempt is ${attempt.when}, so save your strength. This run can wait until after it.`, action: { title: 'Run it anyway', main: false, run: due.workout } };
  if (due) {
    const sofar = ranToday ? `${ranToday.metres ? formatKm(ranToday.metres) : `${Math.round(ranToday.seconds / 60)} minutes`} so far today. ` : '';
    return { ...base, label: 'Today’s run', title: workoutText(due.workout), text: sofar + due.workout.how, action: { title: 'Start run', main: true, run: due.workout } };
  }
  if (ranToday) return { ...base, label: 'Today’s run', title: `Done, ${ranToday.metres ? formatKm(ranToday.metres) : `${Math.round(ranToday.seconds / 60)} minutes`}`, text: next ? `Next: ${upcoming}, ${comingDay(next.day, today)}.` : '' };
  if (state.status === 'waiting') return { ...base, label: `Your plan starts ${comingDay(next!.day, today)}`, title: workoutText(next!.workout), text: next!.workout.how };
  if (catchUp && !attempt) {
    return { ...base, label: `Still open from ${weekday(catchUp.day)}`, title: workoutText(catchUp.workout), text: next ? `Or leave it. Next: ${upcoming}, ${comingDay(next.day, today)}.` : 'Or leave it.', action: { title: 'Run it today', main: false, run: catchUp.workout } };
  }
  return next ? { ...base, label: 'No run today', title: `Next: ${upcoming}`, text: `${capital(comingDay(next.day, today))}.` } : null;
}

/** "First 10 km, week 3 of 9". */
export const planLine = (plan: RunPlan, state: PlanState) => `${RACES[plan.race].title}, ${state.status === 'finished' ? 'finished' : small(weekName(state))}`;

/** Why these running days can't be saved, or null when they can. */
export function daysProblem(race: RaceId, days: readonly number[]): string | null {
  const { minDays } = RACES[race];
  if (days.length < minDays) return race === 'half' ? `The half marathon needs at least ${minDays} running days.` : `Choose at least ${minDays} running days.`;
  return days.length > MAX_RUN_DAYS ? `Choose ${MAX_RUN_DAYS} running days at most. Your legs need the others.` : null;
}

export function runStatus({ day, doneOn }: PlannedRun, today: Day): string {
  if (doneOn) return doneOn === day ? 'Done' : `Done on ${weekday(doneOn)}`;
  return day === today ? 'Today' : day < today ? 'Still open' : '';
}

export const challengeTitle = ({ kind, target }: Pick<Challenge, 'kind' | 'target'>) =>
  kind === 'distance' ? `Run ${formatKm(target)}` : kind === 'runs' ? `${target} ${target === 1 ? 'run' : 'runs'}` : `One run of ${formatKm(target)}`;

/** How far along a challenge is, and how long is left. */
export function challengeLine({ kind, target }: Pick<Challenge, 'kind' | 'target'>, { done, status, daysLeft, doneOn }: ChallengeState, today: Day): string {
  if (status === 'done') return `Done ${describeDay(doneOn!, today)}`;
  const progress = kind === 'distance' ? `${formatKm(done).replace(' km', '')} of ${formatKm(target)}` : kind === 'runs' ? `${done} of ${target} runs` : done ? `Longest so far ${formatKm(done)}` : 'No run yet';
  return status === 'missed' ? progress : `${progress}, ${daysLeft === 1 ? 'last day' : `${daysLeft} days left`}`;
}
