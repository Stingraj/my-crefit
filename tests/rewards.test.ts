/** @jest-environment ./tests/support/zones.js */
import { STANDARD } from '@/content/library';
import { RACES } from '@/content/runPlans';
import type { Session, TrainingSet } from '@/db/repo';
import { addDays, toDay, type Day } from '@/domain/dates';
import { badges, challengeState, monthChallenges, newBadges, suggestTarget, type Challenge } from '@/domain/rewards';
import { placeWeek } from '@/domain/runPlan';
import { currentShoe, distanceIn, goalOn, goalWeeks, runsOf, shoeMetres, suggestGoal, type DistanceGoal, type Shoe } from '@/domain/running';
import type { History, Running } from '@/domain/today';

import { EMPTY_HISTORY, EMPTY_SET } from './support/db';

declare const travel: (zone: string) => void;
beforeEach(() => travel('Asia/Kolkata'));

let n = 0;
const set = (day: Day, metres: number | null, more: Partial<TrainingSet> = {}): TrainingSet => ({ ...EMPTY_SET, id: `x${++n}`, session_id: `s${n}`, position: 0, step_id: 'run-easy', day, metres, ...more });
const km = (day: Day, distance: number, more: Partial<TrainingSet> = {}) => set(day, distance * 1000, more);
const runs = (...sets: TrainingSet[]) => runsOf(sets, STANDARD);
const goal = (from_day: Day, distance: number): DistanceGoal => ({ id: `g${++n}`, from_day, metres: distance * 1000 });
const challenge = (kind: Challenge['kind'], target: number, month = '2026-03-01'): Challenge => ({ id: `c${++n}`, month, kind, target });
const history = (sets: TrainingSet[], today: Day, running: Partial<Running> = {}): History =>
  ({ ...EMPTY_HISTORY, sets, today, running: { plans: [], goals: [], challenges: [], shoes: [], ...running } });
const earned = (h: History) => Object.fromEntries(badges(h).filter((b) => b.earnedOn).map((b) => [b.id, b.earnedOn]));

describe('weekly goal', () => {
  it('adds up the distance from Monday to Sunday', () => {
    const all = runs(km('2026-03-01', 9), km('2026-03-02', 3), km('2026-03-08', 4), km('2026-03-09', 5), set('2026-03-04', null, { step_id: 'engine-1', seconds: 1200 }));
    expect(distanceIn(all, '2026-03-02', '2026-03-08')).toBe(7000);
  });

  it('counts only running', () => {
    expect(runs(km('2026-03-02', 3), set('2026-03-02', null, { step_id: 'push-2', reps: 12 }), set('2026-03-02', 40, { step_id: 'skateboard-1' }))).toHaveLength(1);
  });

  it('keeps the goal earlier weeks had when it changes', () => {
    const goals = [goal('2026-03-02', 10), goal('2026-03-16', 15)];
    expect(goalOn(goals, '2026-03-01')).toBeNull();
    expect(goalOn(goals, '2026-03-02')).toBe(10_000);
    expect(goalOn(goals, '2026-03-15')).toBe(10_000);
    expect(goalOn(goals, '2026-03-16')).toBe(15_000);
    expect(goalOn([...goals, goal('2026-03-23', 0)], '2026-03-25')).toBeNull();
  });

  it('takes the newest of two goals for the same week', () => {
    expect(goalOn([goal('2026-03-02', 10), goal('2026-03-02', 12)], '2026-03-04')).toBe(12_000);
  });

  it('says on which day each goal was reached', () => {
    const all = runs(km('2026-03-03', 6), km('2026-03-05', 5), km('2026-03-10', 9), km('2026-03-18', 12), km('2026-03-19', 4));
    expect(goalWeeks([goal('2026-03-02', 10), goal('2026-03-16', 15)], all, '2026-03-20')).toEqual(['2026-03-05', '2026-03-19']);
  });

  it('suggests what the plan asks for, or what you usually run', () => {
    const [week] = RACES['10k'].weeks;
    const planned = placeWeek(week!, [1, 3, 6], 6).map((r) => ({ ...r, day: '2026-03-03', doneOn: null }));
    expect(suggestGoal(planned, [], '2026-03-04')).toBe(11_000);
    // An hour of walking and running is about 6 km for a beginner, not 8.
    const minutes = placeWeek(RACES['5k'].weeks[0]!, [1, 3, 6], 6).map((r) => ({ ...r, day: '2026-03-03', doneOn: null }));
    expect(suggestGoal(minutes, [], '2026-03-04')).toBe(6000);
    expect(suggestGoal(null, [], '2026-03-04')).toBe(3000);
    expect(suggestGoal(null, runs(km('2026-02-10', 8), km('2026-02-17', 10), km('2026-02-24', 12)), '2026-03-04')).toBe(10_000);
  });
});

describe('monthly challenges', () => {
  const march = [km('2026-02-28', 30), km('2026-03-01', 4), km('2026-03-15', 7), km('2026-03-31', 9), km('2026-04-01', 30)];

  it('count from the first to the last day of the month', () => {
    const state = (c: Challenge) => challengeState(c, runs(...march), '2026-04-02');
    expect(state(challenge('distance', 20_000))).toMatchObject({ done: 20_000, status: 'done', doneOn: '2026-03-31' });
    expect(state(challenge('runs', 3))).toMatchObject({ done: 3, status: 'done' });
    expect(state(challenge('longest', 10_000))).toMatchObject({ done: 9000, status: 'missed', doneOn: null });
  });

  it('end at midnight after the last day', () => {
    const c = challenge('distance', 50_000);
    const at = (time: string) => challengeState(c, runs(...march), toDay(new Date(time)));
    expect(at('2026-03-31T23:59:59')).toMatchObject({ status: 'active', daysLeft: 1 });
    expect(at('2026-04-01T00:00:00')).toMatchObject({ status: 'missed', daysLeft: 0 });
  });

  it('ends on the phone’s own date, not in one time zone for everyone', () => {
    const c = challenge('distance', 50_000);
    const at = (zone: string) => { travel(zone); return challengeState(c, [], toDay(new Date('2026-03-31T12:00:00Z'))).status; };
    expect([at('America/New_York'), at('Asia/Kolkata'), at('Pacific/Auckland')]).toEqual(['active', 'active', 'missed']);
  });

  it('knows how long February is', () => {
    expect(challengeState(challenge('runs', 9, '2028-02-01'), [], '2028-02-29')).toMatchObject({ status: 'active', daysLeft: 1 });
    expect(challengeState(challenge('runs', 9, '2026-02-01'), [], '2026-02-28')).toMatchObject({ status: 'active', daysLeft: 1 });
  });

  it('suggests a little more than last month', () => {
    const last = runs(km('2026-02-02', 5), km('2026-02-10', 8), km('2026-02-24', 7));
    expect(suggestTarget('distance', last, '2026-03-01')).toBe(22_000);
    expect(suggestTarget('runs', last, '2026-03-01')).toBe(4);
    // What is done this month counts, and only the days that are left are added.
    expect(suggestTarget('distance', [...last, ...runs(km('2026-03-02', 12))], '2026-03-16')).toBe(23_000);
    expect(suggestTarget('runs', [...last, ...runs(km('2026-03-02', 12))], '2026-03-16')).toBe(3);
    expect(suggestTarget('longest', last, '2026-03-04')).toBe(9000);
    for (const kind of ['distance', 'runs', 'longest'] as const) expect(suggestTarget(kind, [], '2026-03-04')).toBeGreaterThan(0);
  });

  it('keeps one of each kind in a month, the newest', () => {
    const list = [challenge('distance', 20_000), challenge('distance', 25_000), challenge('runs', 8), challenge('runs', 9, '2026-02-01')];
    expect(monthChallenges(list, '2026-03-04').map((c) => [c.kind, c.target])).toEqual([['distance', 25_000], ['runs', 8]]);
  });
});

describe('badges', () => {
  it('start empty and say how to earn each one', () => {
    const all = badges(history([], '2026-03-04'));
    expect(all.every((b) => b.earnedOn === null && b.how.length > 10)).toBe(true);
    expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
  });

  it('are dated to the run that earned them', () => {
    const sets = [km('2026-03-02', 3), km('2026-03-05', 5), km('2026-03-08', 10), km('2026-03-12', 10)];
    expect(earned(history(sets, '2026-03-12'))).toEqual({ first: '2026-03-02', 'distance-5': '2026-03-05', 'distance-10': '2026-03-08', 'total-25': '2026-03-12' });
  });

  it('need the distance in one run', () => {
    expect(earned(history([km('2026-03-02', 2.5), km('2026-03-02', 2.5)], '2026-03-04'))).toEqual({ first: '2026-03-02' });
  });

  it('go away when the run behind them is corrected or deleted', () => {
    const typo = km('2026-03-05', 50);
    expect(earned(history([typo], '2026-03-06'))).toHaveProperty('distance-half');
    expect(earned(history([{ ...typo, metres: 5000 }], '2026-03-06'))).toEqual({ first: '2026-03-05', 'distance-5': '2026-03-05' });
    expect(earned(history([], '2026-03-06'))).toEqual({});
  });

  it('count weekly goals, finished plans and finished challenges', () => {
    const start = '2026-03-02';
    const days = [1, 3, 6];
    const sets = RACES['5k'].weeks.flatMap((week, i) => placeWeek(week, days, 6).map(({ weekday, workout }) =>
      set(addDays(start, i * 7 + weekday), workout.unit === 'metres' ? workout.amount : 3000, { step_id: workout.step_id, seconds: workout.unit === 'seconds' ? workout.amount : 2400 })));
    const h = history(sets, '2026-04-27', {
      plans: [{ id: 'p', race: '5k', started_on: start, schedule: [{ from: start, days, long: 6 }], ended_on: null }],
      goals: [goal(start, 9)], challenges: [challenge('runs', 10), challenge('longest', 9000)],
    });
    expect(earned(h)).toMatchObject({ 'plan-5k': '2026-04-26', 'goals-1': '2026-03-08', 'goals-4': '2026-03-29', 'challenges-1': '2026-03-24' });
    expect(earned(h)).not.toHaveProperty('challenges-3');
  });

  it('never ask for a run on every day', () => {
    expect(badges(history([], '2026-03-04')).map((b) => `${b.title} ${b.how}`).join(' ')).not.toMatch(/in a row|every day|streak/i);
  });

  it('names the ones a session earned', () => {
    const old = km('2026-03-02', 5);
    const fresh = km('2026-03-05', 10);
    const h = history([old, fresh], '2026-03-05');
    expect(newBadges(h, fresh.session_id).map((b) => b.id)).toEqual(['distance-10']);
    expect(newBadges(history([old, fresh, km('2026-03-06', 10)], '2026-03-06'), 'nothing')).toEqual([]);
  });
});

describe('shoes', () => {
  const shoe = (id: string, change: Partial<Shoe> = {}): Shoe => ({ id, name: id, start_metres: 0, limit_metres: 700_000, worn_at: '2026-03-01T00:00:00.000Z', retired_on: null, ...change });
  const session = (set_: TrainingSet, shoe_id: string | null): Session => ({ id: set_.session_id, day: set_.day, title: 'Run', plan: [], started_at: '', finished_at: null, feeling: null, shoe_id });

  it('add saved runs to the distance they started with', () => {
    const [a, b, c] = [km('2026-03-02', 5), km('2026-03-04', 3), km('2026-03-05', 7)];
    const total = (sessions: Session[], sets: TrainingSet[]) => shoeMetres(shoe('red', { start_metres: 120_000 }), sessions, sets, STANDARD);
    expect(total([session(a!, 'red'), session(b!, 'red'), session(c!, 'blue')], [a!, b!, c!])).toBe(128_000);
    // Moved to the other pair, then deleted.
    expect(total([session(a!, 'red'), session(b!, 'blue')], [a!, b!])).toBe(125_000);
    expect(total([], [])).toBe(120_000);
  });

  it('only count running in a mixed session', () => {
    const run = km('2026-03-02', 2);
    const skate = { ...set('2026-03-02', 900, { step_id: 'skateboard-1' }), session_id: run.session_id };
    expect(shoeMetres(shoe('red'), [session(run, 'red')], [run, skate], STANDARD)).toBe(2000);
  });

  it('use the pair that was picked last and is not retired', () => {
    const red = shoe('red', { worn_at: '2026-03-01T00:00:00.000Z' });
    const blue = shoe('blue', { worn_at: '2026-03-05T00:00:00.000Z' });
    expect(currentShoe([red, blue])!.id).toBe('blue');
    expect(currentShoe([red, { ...blue, retired_on: '2026-03-06' }])!.id).toBe('red');
    expect(currentShoe([])).toBeNull();
  });
});
