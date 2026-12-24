import { STANDARD } from '@/content/library';
import { MAX_RUN_DAYS, RACES, type PlanWeek, type RaceId, type Workout } from '@/content/runPlans';

import { latestResults } from './bodyCheck';
import { addDays, weekdayIndex, weekOf, type Day } from './dates';
import { formatKm, runsOf, WALK_RUN, type Run } from './running';
import { partName, sorePlaces } from './sore';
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
  /** What this week asks for, before it is put on days. */
  asks: PlanWeek;
  /** Build-up weeks from now until week 1, this one included. 0 once the plan itself has begun. */
  builds: number;
  /**
   * Why the week is not simply the next one: most runs were missed (`repeat`), or only the long one (`long`);
   * it went back after a break (`back`) or because the next long run is too far from the last ones (`reach`);
   * it builds up to week 1 (`build`); or the race is still open (`race`).
   */
  changed: 'repeat' | 'long' | 'back' | 'reach' | 'build' | 'race' | null;
  finish: Day;
  finishedOn: Day | null;
};

/** Part of a planned run that has to be saved for it to count. */
const ENOUGH = 0.8;
/** The race itself needs the whole distance. The rest allows for a watch that measures a little short. */
const WHOLE = 0.98;

/**
 * How much longer a long run may be than the longest single run of the last six weeks. The plans themselves
 * never ask for more than a fifth on top, so this only speaks up when runs were missed.
 */
const STEP = 1.25;
const SIX_WEEKS = 6;
/** The long run of a build-up week when nothing is known, and the shortest of its other runs. */
const FIRST_LONG = 3000;
const FIRST_EASY = 1500;

const monday = (day: Day) => weekOf(day)[0]!;
const halfKm = (metres: number) => Math.floor(metres / 500) * 500;

/** What the legs are used to: the longest run of each of the last six weeks, and how many weeks in a row had none. */
type Legs = { recent: readonly number[]; empty: number };
/** One week off changes nothing. From the second week on, what was there fades. */
function afterWeek({ recent, empty }: Legs, longest: number): Legs {
  const off = longest > 0 ? 0 : empty + 1;
  const kept = off < 2 ? recent : recent.map((metres) => metres * (off === 2 ? 0.64 : 0.8));
  return { recent: [...kept, longest].slice(-SIX_WEEKS), empty: off };
}
const reach = ({ recent }: Legs) => Math.max(0, ...recent) * STEP;

/** A week that leads up to week 1, with a long run that is within reach. */
const buildWeek = (first: PlanWeek, metres: number): PlanWeek => {
  const shorter = (w: Workout): Workout => ({ ...w, amount: Math.min(w.amount, Math.max(FIRST_EASY, halfKm(metres * 0.6))) });
  return { long: { ...first.long, amount: metres }, others: [shorter(first.others[0]), shorter(first.others[1]), shorter(first.others[2])] };
};

/** Early plans count minutes, with walking in between. Distance is no question there yet. */
const inMinutes = (weeks: readonly PlanWeek[]) => weeks[0]!.long.unit === 'seconds';

/** The wanted week, or the furthest one before it whose long run is within reach. `build` is the long run of a week before week 1. */
function fitting(weeks: readonly PlanWeek[], wanted: number, legs: Legs): { index: number; build: number } {
  // The same small allowance as for the race, for a watch that measures a little short.
  const fits = (i: number) => inMinutes(weeks) || weeks[i]!.long.amount * WHOLE <= reach(legs);
  if (fits(wanted)) return { index: wanted, build: 0 };
  const open = weeks.map((_, i) => i).filter((i) => i < wanted && fits(i));
  if (!open.length) return { index: 0, build: Math.max(FIRST_LONG, halfKm(reach(legs))) };
  return { index: open.reduce((a, b) => (weeks[b]!.long.amount >= weeks[a]!.long.amount ? b : a)), build: 0 };
}

/** Weeks from this one to the race when every run is done, and how many of them build up to week 1. */
function untilRace(weeks: readonly PlanWeek[], index: number, build: number, legs: Legs, soFar: number): { left: number; builds: number } {
  let builds = 0;
  for (let left = 0; ; left++) {
    if (!build && index === weeks.length - 1) return { left, builds };
    if (build) builds++;
    legs = afterWeek(legs, Math.max(left ? 0 : soFar, build || weeks[index]!.long.amount));
    ({ index, build } = fitting(weeks, build ? 0 : index + 1, legs));
  }
}

/** Puts one week on the chosen weekdays. The hard run goes as far from the long run as they allow. Right beside it, it becomes an easy one. */
export function placeWeek(week: PlanWeek, days: readonly number[], long: number): { weekday: number; workout: Workout }[] {
  const others = days.filter((d) => d !== long).sort((a, b) => a - b);
  const workouts = week.others.slice(0, others.length);
  const gap = (d: number) => Math.min((d - long + 7) % 7, (long - d + 7) % 7);
  const hard = workouts.find((w) => w.kind === 'hard');
  const hardDay = hard ? others.reduce((best, d) => (gap(d) > gap(best) ? d : best)) : null;
  const rest = workouts.filter((w) => w !== hard);
  const beside = hard && hardDay !== null && gap(hardDay) < 2 ? { ...rest[0] ?? week.others[0], amount: hard.amount } : hard;
  return [
    // A first week that began after its long day has no long run.
    ...(days.includes(long) ? [{ weekday: long, workout: week.long }] : []),
    ...others.map((weekday) => ({ weekday, workout: weekday === hardDay ? beside! : rest.shift()! })),
  ].sort((a, b) => a.weekday - b.weekday);
}

/** Running days to start from: two or three, so that at least one training day stays free for strength where the race allows it. Sunday is the long run. */
export const usualDays = (race: RaceId, daysPerWeek: number): Pick<RunDays, 'days' | 'long'> =>
  ({ days: Math.max(RACES[race].minDays, Math.min(3, daysPerWeek - 1)) >= 3 ? [1, 3, 6] : [2, 6], long: 6 });

/** The first day of a new plan: tomorrow when today already has a run, because that one belongs to what came before. */
export const firstDay = (runs: readonly Run[], today: Day): Day => (runs.some((r) => r.day === today) ? addDays(today, 1) : today);

/** The running days of the week that starts on `start`. */
const daysIn = (schedule: readonly RunDays[], start: Day) => schedule.filter((s) => monday(s.from) <= start).at(-1) ?? schedule[0]!;
const weekdaysIn = ({ schedule, started_on }: Pick<RunPlan, 'schedule' | 'started_on'>, start: Day) => daysIn(schedule, start).days.filter((d) => addDays(start, d) >= started_on);

/** The Monday of week 1. With half of the runs or more already behind you, the plan waits for the next one. */
function firstMonday(plan: Pick<RunPlan, 'schedule' | 'started_on'>): Day {
  const start = monday(plan.started_on);
  return weekdaysIn(plan, start).length * 2 > daysIn(plan.schedule, start).days.length ? start : addDays(start, 7);
}

/**
 * The schedule with new running days from today on. What lies behind today this week stays as it was planned.
 * Each week keeps one long run: once its day has passed it stays there, and it never moves to a day that is over.
 * `ran` says that today's run is done, so today counts as passed.
 */
export function withDays(plan: Pick<RunPlan, 'schedule' | 'started_on'>, today: Day, days: readonly number[], long: number, ran = false): RunDays[] {
  const chosen = { days: [...days].sort((a, b) => a - b), long };
  const start = monday(today);
  if (start < firstMonday(plan)) return [{ from: plan.started_on, ...chosen }];
  const now = today < plan.started_on ? weekdayIndex(plan.started_on) : weekdayIndex(today) + Number(ran);
  const old = daysIn(plan.schedule, start).long;
  const passed = weekdaysIn(plan, start).filter((d) => d < now);
  const ahead = chosen.days.filter((d) => d >= now);
  const kept = old < now ? old : ahead.includes(long) ? long : ahead.at(-1) ?? old;
  const longAhead = kept >= now ? [kept] : [];
  const others = passed.filter((d) => d !== kept).length;
  const room = Math.max(0, Math.min(MAX_RUN_DAYS, days.length) - 1 - others);
  const rest = [...passed, ...longAhead, ...ahead.filter((d) => d !== kept).slice(0, room)].sort((a, b) => a - b);
  const earlier = plan.schedule.filter((s) => monday(s.from) < start);
  if (rest.join() === chosen.days.join() && kept === long) return [...earlier, { from: today, ...chosen }];
  return [...earlier, { from: today, days: rest, long: kept }, { from: addDays(start, 7), ...chosen }];
}

/** `once` is the longest run of the day by itself. A run saved with only its time counts as a slow one. */
type RanDay = { day: Day; longest: number; once: number; like: Run['like'] };

/** All running of one day together. */
function byDay(runs: readonly Run[]): RanDay[] {
  const days = new Map<Day, RanDay>();
  for (const run of runs) {
    const day = days.get(run.day) ?? { day: run.day, longest: 0, once: 0, like: { metres: 0, seconds: 0 } };
    day.longest = Math.max(day.longest, run.longest);
    day.once = Math.max(day.once, run.metres || (run.seconds / WALK_RUN) * 1000);
    day.like.metres += run.like.metres;
    day.like.seconds += run.like.seconds;
    days.set(run.day, day);
  }
  return [...days.values()];
}

/** The race and the long run have to be one run. Other days add up. */
function counts({ kind, unit, amount }: Workout, ran: RanDay): boolean {
  if (kind === 'race') return ran.longest >= amount * WHOLE;
  return (kind === 'long' && unit === 'metres' ? ran.once : ran.like[unit]) >= amount * ENOUGH;
}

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
  const all = byDay(runs.filter((r) => !plan.ended_on || r.day <= plan.ended_on));
  const mine = all.filter((r) => r.day >= plan.started_on);
  // The legs know every run, also those from before the plan.
  const longest = (start: Day, end = addDays(start, 6)) => all.reduce((most, r) => (r.day >= start && r.day <= end ? Math.max(most, r.once) : most), 0);
  const planned = (start: Day, week: PlanWeek) => {
    const { days, long } = daysIn(plan.schedule, start);
    return days.length ? placeWeek(week, days, long).map(({ weekday, workout }) => ({ day: addDays(start, weekday), workout })).filter((r) => r.day >= plan.started_on) : [];
  };

  const first = firstMonday(plan);
  let legs: Legs = { recent: [], empty: 0 };
  for (let back = SIX_WEEKS; back > 1; back--) legs = afterWeek(legs, longest(addDays(first, -7 * back)));
  // A plan can begin in the middle of a week. What was run before that day belongs to the time before.
  const eve = addDays(plan.started_on > first ? plan.started_on : first, -1);
  legs = afterWeek(legs, longest(addDays(first, -7), eve));

  let start = first;
  let { index, build } = fitting(weeks, 0, legs);
  let changed: PlanState['changed'] = build ? 'build' : null;

  for (;;) {
    const end = addDays(start, 6);
    const last = index === weeks.length - 1;
    const asks = build ? buildWeek(weeks[0]!, build) : weeks[index]!;
    const ran = mine.filter((r) => r.day >= start && r.day <= end);
    const week = tick(planned(start, asks), ran);
    const race = last ? ran.filter((r) => counts(asks.long, r)).map((r) => r.day).sort()[0] : undefined;
    const base = { week: index + 1, weeks: weeks.length, runs: week, asks, changed };
    if (race) return { ...base, builds: 0, status: 'finished', finish: race, finishedOn: race };
    if (end >= until) {
      const { left, builds } = untilRace(weeks, index, build, legs, longest(start));
      const lastWeek = addDays(start, left * 7);
      const day = addDays(lastWeek, daysIn(plan.schedule, lastWeek).long);
      return { ...base, builds, status: until < first ? 'waiting' : 'active', finish: day < until ? until : day, finishedOn: null };
    }

    legs = afterWeek(legs, longest(start));
    start = addDays(start, 7);
    // Changed running days can leave a week without any run. It is neither done nor missed.
    if (!week.length) { changed = build ? 'build' : null; continue; }
    const half = week.filter((r) => r.doneOn).length * 2 >= week.length;
    const longDone = !week.some((r) => r.workout === asks.long) || ran.some((r) => counts(asks.long, r));
    const onward = !build && !last && half && longDone;
    const rested = legs.empty > 1;
    const wanted = onward ? index + 1 : rested && inMinutes(weeks) ? (legs.empty < SIX_WEEKS ? Math.max(0, index - 1) : 0) : index;
    const next = fitting(weeks, wanted, legs);
    if (next.build) changed = 'build';
    else if (build) changed = null;
    else if (next.index > index) changed = null;
    else if (next.index < index) changed = rested ? 'back' : 'reach';
    else if (!(rested && changed === 'back')) changed = last ? 'race' : half ? 'long' : 'repeat';
    ({ index, build } = next);
  }
}

/** The plan in use: the newest one that was not ended. Expects the newest first, as the database returns them. */
export const currentPlan = (plans: readonly RunPlan[]): RunPlan | null => plans.find((p) => !p.ended_on) ?? null;

export type Pause = { text: string; fix: 'profile' | 'check' };

/** Running stops while something hurts that running loads. */
export function pausedBy(h: Pick<History, 'profile' | 'checks'>): Pause | null {
  if (h.profile.medical_flag) return { text: 'You marked a health condition that limits your training.', fix: 'profile' };
  const run = STANDARD.find('run-easy')!;
  const parts = run.loads.filter((part) => h.profile.pain_areas.includes(part)).map(partName);
  if (parts.length) return { text: `You marked your ${parts.join(' and ')} as painful.`, fix: 'profile' };
  if (!sorePlaces(h).why(run)) return null;
  const ran = latestResults(h.checks).some((r) => r.test === 'run_1km' && r.pain);
  return { text: ran ? 'Running hurt in your Body Check.' : 'Your Body Check hurt in a place that running loads.', fix: 'check' };
}

/** Whether somebody can begin a plan now. `problem` stops it, `note` is a word of caution. */
export function planReady(race: RaceId, h: Pick<History, 'profile' | 'sets' | 'library' | 'today'>): { problem: string | null; note: string | null } {
  const { ready, minAge } = RACES[race];
  const age = h.profile.birth_year ? Number(h.today.slice(0, 4)) - h.profile.birth_year : null;
  const note = age !== null && age >= 65 ? 'Talk to your doctor before you start a running plan. That is good advice for everyone from 65.' : null;
  if (age !== null && age < minAge) return { problem: `This plan is for runners from ${minAge}. Growing bodies do better with shorter distances.`, note };
  const longest = Math.max(0, ...byDay(runsOf(h.sets, h.library)).filter((r) => r.day > addDays(h.today, -7 * SIX_WEEKS)).map((r) => r.once));
  if (longest >= ready * WHOLE) return { problem: null, note };
  const easier = race === 'half' && longest >= RACES['10k'].ready * WHOLE ? RACES['10k'] : RACES['5k'];
  const known = longest ? `Your longest is ${formatKm(longest)}.` : 'There is none yet.';
  return { problem: `This plan needs one run of ${formatKm(ready)} or more from the last six weeks. ${known} Start with ${easier.title}, or add a run you already did.`, note };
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
  /** Why strength training leaves the legs alone today, or null. */
  spare: string | null;
};

const RUN_NAMES: Record<Workout['kind'], string> = { easy: 'easy run', long: 'long run', hard: 'fast run', race: 'race' };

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
  const next = later ?? (state.status === 'finished' ? null : planState(plan, runs, addDays(weekOf(today)[6]!, 1)).runs.find((r) => !r.doneOn) ?? null);
  const yesterday = addDays(today, -1);
  const hard = yesterday >= plan.started_on ? planState(plan, runs, yesterday).runs.find((r) => r.doneOn === yesterday && r.workout.kind !== 'easy') : null;
  const soon = next?.day === addDays(today, 1) && (next.workout.kind === 'long' || next.workout.kind === 'race');
  const spare = hard ? `You did your ${RUN_NAMES[hard.workout.kind]} yesterday, so your legs rest today.` : soon ? `Your ${RUN_NAMES[next.workout.kind]} is tomorrow, so your legs rest today.` : null;
  return { plan, state, due: paused ? null : todays, catchUp: paused ? null : missed, next, ranToday, paused, spare };
}

/** What “Log a run” opens: minutes until the plan counts in kilometres, or as before without a plan. */
export const logStep = (day: RunDay | null): 'engine-1' | 'run-easy' => (day && !day.state.runs.some((r) => r.workout.unit === 'seconds') ? 'run-easy' : 'engine-1');
