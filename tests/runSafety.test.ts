import { STANDARD } from '@/content/library';
import { RACES, type RaceId } from '@/content/runPlans';
import type { Profile, TrainingSet } from '@/db/repo';
import { TESTS, type TestId } from '@/domain/bodyCheck';
import { addDays, weekdayIndex, type Day } from '@/domain/dates';
import { suggestTarget } from '@/domain/rewards';
import { placeWeek, planState, planReady, runToday, withDays, type PlanState, type RunPlan } from '@/domain/runPlan';
import { planChange, weekName } from '@/domain/runText';
import { runsOf, suggestGoal } from '@/domain/running';
import { decide, type History } from '@/domain/today';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const START = '2026-03-02'; // a Monday
const [TUE, THU, SAT, SUN] = [1, 3, 5, 6];
let n = 0;
const set = (day: Day, values: Partial<TrainingSet>, step_id = 'run-easy'): TrainingSet => ({ ...EMPTY_SET, id: `x${++n}`, session_id: `s${n}`, position: 0, step_id, day, ...values });
const km = (day: Day, distance: number) => set(day, { metres: distance * 1000 });
const runs = (sets: TrainingSet[]) => runsOf(sets, STANDARD);
const plan = (race: RaceId, days = [TUE, THU, SUN], long = SUN): RunPlan => ({ id: 'plan', race, started_on: START, schedule: [{ from: START, days, long }], ended_on: null });
const longRun = (state: PlanState) => state.runs.find((r) => r.workout.kind === 'long' || r.workout.kind === 'race')!.workout;
const history = (change: Partial<History>): History => ({ ...EMPTY_HISTORY, today: START, ...change });

/** Lives through a plan day by day. `runs` says which part of each planned run is done, null leaves it out. */
function live(p: RunPlan, before: TrainingSet[], weeks: number, part: (week: number, run: PlanState['runs'][number]) => number | null) {
  const sets = [...before];
  const seen: PlanState[] = [];
  for (let week = 0; week < weeks; week++) {
    const monday = addDays(START, week * 7);
    const state = planState(p, runs(sets), monday);
    seen.push(state);
    if (state.status === 'finished') break;
    for (const run of state.runs) {
      const share = part(week, run);
      if (share) sets.push(set(run.day, run.workout.unit === 'metres' ? { metres: run.workout.amount * share } : { seconds: run.workout.amount * share }, run.workout.step_id));
    }
  }
  return { sets, seen };
}
/** The longest single run of the six weeks before a day. */
const longestBefore = (sets: TrainingSet[], day: Day) => Math.max(0, ...sets.filter((s) => s.day < day && s.day >= addDays(day, -42)).map((s) => s.metres ?? 0));

describe('a long run is never a big jump', () => {
  it('starts with build-up weeks when the first week is too far', () => {
    const { seen, sets } = live(plan('half'), [km('2026-02-26', 5)], 40, () => 1);
    expect(seen.slice(0, 4).map((s) => [s.builds > 0, longRun(s).amount])).toEqual([[true, 6000], [true, 7500], [true, 9000], [false, 10_000]]);
    expect(seen[0]).toMatchObject({ builds: 3, changed: 'build', week: 1 });
    expect(weekName(seen[0]!)).toBe('Build-up week');
    // The date it promises on the first day is the date it is kept.
    expect(planState(plan('half'), runs(sets), '2027-01-01')).toMatchObject({ status: 'finished', finishedOn: seen[0]!.finish });
  });

  it('needs no build-up when you already run far enough', () => {
    expect(planState(plan('half'), runs([km('2026-02-26', 10)]), START)).toMatchObject({ builds: 0, week: 1, changed: null, finish: '2026-05-24' });
    expect(planState(plan('10k'), runs([km('2026-02-26', 5)]), START)).toMatchObject({ builds: 0, week: 1, changed: null, finish: '2026-05-03' });
  });

  it('knows a run from the same week, before the plan began', () => {
    const p: RunPlan = { ...plan('10k'), started_on: '2026-03-04', schedule: [{ from: '2026-03-04', days: [TUE, THU, SUN], long: SUN }] };
    expect(planState(p, runs([km('2026-03-03', 5)]), '2026-03-04')).toMatchObject({ builds: 0, week: 1 });
    expect(planState(p, runs([km('2026-03-03', 3)]), '2026-03-04')).toMatchObject({ builds: 2 });
  });

  it('starts small again after a year off', () => {
    const p = plan('half');
    const { sets } = live(p, [km('2026-02-26', 10)], 8, () => 1);
    const back = planState(p, runs(sets), addDays(START, 7 * 60));
    expect(back.builds).toBeGreaterThan(0);
    expect(longRun(back).amount).toBe(3000);
    expect(back.runs.every((r) => r.workout.amount <= 3000)).toBe(true);
    expect(planChange(back)).toContain('build');
  });

  it('asks for less after three weeks off, and does not punish one', () => {
    const p = plan('10k');
    const { sets } = live(p, [km('2026-02-26', 5)], 3, () => 1); // 5, 6 and 7 km
    const after = (weeksOff: number) => longRun(planState(p, runs(sets), addDays(START, 7 * (3 + weeksOff)))).amount;
    expect([0, 1, 2, 3].map(after)).toEqual([5000, 5000, 5000, 4000]);
  });

  it('repeats the week when only the long run is left out, and never gets to the race that way', () => {
    const { seen } = live(plan('half'), [km('2026-02-26', 10)], 30, (_, run) => (run.workout.kind === 'long' || run.workout.kind === 'race' ? null : 1));
    expect(seen[1]).toMatchObject({ week: 1, changed: 'long' });
    expect(planChange(seen[1]!)).toContain('long run');
    expect(Math.max(...seen.map((s) => longRun(s).amount))).toBe(10_000);
  });

  it('keeps the week when the long run was much shorter than planned', () => {
    const { seen } = live(plan('10k'), [km('2026-02-26', 5)], 3, (_, run) => (run.workout.kind === 'long' ? 0.5 : 1));
    expect(seen[1]).toMatchObject({ week: 1, changed: 'long' });
  });

  it('holds for every way of missing runs, and always leads to the race when nothing is missed', () => {
    let seed = 11;
    const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let round = 0; round < 250; round++) {
      const race: RaceId = round % 2 ? 'half' : '10k';
      const p = plan(race);
      const skip = random();
      const start = race === 'half' ? 5 + random() * 8 : 3 + random() * 6;
      const { sets, seen } = live(p, [km(addDays(START, -1 - Math.floor(random() * 40)), start)], 30, () => (random() < skip ? null : 0.7 + random() * 0.4));
      seen.forEach((state, i) => {
        if (state.status === 'finished') return;
        const asked = longRun(state).amount;
        const known = longestBefore(sets, addDays(START, i * 7));
        expect(asked).toBeLessThanOrEqual(Math.max(3000, known * 1.25 / 0.98));
      });
      // From wherever that ended, doing everything reaches the race on the day the plan names.
      const now = addDays(START, 7 * seen.length);
      const state = planState(p, runs(sets), now);
      if (state.status === 'finished') continue;
      const rest = [...sets];
      for (let week = 0; week < 60; week++) {
        const at = planState(p, runs(rest), addDays(now, week * 7));
        if (at.status === 'finished') break;
        rest.push(...at.runs.map((r) => set(r.day, { metres: r.workout.amount })));
      }
      expect(planState(p, runs(rest), addDays(now, 420))).toMatchObject({ status: 'finished', finishedOn: state.finish });
    }
  });
});

describe('the plan in minutes', () => {
  it('goes back a week for each week off, and to the start after six', () => {
    const p = plan('5k');
    const { sets } = live(p, [], 6, () => 1);
    const week = (off: number) => planState(p, runs(sets), addDays(START, 7 * (6 + off))).week;
    expect([0, 1, 2, 3, 4, 6, 50].map(week)).toEqual([7, 7, 6, 5, 4, 1, 1]);
    expect(planState(p, runs(sets), addDays(START, 7 * 8)).changed).toBe('back');
  });
});

describe('who can start which plan', () => {
  const ready = (race: RaceId, sets: TrainingSet[], change: Partial<Profile> = {}) => planReady(race, history({ sets, profile: { ...SAVED_PROFILE, ...change } }));

  it('asks for a run from the last six weeks before 10 km and the half marathon', () => {
    expect(ready('5k', []).problem).toBeNull();
    expect(ready('10k', []).problem).toContain('3 km');
    expect(ready('half', []).problem).toContain('5 km');
    expect(ready('10k', [km('2026-02-20', 3)]).problem).toBeNull();
    expect(ready('half', [km('2026-02-20', 3)]).problem).toContain('5 km');
    expect(ready('half', [km('2026-02-20', 5)]).problem).toBeNull();
    // Too long ago says nothing about today.
    expect(ready('half', [km('2025-11-20', 15)]).problem).toContain('5 km');
  });

  it('has no half marathon for children, and a word of caution from 65', () => {
    const fit = [km('2026-02-20', 12)];
    expect(ready('half', fit, { birth_year: 2012 }).problem).toContain('16');
    expect(ready('10k', fit, { birth_year: 2012 }).problem).toBeNull();
    expect(ready('10k', fit, { birth_year: 1955 }).note).toContain('doctor');
    expect(ready('10k', fit, { birth_year: 1995 }).note).toBeNull();
  });
});

describe('days', () => {
  it('never puts a fast run right beside the long run', () => {
    const hard = RACES.half.weeks.find((w) => w.others.some((x) => x.kind === 'hard'))!;
    const fast = (days: number[], long: number) => placeWeek(hard, days, long).filter((r) => r.workout.kind === 'hard').map((r) => r.weekday);
    expect(fast([0, SAT, SUN], SUN)).toEqual([]);
    expect(placeWeek(hard, [0, SAT, SUN], SUN).map((r) => r.workout.amount).sort()).toEqual([11_000, 5000, 5000]);
    expect(fast([TUE, SAT, SUN], SUN)).toEqual([TUE]);
  });

  it('keeps this week’s long run when the days change', () => {
    const p = plan('10k');
    const change = (day: Day, days: number[], long: number, ran = false) => {
      const next = { ...p, schedule: withDays(p, day, days, long, ran) };
      return planState(next, runs([km('2026-02-26', 5)]), day).runs.map((r) => [weekdayIndex(r.day), r.workout.kind]);
    };
    // On Friday the long run moves to Tuesday. This week it stays ahead, on Sunday.
    expect(change('2026-03-06', [TUE, THU, SUN], TUE)).toEqual([[TUE, 'easy'], [THU, 'easy'], [SUN, 'long']]);
    // On Friday, to days that have all passed: the planned long run stays for this week.
    expect(change('2026-03-06', [0, 2], 2).at(-1)).toEqual([SUN, 'long']);
    // On Saturday, when the long run was on Tuesday: no second one this week.
    const early = { ...plan('10k', [TUE, THU, SUN], TUE) };
    const later = { ...early, schedule: withDays(early, '2026-03-07', [TUE, THU, SUN], SUN) };
    expect(planState(later, runs([km('2026-02-26', 5)]), '2026-03-07').runs.map((r) => r.workout.kind)).toEqual(['long', 'easy', 'easy']);
    // The long run was today and is done, so moving it to Sunday starts next week.
    const done = { ...early, schedule: withDays(early, '2026-03-03', [TUE, THU, SUN], SUN, true) };
    expect(planState(done, runs([km('2026-02-26', 5)]), '2026-03-03').runs.map((r) => r.workout.kind)).toEqual(['long', 'easy', 'easy']);
    expect(planState(done, runs([km('2026-02-26', 5), km('2026-03-03', 5), km('2026-03-05', 3)]), '2026-03-09').runs.map((r) => r.workout.kind === 'long')).toEqual([false, false, true]);
  });
});

describe('pain', () => {
  const at = (change: Partial<Profile>, pain: TestId[] = [], later: TestId[] | null = null) => {
    const check = (day: Day, hurts: TestId[], skipped: TestId[] = []) => ({ id: day, day, finished_at: `${day}T09:00:00.000Z`, results: TESTS.map((t) => ({ test: t.id, value: skipped.includes(t.id) ? null : 1, pain: hurts.includes(t.id) })) });
    const checks = [...(later ? [check('2026-03-01', [], later)] : []), check('2026-02-01', pain)];
    return runToday(history({ today: '2026-03-03', profile: { ...SAVED_PROFILE, ...change }, checks, sets: [km('2026-02-26', 5)], running: { ...EMPTY_HISTORY.running, plans: [plan('10k')] } }))!;
  };

  it('pauses for every part that running loads', () => {
    for (const part of ['hip', 'knee', 'shin', 'ankle'] as const) expect([part, at({ pain_areas: [part] }).due]).toEqual([part, null]);
    expect(at({ pain_areas: ['shin'] }).paused!.text).toBe('You marked your shin or calf as painful.');
    expect(at({ pain_areas: ['shoulder'] }).due).not.toBeNull();
  });

  it('pauses when squats or standing on one leg hurt, until that test is done again', () => {
    expect(at({}, ['overhead_squat']).paused).toMatchObject({ fix: 'check' });
    expect(at({}, ['balance_left']).paused).toMatchObject({ fix: 'check' });
    expect(at({}, ['push_ups']).paused).toBeNull();
    // Leaving the run out of the next check says nothing about the pain.
    expect(at({}, ['run_1km'], ['run_1km']).paused).toMatchObject({ fix: 'check' });
    expect(at({}, ['run_1km'], []).paused).toBeNull();
  });
});

describe('strength beside the runs', () => {
  const FIT = { squats: 40, balance_left: 60, balance_right: 60, plank: 120, push_ups: 30, dead_hang: 60, pull_ups: 8, run_1km: 300 } as const;
  const checks = [{ id: 'c', day: '2026-02-20', finished_at: '2026-02-20T09:00:00.000Z', results: TESTS.map((t) => ({ test: t.id, value: (FIT as Record<string, number>)[t.id] ?? 0, pain: false })) }];
  const profile: Profile = { ...SAVED_PROFILE, goals: ['running'], days_per_week: 7, minutes_per_day: 90 };
  const advice = (today: Day, days: number[], long: number, sets: TrainingSet[] = []) =>
    decide(history({ today, checks, profile, sets: [km('2026-02-26', 5), ...sets], running: { ...EMPTY_HISTORY.running, plans: [plan('10k', days, long)] } }));
  const legs = (a: ReturnType<typeof advice>) => a.plan.some((p) => STANDARD.find(p.step_id)!.ladder === 'legs');

  it('leaves the legs alone the day before and the day after a long run', () => {
    expect(legs(advice('2026-03-02', [TUE, SAT], SAT))).toBe(true);
    const before = advice('2026-03-06', [TUE, SAT], SAT);
    expect(legs(before)).toBe(false);
    expect(before.plan.length).toBeGreaterThan(0);
    expect(before.reasons.join(' ')).toContain('long run is tomorrow');
    const after = advice('2026-03-08', [TUE, SAT], SAT, [km('2026-03-07', 5)]);
    expect(legs(after)).toBe(false);
    expect(after.plan.length).toBeGreaterThan(0);
    // The long run of last week still counts on Monday.
    expect(legs(advice('2026-03-09', [TUE, SUN], SUN, [km('2026-03-03', 3), km('2026-03-08', 5)]))).toBe(false);
  });
});

describe('suggestions', () => {
  it('starts gently and does not jump after a break', () => {
    expect(suggestGoal(null, [], '2026-03-04')).toBe(3000);
    // 30 km four weeks ago and nothing since is not 30 km this week.
    expect(suggestGoal(null, runs([km('2026-02-04', 10), km('2026-02-06', 10), km('2026-02-08', 10)]), '2026-03-04')).toBe(8000);
    expect(suggestGoal(null, runs([km('2026-02-24', 6)]), '2026-03-04')).toBe(6000);
  });

  it('fits a challenge to the days that are left', () => {
    expect(suggestTarget('distance', [], '2026-03-01')).toBe(10_000);
    expect(suggestTarget('distance', [], '2026-03-30')).toBeLessThanOrEqual(1000);
    expect(suggestTarget('runs', [], '2026-03-30')).toBe(1);
    // 15 km in one go six weeks ago is no reason to run 17 km now.
    expect(suggestTarget('longest', runs([km('2026-02-01', 15)]), '2026-03-31')).toBeLessThanOrEqual(3000);
    expect(suggestTarget('longest', runs([km('2026-02-20', 8)]), '2026-03-02')).toBe(9000);
  });
});
