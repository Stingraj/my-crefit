import { RACES, type PlanWeek, type RaceId, type Workout } from '@/content/runPlans';

import { placements } from './bodyCheck';
import { addDays, weekOf, type Day } from './dates';
import { runsOf, type Run } from './running';
import type { History } from './today';

/** Running weekdays (0 is Monday) from one day on. Kept as a list, so earlier weeks keep the days they had. */
export type RunDays = { from: Day; days: number[]; long: number };
export type RunPlan = { id: string; race: RaceId; started_on: Day; schedule: RunDays[]; ended_on: Day | null };

export type PlannedRun = { day: Day; workout: Workout; doneOn: Day | null };
export type PlanState = {
  /** `waiting` until the first week begins. */
  status: 'waiting' | 'active' | 'finished';
  week: number;
  weeks: number;
  runs: PlannedRun[];
  /** Why the week is not simply the next one: it repeats, it went back one, or the race is still open. */
  changed: 'repeat' | 'back' | 'race' | null;
  finish: Day;
  finishedOn: Day | null;
};

/** Part of a planned run that has to be saved for it to count. */
const ENOUGH = 0.8;
/** The race itself needs the whole distance. The rest allows for a watch that measures a little short. */
const WHOLE = 0.98;

const monday = (day: Day) => weekOf(day)[0]!;

/** Puts one week on the chosen weekdays. The hard run goes as far from the long run as they allow. */
export function placeWeek(week: PlanWeek, days: readonly number[], long: number): { weekday: number; workout: Workout }[] {
  const others = days.filter((d) => d !== long).sort((a, b) => a - b);
  const workouts = week.others.slice(0, others.length);
  const gap = (d: number) => Math.min((d - long + 7) % 7, (long - d + 7) % 7);
  const hard = workouts.find((w) => w.kind === 'hard');
  const hardDay = hard ? others.reduce((best, d) => (gap(d) > gap(best) ? d : best)) : null;
  const rest = workouts.filter((w) => w !== hard);
  return [
    { weekday: long, workout: week.long },
    ...others.map((weekday) => ({ weekday, workout: weekday === hardDay ? hard! : rest.shift()! })),
  ].sort((a, b) => a.weekday - b.weekday);
}

/** Running days to start from: three at most, so some training days stay free for strength. Sunday is the long run. */
export const usualDays = (race: RaceId, daysPerWeek: number): Pick<RunDays, 'days' | 'long'> =>
  ({ days: Math.max(RACES[race].minDays, Math.min(3, daysPerWeek)) >= 3 ? [1, 3, 6] : [2, 6], long: 6 });

/** The schedule with new running days from this week on. */
export const withDays = (schedule: readonly RunDays[], today: Day, days: number[], long: number): RunDays[] =>
  [...schedule.filter((s) => monday(s.from) < monday(today)), { from: today, days: [...days].sort((a, b) => a - b), long }];

type RanDay = { day: Day; longest: number; like: Run['like'] };

/** All running of one day together. */
function byDay(runs: readonly Run[]): RanDay[] {
  const days = new Map<Day, RanDay>();
  for (const run of runs) {
    const day = days.get(run.day) ?? { day: run.day, longest: 0, like: { metres: 0, seconds: 0 } };
    day.longest = Math.max(day.longest, run.longest);
    day.like.metres += run.like.metres;
    day.like.seconds += run.like.seconds;
    days.set(run.day, day);
  }
  return [...days.values()];
}

const counts = (workout: Workout, ran: RanDay) => (workout.kind === 'race' ? ran.longest >= workout.amount * WHOLE : ran.like[workout.unit] >= workout.amount * ENOUGH);

/** Which day's running did which planned run. A day does one run at most, and as many runs as possible are ticked. */
function tick(planned: readonly { day: Day; workout: Workout }[], ran: readonly RanDay[]): PlannedRun[] {
  const doneBy = new Map<number, RanDay>();
  const free = new Set(ran);
  const take = (i: number, day: RanDay) => { doneBy.set(i, day); free.delete(day); };
  // First, what was run on its own day.
  planned.forEach((run, i) => { const same = ran.find((r) => r.day === run.day); if (same && counts(run.workout, same)) take(i, same); });
  // Then each other day goes to the open run it comes closest to.
  for (const day of [...free]) {
    const open = planned.map((run, i) => ({ i, off: Math.abs(day.like[run.workout.unit] / run.workout.amount - 1) })).filter(({ i }) => !doneBy.has(i) && counts(planned[i]!.workout, day));
    if (open.length) take(open.reduce((a, b) => (b.off < a.off ? b : a)).i, day);
  }
  // Last, swap days around where that ticks one more run.
  const place = (i: number, tried: Set<RanDay>): boolean => {
    for (const day of [...free, ...ran]) {
      if (tried.has(day) || !counts(planned[i]!.workout, day)) continue;
      tried.add(day);
      const holder = [...doneBy].find(([, d]) => d === day)?.[0];
      if (holder === undefined || place(holder, tried)) { take(i, day); return true; }
    }
    return false;
  };
  planned.forEach((_, i) => { if (!doneBy.has(i)) place(i, new Set()); });
  return planned.map((run, i) => ({ ...run, doneOn: doneBy.get(i)?.day ?? null }));
}

/**
 * Where a plan stands, worked out from its start, its running days and the saved runs.
 * Nothing about progress is stored, so correcting an old run corrects the plan.
 */
export function planState(plan: RunPlan, runs: readonly Run[], today: Day): PlanState {
  const { weeks } = RACES[plan.race];
  const until = plan.ended_on && plan.ended_on < today ? plan.ended_on : today;
  const mine = byDay(runs.filter((r) => r.day >= plan.started_on && (!plan.ended_on || r.day <= plan.ended_on)));
  const daysIn = (start: Day) => plan.schedule.filter((s) => monday(s.from) <= start).at(-1) ?? plan.schedule[0]!;
  const planned = (start: Day, index: number) => {
    const { days, long } = daysIn(start);
    return placeWeek(weeks[index]!, days, long).map(({ weekday, workout }) => ({ day: addDays(start, weekday), workout })).filter((r) => r.day >= plan.started_on);
  };

  let start = monday(plan.started_on);
  if (!planned(start, 0).length) start = addDays(start, 7);
  const first = start;
  let index = 0;
  let empty = 0;
  let changed: PlanState['changed'] = null;

  for (;;) {
    const end = addDays(start, 6);
    const last = index === weeks.length - 1;
    const ran = mine.filter((r) => r.day >= start && r.day <= end);
    const week = tick(planned(start, index), ran);
    const base = { week: index + 1, weeks: weeks.length, runs: week, changed };
    const race = last ? ran.filter((r) => counts(weeks[index]!.long, r)).map((r) => r.day).sort()[0] : undefined;
    if (race) return { ...base, status: 'finished', finish: race, finishedOn: race };
    if (end >= until) {
      const day = addDays(start, (weeks.length - 1 - index) * 7 + daysIn(start).long);
      return { ...base, status: until < first ? 'waiting' : 'active', finish: day < until ? until : day, finishedOn: null };
    }
    const done = week.filter((r) => r.doneOn).length;
    empty = ran.length ? 0 : empty + 1;
    if (done * 2 >= week.length && !last) { index++; changed = null; }
    else if (empty === 2 && index > 0) { index--; changed = 'back'; }
    else if (!(empty > 2 && changed === 'back')) changed = last ? 'race' : 'repeat';
    start = addDays(start, 7);
  }
}

/** The plan in use: the newest one that was not ended. Expects the newest first, as the database returns them. */
export const currentPlan = (plans: readonly RunPlan[]): RunPlan | null => plans.find((p) => !p.ended_on) ?? null;

export type Pause = { text: string; fix: 'profile' | 'check' };

/** Running stops while something hurts that running loads. */
export function pausedBy({ profile, checks }: Pick<History, 'profile' | 'checks'>): Pause | null {
  const sore = profile.pain_areas.filter((part) => part === 'knee' || part === 'ankle' || part === 'hip');
  if (profile.medical_flag) return { text: 'You marked a health condition that limits your training.', fix: 'profile' };
  if (sore.length) return { text: `You marked your ${sore.join(' and ')} as painful.`, fix: 'profile' };
  if (placements(checks[0]?.results ?? []).some((p) => p.area === 'engine' && p.pain)) return { text: 'Running hurt in your last Body Check.', fix: 'check' };
  return null;
}

export type RunDay = {
  plan: RunPlan;
  state: PlanState;
  /** Planned for today and not done yet. */
  due: PlannedRun | null;
  /** Missed earlier this week. Offered only on a day without a run of its own. */
  catchUp: PlannedRun | null;
  next: PlannedRun | null;
  ranToday: { metres: number; seconds: number } | null;
  paused: Pause | null;
};

/** What the running plan says about today. Null without a plan. */
export function runToday(h: Pick<History, 'profile' | 'checks' | 'sets' | 'library' | 'today' | 'running'>): RunDay | null {
  const plan = currentPlan(h.running.plans);
  if (!plan) return null;
  const { today } = h;
  const runs = runsOf(h.sets, h.library);
  const state = planState(plan, runs, today);
  const mine = runs.filter((r) => r.day === today);
  const ranToday = mine.length ? { metres: mine.reduce((n, r) => n + r.metres, 0), seconds: mine.reduce((n, r) => n + r.seconds, 0) } : null;
  const paused = pausedBy(h);
  const open = state.status === 'finished' ? [] : state.runs.filter((r) => !r.doneOn);
  const todays = open.find((r) => r.day === today) ?? null;
  const missed = todays || ranToday ? null : open.find((r) => r.day < today) ?? null;
  const later = open.find((r) => r.day > today);
  // Nothing left this week: look at the next one, as it would be if nothing else is run.
  const next = later ?? (state.status === 'finished' ? null : planState(plan, runs, addDays(weekOf(today)[6]!, 1)).runs[0] ?? null);
  return { plan, state, due: paused ? null : todays, catchUp: paused ? null : missed, next, ranToday, paused };
}
