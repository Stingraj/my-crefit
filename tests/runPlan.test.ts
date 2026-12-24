/** @jest-environment ./tests/support/zones.js */
import { STANDARD } from '@/content/library';
import { RACES, type RaceId } from '@/content/runPlans';
import type { Profile, TrainingSet } from '@/db/repo';
import { TESTS } from '@/domain/bodyCheck';
import { addDays, toDay, weekdayIndex, type Day } from '@/domain/dates';
import { currentPlan, firstDay, logStep, placeWeek, planState, runToday, withDays, type RunPlan } from '@/domain/runPlan';
import { runsOf } from '@/domain/running';

import { EMPTY_SET, openTestDb, SAVED_PROFILE } from './support/db';

declare const travel: (zone: string) => void;
beforeEach(() => travel('Asia/Kolkata'));

const [MON, TUE, WED, THU, FRI, SAT, SUN] = [0, 1, 2, 3, 4, 5, 6];
const START = '2026-03-02'; // a Monday
let n = 0;
const set = (day: Day, values: Partial<TrainingSet>, step_id = 'run-easy'): TrainingSet => ({ ...EMPTY_SET, id: `x${++n}`, session_id: `s${n}`, position: 0, step_id, day, ...values });
const km = (day: Day, distance: number) => set(day, { metres: distance * 1000, seconds: distance * 400 });
const plan = (race: RaceId = '10k', change: Partial<RunPlan> = {}): RunPlan => ({ id: 'plan', race, started_on: START, schedule: [{ from: START, days: [TUE, THU, SUN], long: SUN }], ended_on: null, ...change });
/** The last runs before the plan: far enough to begin at week 1 of every plan. */
const BEFORE = set('2026-02-26', { metres: 10_000 }, 'run-long');
const runs = (...sets: TrainingSet[]) => runsOf([BEFORE, ...sets], STANDARD);
/** Runs everything a plan asks for, week after week. */
const follow = (p: RunPlan, weeks: number, from = 0): TrainingSet[] => {
  const { days, long } = p.schedule[0]!;
  return RACES[p.race].weeks.slice(from, from + weeks).flatMap((week, i) => placeWeek(week, days, long).map(({ weekday, workout }) =>
    set(addDays(START, i * 7 + weekday), workout.unit === 'metres' ? { metres: workout.amount } : { seconds: workout.amount }, workout.step_id)));
};
const today = (day: Day, sets: TrainingSet[] = [], p: RunPlan = plan(), change: Partial<Profile> = {}, checks: Parameters<typeof runToday>[0]['checks'] = []) =>
  runToday({ profile: { ...SAVED_PROFILE, ...change }, checks, sets: [BEFORE, ...sets], library: STANDARD, today: day, running: { plans: [p], goals: [], challenges: [], shoes: [] } })!;

describe('the three plans', () => {
  it('last 8, 9 and 12 weeks and end with the race', () => {
    expect((['5k', '10k', 'half'] as const).map((id) => RACES[id].weeks.length)).toEqual([8, 9, 12]);
    for (const race of Object.values(RACES)) {
      expect(race.weeks.at(-1)!.long).toMatchObject({ kind: 'race', amount: race.metres });
      expect(race.weeks.slice(0, -1).some((w) => w.long.kind === 'race')).toBe(false);
    }
  });

  it('only use exercises the app knows, in the way they are recorded', () => {
    for (const race of Object.values(RACES)) for (const week of race.weeks) for (const w of [week.long, ...week.others]) {
      const step = STANDARD.find(w.step_id)!;
      expect([w.step_id, step.category, step.measure]).toEqual([w.step_id, 'running', w.unit === 'metres' ? 'distance' : 'hold']);
    }
  });

  it('grow slowly: the long run gains at most 2 km or 25% a week, and an easier week comes at least every fourth', () => {
    for (const race of Object.values(RACES)) {
      const long = race.weeks.slice(0, -1).map((w) => w.long.amount);
      let sinceEasier = 0;
      long.forEach((amount, i) => {
        const before = Math.max(0, ...long.slice(0, i));
        if (i) expect(amount).toBeLessThanOrEqual(Math.max(before * 1.25, race.id === '5k' ? 0 : before + 2000));
        sinceEasier = i && amount < long[i - 1]! ? 0 : sinceEasier + 1;
        expect(sinceEasier).toBeLessThanOrEqual(4);
      });
    }
    expect(Math.max(...RACES.half.weeks.slice(0, -1).map((w) => w.long.amount))).toBeLessThanOrEqual(18_000);
  });
});

describe('placing a week on your days', () => {
  const hard = RACES.half.weeks.find((w) => w.others.some((x) => x.kind === 'hard'))!;

  it('puts the long run on the day you chose and one run on each other day', () => {
    for (const [days, long] of [[[WED, SAT], SAT], [[MON, WED, FRI], WED], [[TUE, THU, SAT, SUN], SUN]] as [number[], number][]) {
      const week = placeWeek(hard, days, long);
      expect(week.map((r) => r.weekday)).toEqual(days);
      expect(week.find((r) => r.weekday === long)!.workout).toBe(hard.long);
    }
  });

  it('keeps the fast run as far from the long run as your days allow', () => {
    const day = (days: number[], long: number) => placeWeek(hard, days, long).find((r) => r.workout.kind === 'hard')!.weekday;
    expect(day([MON, WED, SAT, SUN], SUN)).toBe(WED);
    expect(day([TUE, THU, SUN], SUN)).toBe(THU);
    expect(day([MON, TUE, FRI], MON)).toBe(FRI);
  });
});

describe('a week that goes well', () => {
  it('shows week 1 and the finish from the first day', () => {
    const state = planState(plan(), runs(), START);
    expect(state).toMatchObject({ status: 'active', week: 1, weeks: 9, changed: null, finish: '2026-05-03' });
    expect(state.runs.map((r) => [r.day, r.doneOn])).toEqual([['2026-03-03', null], ['2026-03-05', null], ['2026-03-08', null]]);
  });

  it('moves on every week and finishes with the race', () => {
    const p = plan();
    const all = follow(p, 9);
    expect(planState(p, runs(...all), '2026-03-09')).toMatchObject({ week: 2, changed: null, finish: '2026-05-03' });
    expect(planState(p, runs(...all.slice(0, -1)), '2026-05-02')).toMatchObject({ status: 'active', week: 9 });
    expect(planState(p, runs(...all), '2026-05-03')).toMatchObject({ status: 'finished', finishedOn: '2026-05-03' });
    expect(planState(p, runs(...all), '2027-01-01')).toMatchObject({ status: 'finished', finishedOn: '2026-05-03', week: 9 });
  });

  it('counts a run from 80% of the plan, whichever number was saved', () => {
    const p = plan('5k');
    const [first] = placeWeek(RACES['5k'].weeks[0]!, [TUE, THU, SUN], SUN);
    const planned = first!.workout.amount;
    const done = (values: Partial<TrainingSet>) => planState(p, runs(set('2026-03-03', values, 'engine-1')), '2026-03-03').runs[0]!.doneOn;
    expect(done({ seconds: planned * 0.8 })).toBe('2026-03-03');
    expect(done({ seconds: planned * 0.79 })).toBeNull();
    // Without a time, 8 minutes per kilometre stands in for it.
    expect(done({ metres: (planned / 480) * 1000 })).toBe('2026-03-03');
    const byDistance = planState(plan(), runs(set('2026-03-03', { seconds: 3 * 480 }, 'engine-1')), '2026-03-03').runs[0]!;
    expect([byDistance.workout.amount, byDistance.doneOn]).toEqual([3000, '2026-03-03']);
  });

  it('adds up two short runs on one day, but ticks only one planned run a day', () => {
    expect(planState(plan(), runs(km('2026-03-03', 1.5), km('2026-03-03', 1.5)), '2026-03-03').runs[0]!.doneOn).toBe('2026-03-03');
    expect(planState(plan(), runs(km('2026-03-03', 3), km('2026-03-03', 12)), '2026-03-03').runs.filter((r) => r.doneOn)).toHaveLength(1);
  });

  it('only accepts the whole race in one run', () => {
    const p = plan('5k');
    const before = follow(p, 7);
    const day = '2026-04-26';
    expect(planState(p, runs(...before, km(day, 2.5), km(day, 2.5)), day).status).toBe('active');
    expect(planState(p, runs(...before, km(day, 4.8)), day).status).toBe('active');
    expect(planState(p, runs(...before, km(day, 4.95)), day).status).toBe('finished');
  });

  it('follows a corrected or deleted run', () => {
    const wrong = [km('2026-03-08', 5), km('2026-03-05', 1)];
    expect(planState(plan(), runs(...wrong), '2026-03-09').changed).toBe('repeat');
    expect(planState(plan(), runs(wrong[0]!, { ...wrong[1]!, metres: 3000 }), '2026-03-09')).toMatchObject({ week: 2, changed: null });
  });
});

describe('missed days', () => {
  it('keeps going after one missed run and never doubles up', () => {
    const sets = [km('2026-03-05', 3), km('2026-03-08', 5)];
    expect(planState(plan(), runs(...sets), '2026-03-09')).toMatchObject({ week: 2, changed: null, finish: '2026-05-03' });
    // Tuesday was missed. Thursday still asks for one run only.
    const thursday = today('2026-03-05');
    expect(thursday.due!.day).toBe('2026-03-05');
    expect(thursday.catchUp).toBeNull();
  });

  it('lets you make up a run on another day of the same week', () => {
    const wednesday = today('2026-03-04');
    expect(wednesday).toMatchObject({ due: null, catchUp: { day: '2026-03-03' }, next: { day: '2026-03-05' } });
    const after = today('2026-03-04', [km('2026-03-04', 3)]);
    expect(after.catchUp).toBeNull();
    expect(after.state.runs[0]).toMatchObject({ day: '2026-03-03', doneOn: '2026-03-04' });
  });

  it('ticks the run that fits best when you run early', () => {
    const early = planState(plan(), runs(km('2026-03-04', 3.2)), '2026-03-04').runs;
    expect(early.map((r) => r.doneOn)).toEqual(['2026-03-04', null, null]);
    const long = planState(plan(), runs(km('2026-03-04', 6)), '2026-03-04').runs;
    expect(long.map((r) => r.doneOn)).toEqual([null, null, '2026-03-04']);
  });

  it('counts every run it can when the days were swapped', () => {
    const swapped = planState(plan(), runs(km('2026-03-03', 5), km('2026-03-05', 3), km('2026-03-08', 3)), '2026-03-08').runs;
    expect(swapped.map((r) => r.doneOn)).toEqual(['2026-03-08', '2026-03-05', '2026-03-03']);
  });

  it('repeats the week and moves the finish when most of it was missed', () => {
    const state = planState(plan(), runs(km('2026-03-03', 3)), '2026-03-09');
    expect(state).toMatchObject({ week: 1, changed: 'repeat', finish: '2026-05-10' });
    expect(state.runs.map((r) => r.doneOn)).toEqual([null, null, null]);
  });

  it('goes on when exactly half was done and the long run is part of it', () => {
    const four = plan('10k', { schedule: [{ from: START, days: [MON, WED, FRI, SUN], long: SUN }] });
    expect(planState(four, runs(km('2026-03-04', 3), km('2026-03-08', 5)), '2026-03-09')).toMatchObject({ week: 2, changed: null });
    expect(planState(four, runs(km('2026-03-02', 3), km('2026-03-04', 3)), '2026-03-09')).toMatchObject({ week: 1, changed: 'long' });
  });

  it('asks for less after a break, the longer it lasts', () => {
    const p = plan();
    const three = follow(p, 3);
    expect(planState(p, runs(...three), '2026-03-23')).toMatchObject({ week: 4, changed: null });
    expect(planState(p, runs(...three), '2026-03-30')).toMatchObject({ week: 4, changed: 'repeat' });
    // Week 4 is an easier one, still within reach after two weeks. After three it is not.
    expect(planState(p, runs(...three), '2026-04-06')).toMatchObject({ week: 4, changed: 'repeat' });
    expect(planState(p, runs(...three), '2026-04-13')).toMatchObject({ week: 1, changed: 'build', builds: 1 });
    // 8 km fades to a reach of 6.5 km, so from week 7 it goes back to the week with 6 km.
    const six = follow(p, 6);
    expect(planState(p, runs(...six), '2026-04-27')).toMatchObject({ week: 2, changed: 'back' });
  });

  it('never goes back past week 1', () => {
    expect(planState(plan(), runs(), '2026-05-04')).toMatchObject({ week: 1, changed: 'build' });
    expect(planState(plan('5k'), runs(), '2026-05-04')).toMatchObject({ week: 1, changed: 'repeat' });
  });

  it('repeats the last week until the race distance is run', () => {
    const p = plan();
    const all = follow(p, 9).slice(0, -1);
    expect(planState(p, runs(...all), '2026-05-04')).toMatchObject({ status: 'active', week: 9, changed: 'race', finish: '2026-05-10' });
    expect(planState(p, runs(...all, km('2026-05-06', 10)), '2026-05-06')).toMatchObject({ status: 'finished', finishedOn: '2026-05-06' });
  });

  it('gives no run while something hurts, and says why', () => {
    expect(today('2026-03-03').due).not.toBeNull();
    for (const part of ['knee', 'ankle', 'hip'] as const) {
      const hurt = today('2026-03-03', [], plan(), { pain_areas: [part] });
      expect(hurt).toMatchObject({ due: null, catchUp: null });
      expect(hurt.paused!.text).toContain(part);
    }
    expect(today('2026-03-03', [], plan(), { pain_areas: ['wrist'] }).paused).toBeNull();
    expect(today('2026-03-03', [], plan(), { medical_flag: true })).toMatchObject({ due: null, paused: { fix: 'profile' } });
    const check = { id: 'c', day: '2026-03-01', finished_at: '2026-03-01T09:00:00.000Z', results: TESTS.map((t) => ({ test: t.id, value: 1, pain: t.id === 'run_1km' })) };
    expect(today('2026-03-03', [], plan(), {}, [check])).toMatchObject({ due: null, paused: { fix: 'check' } });
    // Another test that uses the same joints counts too, until that test is done again without pain.
    const result = (id: string, day: Day, pain: boolean, value: number | null) => ({ id, day, finished_at: `${day}T09:00:00.000Z`, results: [{ test: 'balance_left' as const, value, pain }] });
    const sore = result('a', '2026-03-01', true, null);
    expect(today('2026-03-03', [], plan(), {}, [sore])).toMatchObject({ due: null, paused: { fix: 'check' } });
    expect(today('2026-03-03', [], plan(), {}, [result('b', '2026-03-02', false, null), sore]).paused).not.toBeNull();
    expect(today('2026-03-03', [], plan(), {}, [result('b', '2026-03-02', false, 30), sore]).paused).toBeNull();
  });
});

describe('starting and changing a plan', () => {
  it('skips the days that already passed in the first week', () => {
    const p = plan('10k', { started_on: '2026-03-04' });
    expect(planState(p, runs(), '2026-03-04').runs.map((r) => r.day)).toEqual(['2026-03-05', '2026-03-08']);
    // One of those two is half, and it was the long run, so the plan goes on.
    expect(planState(p, runs(km('2026-03-08', 5)), '2026-03-09')).toMatchObject({ week: 2 });
    // A run from before the start does not count.
    expect(planState(p, runs(km('2026-03-03', 3)), '2026-03-09')).toMatchObject({ week: 1, changed: 'repeat' });
  });

  it('waits for Monday when half of the first week or more is already gone', () => {
    // Chosen on a Sunday evening: one long run is not a first week.
    const sunday = plan('5k', { started_on: '2026-03-08', schedule: [{ from: '2026-03-08', days: [TUE, THU, SUN], long: SUN }] });
    expect(today('2026-03-08', [], sunday)).toMatchObject({ due: null, next: { day: '2026-03-10' }, state: { status: 'waiting', week: 1, finish: '2026-05-03' } });
    expect(today('2026-03-09', [], sunday)).toMatchObject({ state: { status: 'active', week: 1, changed: null, finish: '2026-05-03' } });
    const two = plan('5k', { started_on: '2026-03-05', schedule: [{ from: '2026-03-05', days: [WED, SUN], long: SUN }] });
    expect(planState(two, runs(), '2026-03-05').status).toBe('waiting');
  });

  it('leaves the race of one plan out of the next one', () => {
    const race = [km('2026-03-08', 5)];
    expect(firstDay(runs(...race), '2026-03-08')).toBe('2026-03-09');
    expect(firstDay(runs(...race), '2026-03-09')).toBe('2026-03-09');
    // A race on a Tuesday, and the next plan the same afternoon.
    const tuesday = [km('2026-03-03', 5)];
    const from = firstDay(runs(...tuesday), '2026-03-03');
    const next = plan('10k', { started_on: from, schedule: [{ from, days: [TUE, THU, SUN], long: SUN }] });
    expect(today('2026-03-03', tuesday, next)).toMatchObject({ due: null, next: { day: '2026-03-05' }, state: { week: 1 } });
    expect(planState(next, runs(...tuesday), '2026-03-03').runs.every((r) => !r.doneOn)).toBe(true);
  });

  it('keeps what already happened this week when the running days change', () => {
    const p = plan('10k', { schedule: [{ from: START, days: [WED, SUN], long: SUN }] });
    const wednesday = runs(km('2026-03-04', 3));
    // On Sunday evening, to three days from next week: this week stays as it was.
    const evening = { ...p, schedule: withDays(p, '2026-03-08', [TUE, THU, SUN], SUN) };
    expect(planState(evening, wednesday, '2026-03-08').runs.map((r) => [weekdayIndex(r.day), !!r.doneOn])).toEqual([[WED, true], [SUN, false]]);
    expect(planState(evening, wednesday, '2026-03-09')).toMatchObject({ week: 1, changed: 'long' });
    expect(planState(evening, wednesday, '2026-03-09').runs.map((r) => weekdayIndex(r.day))).toEqual([TUE, THU, SUN]);
    // On Friday, to days that include a Monday: that Monday was never planned, so it isn't open.
    const friday = { ...p, schedule: withDays(p, '2026-03-06', [MON, WED, SAT], SAT) };
    expect(planState(friday, runs(), '2026-03-06').runs.map((r) => weekdayIndex(r.day))).toEqual([WED, SAT]);
  });

  it('stays sound however often the running days change', () => {
    let seed = 7;
    const random = (max: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % max; };
    const pick = () => { const days = [0, 1, 2, 3, 4, 5, 6].sort(() => random(3) - 1).slice(0, 2 + random(3)).sort((a, b) => a - b); return { days, long: days[random(days.length)]! }; };
    for (let round = 0; round < 300; round++) {
      const from = addDays(START, random(7));
      let p = plan('10k', { started_on: from, schedule: [{ from, ...pick() }] });
      for (let day = from, i = 0; i < 6; i++, day = addDays(day, random(6))) {
        const { days, long } = pick();
        const before = planState(p, runs(), day);
        p = { ...p, schedule: withDays(p, day, days, long) };
        const state = planState(p, runs(), day);
        // What lies behind today stays as it was.
        if (before.status === 'active' && state.status === 'active') expect(state.runs.filter((r) => r.day < day).map((r) => r.day)).toEqual(before.runs.filter((r) => r.day < day).map((r) => r.day));
        expect(state.runs.every((r) => r.workout && r.day >= from)).toBe(true);
        expect(state.runs.length).toBeLessThanOrEqual(4);
        expect(planState(p, runs(), addDays(day, 14)).runs.map((r) => weekdayIndex(r.day))).toEqual(days);
      }
    }
  });

  it('logs an extra run in minutes while the plan counts minutes', () => {
    expect(logStep(null)).toBe('engine-1');
    expect(logStep(today('2026-03-04', [], plan('5k')))).toBe('engine-1');
    expect(logStep(today('2026-03-04'))).toBe('run-easy');
  });

  it('starts next Monday when no running day is left', () => {
    const p = plan('10k', { started_on: '2026-03-06', schedule: [{ from: '2026-03-06', days: [MON, TUE, THU], long: THU }] });
    expect(planState(p, runs(), '2026-03-06')).toMatchObject({ status: 'waiting', week: 1 });
    expect(planState(p, runs(), '2026-03-06').runs[0]!.day).toBe('2026-03-09');
    expect(today('2026-03-07', [], p)).toMatchObject({ due: null, catchUp: null, next: { day: '2026-03-09' } });
    expect(today('2026-03-09', [], p)).toMatchObject({ due: { day: '2026-03-09' }, state: { status: 'active', week: 1 } });
  });

  it('keeps the result of earlier weeks when the running days change', () => {
    const p = plan();
    const first = follow(p, 1);
    const changed: RunPlan = { ...p, schedule: [...p.schedule, { from: '2026-03-11', days: [WED, SAT], long: SAT }] };
    const state = planState(changed, runs(...first), '2026-03-11');
    expect(state).toMatchObject({ week: 2, changed: null, finish: '2026-05-02' });
    expect(state.runs.map((r) => weekdayIndex(r.day))).toEqual([WED, SAT]);
  });

  it('uses the newest plan, and an ended plan stops where it was', () => {
    const ended = plan('5k', { id: 'old', ended_on: '2026-03-20' });
    expect(currentPlan([plan('10k', { id: 'new' }), ended])!.id).toBe('new');
    expect(currentPlan([ended])).toBeNull();
    const all = follow(plan(), 9);
    expect(planState(plan('10k', { ended_on: '2026-04-30' }), runs(...all), '2026-06-01').status).toBe('active');
    expect(planState(plan('10k', { ended_on: '2026-05-05' }), runs(...all), '2026-06-01').status).toBe('finished');
  });
});

describe('midnight', () => {
  /** A run recorded on the phone, from one local time to another. */
  async function record(from: string, to: string, metres: number) {
    const phone = await openTestDb();
    phone.clock.now = new Date(from);
    const session = await phone.repo.startSession('Easy run', [{ step_id: 'run-easy', sets: 1, amount: metres, rest: 0 }]);
    phone.clock.now = new Date(to);
    await phone.repo.addSet({ ...EMPTY_SET, session_id: session, step_id: 'run-easy', position: 0, metres, seconds: 1800 });
    await phone.repo.finishSession(session, 'right');
    return phone.repo.sets();
  }

  it('counts a run from 23:50 to 00:20 for the evening it started', async () => {
    const sets = await record('2026-03-03T23:50:00', '2026-03-04T00:20:00', 3000);
    expect(today('2026-03-04', sets).state.runs[0]).toMatchObject({ day: '2026-03-03', doneOn: '2026-03-03' });
    // The next day starts fresh: nothing was run on it.
    expect(today('2026-03-04', sets)).toMatchObject({ ranToday: null, next: { day: '2026-03-05' } });
  });

  it('counts a run over the end of a week for the week it started in', async () => {
    const sets = [BEFORE, km('2026-03-03', 3), ...(await record('2026-03-08T23:50:00', '2026-03-09T00:40:00', 5000))];
    expect(planState(plan(), runsOf(sets, STANDARD), '2026-03-09')).toMatchObject({ week: 2, changed: null });
    expect(planState(plan(), runsOf(sets, STANDARD), '2026-03-09').runs.every((r) => !r.doneOn)).toBe(true);
  });

  it('changes today’s run at midnight, not before', () => {
    const at = (time: string) => today(toDay(new Date(time)));
    expect(at('2026-03-03T23:59:59').due!.day).toBe('2026-03-03');
    expect(at('2026-03-04T00:00:00')).toMatchObject({ due: null, catchUp: { day: '2026-03-03' } });
    // The week ends with Sunday, at midnight.
    expect(at('2026-03-08T23:59:59').state.week).toBe(1);
    expect(at('2026-03-09T00:00:00').state.changed).toBe('repeat');
  });
});

describe('time zones', () => {
  const here = (zone: string, instant: string) => { travel(zone); return toDay(new Date(instant)); };

  it('uses the date on the phone, wherever it is', () => {
    const instant = '2026-03-03T12:30:00Z'; // Tuesday evening in India, Tuesday morning in New York, already Wednesday in Auckland
    expect(today(here('Asia/Kolkata', instant)).due!.day).toBe('2026-03-03');
    expect(today(here('America/New_York', instant)).due!.day).toBe('2026-03-03');
    expect(today(here('Pacific/Auckland', instant))).toMatchObject({ due: null, catchUp: { day: '2026-03-03' } });
  });

  it.each(['Asia/Kolkata', 'America/New_York', 'Pacific/Auckland', 'UTC'])('gives the same plan for the same runs in %s', (zone) => {
    travel(zone);
    const p = plan('half', { schedule: [{ from: START, days: [TUE, THU, SUN], long: SUN }] });
    const all = follow(p, 12);
    // Twelve weeks from March cross a clock change in New York and in Auckland.
    expect(all.at(-1)!.day).toBe('2026-05-24');
    for (let week = 1; week <= 12; week++) expect(planState(p, runs(...all.slice(0, -1)), addDays(START, (week - 1) * 7)).week).toBe(week);
    expect(planState(p, runs(...all), '2026-05-24')).toMatchObject({ status: 'finished', finishedOn: '2026-05-24' });
  });

  it.each([
    ['America/New_York', '2026-03-08', '2026-03-08T04:59:59Z', '2026-03-08T05:00:00Z', '2026-03-09T03:59:59Z'], // the hour that is skipped
    ['America/New_York', '2026-11-01', '2026-11-01T03:59:59Z', '2026-11-01T04:00:00Z', '2026-11-02T04:59:59Z'], // the hour that comes twice
    ['Pacific/Auckland', '2026-04-05', '2026-04-04T10:59:59Z', '2026-04-04T11:00:00Z', '2026-04-05T11:59:59Z'],
    ['Pacific/Auckland', '2026-09-27', '2026-09-26T11:59:59Z', '2026-09-26T12:00:00Z', '2026-09-27T10:59:59Z'],
  ])('gives one run on the Sunday the clocks change in %s, %s', (zone, sunday, before, first, last) => {
    travel(zone);
    const monday = addDays(sunday, -6);
    const p = plan('10k', { started_on: monday, schedule: [{ from: monday, days: [TUE, THU, SUN], long: SUN }] });
    const on = (instant: string) => today(toDay(new Date(instant)), [], p);
    expect(on(before)).toMatchObject({ due: null, next: { day: sunday } });
    expect(on(first).due!.day).toBe(sunday);
    expect(on(last).due!.day).toBe(sunday);
    expect(on(new Date(Date.parse(last) + 1000).toISOString())).toMatchObject({ due: null, state: { changed: sunday === '2026-03-08' ? 'repeat' : 'build' } });
  });

  it('flying west: the same date comes twice and the run counts once', () => {
    const morning = here('Pacific/Auckland', '2026-03-04T20:00:00Z');
    expect(morning).toBe('2026-03-05'); // Thursday, 9:00
    const sets = [km(morning, 3)];
    expect(today(morning, sets).due).toBeNull();
    const landed = here('America/Los_Angeles', '2026-03-05T06:00:00Z');
    expect(landed).toBe('2026-03-04'); // Wednesday again
    const state = today(landed, sets);
    expect(state.state.runs.filter((r) => r.doneOn).map((r) => [r.day, r.doneOn])).toEqual([['2026-03-05', '2026-03-05']]);
    expect(state.ranToday).toBeNull();
    // Thursday comes a second time. Its run is already done.
    expect(today('2026-03-05', sets)).toMatchObject({ due: null, next: { day: '2026-03-08' } });
  });

  it('flying west over the end of a week: Monday’s run waits for its own week', () => {
    const p = plan('10k', { schedule: [{ from: START, days: [MON, THU, SUN], long: SUN }] });
    const sets = [km('2026-03-02', 3), km('2026-03-05', 3), km('2026-03-09', 3)];
    travel('America/Los_Angeles');
    expect(planState(p, runs(...sets), '2026-03-08').runs.map((r) => r.doneOn)).toEqual(['2026-03-02', '2026-03-05', null]);
    expect(planState(p, runs(...sets), '2026-03-09')).toMatchObject({ week: 1, changed: 'long' });
    expect(planState(p, runs(...sets), '2026-03-09').runs[0]!.doneOn).toBe('2026-03-09');
  });

  it('flying west over the end of a week: the next run is one that is not done yet', () => {
    const p = plan('10k', { schedule: [{ from: START, days: [MON, THU, SUN], long: SUN }] });
    const sets = [...follow(p, 1), km('2026-03-09', 3)];
    expect(today('2026-03-08', sets, p).next).toMatchObject({ day: '2026-03-12', doneOn: null });
  });

  it('flying east: the skipped day can still be made up', () => {
    expect(here('America/Los_Angeles', '2026-03-05T05:30:00Z')).toBe('2026-03-04'); // Wednesday evening
    const landed = here('Pacific/Auckland', '2026-03-05T18:30:00Z');
    expect(landed).toBe('2026-03-06'); // Friday morning. Thursday never happened.
    expect(today(landed, [km('2026-03-03', 3)])).toMatchObject({ due: null, catchUp: { day: '2026-03-05' }, next: { day: '2026-03-08' } });
  });
});
