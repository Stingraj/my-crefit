import { bodyAreas, bodyPlan, bodyState, movingMinutes, type BodyRow } from '@/domain/body';
import { EMPTY_SET, type SetEntry } from '@/domain/evidence';
import { runToday } from '@/domain/runPlan';
import { planMinutes } from '@/domain/workouts';
import type { History } from '@/domain/today';
import type { TrainingSet } from '@/db/repo';
import { needsOf, STANDARD } from '@/content/library';

import { EMPTY_HISTORY, SAVED_PROFILE } from './support/db';

let n = 0;
const set = (step_id: string, day: string, values: Partial<SetEntry> = { reps: 8 }): TrainingSet => ({ ...EMPTY_SET, id: `s${++n}`, session_id: day, position: 0, step_id, day, ...values });
const history = (sets: TrainingSet[] = [], profile: Partial<History['profile']> = {}): History => ({ ...EMPTY_HISTORY, today: '2026-03-20', sets, profile: { ...SAVED_PROFILE, ...profile } });
const row = (h: History, area: BodyRow['area']) => bodyState(h).find((r) => r.area === area)!;
const find = (id: string) => STANDARD.find(id)!;

describe('what an exercise trains', () => {
  it('counts a combo for all of its parts', () => {
    expect(bodyAreas(find('combo-squat-press'))).toEqual(expect.arrayContaining(['legs', 'push', 'skill']));
    expect(bodyAreas(find('combo-skate-juggle'))).toEqual(['skill']);
  });
  it('knows exercises that are on no ladder', () => {
    expect(bodyAreas(find('cal-burpee'))).toEqual(['engine']);
    expect(bodyAreas(find('str-curl'))).toEqual(['pull']);
    expect(bodyAreas(find('bal-juggle'))).toEqual(['skill']);
    expect(bodyAreas(find('yoga-rest'))).toEqual([]);
  });
});

describe('walks and bike rides', () => {
  it('counts a ride as endurance, and a walk as no session at all', () => {
    expect(bodyAreas(find('ride-easy'))).toEqual(['engine']);
    expect(bodyAreas(find('walk-easy'))).toEqual([]);
    const walked = history([set('walk-easy', '2026-03-19', { metres: 4000, seconds: 2700 })]);
    expect(bodyState(walked).every((r) => r.state === 'Not started')).toBe(true);
  });
  it('counts both in the minutes you moved', () => {
    expect(movingMinutes(history([set('walk-easy', '2026-03-19', { metres: 4000, seconds: 2700 }), set('ride-easy', '2026-03-18', { metres: 8000, seconds: 1800 })]))).toBe(75);
  });
});

describe('growing, kept or fading', () => {
  it('has a row for each area, and claims nothing without records', () => {
    const all = bodyState(history());
    expect(all.map((r) => r.area)).toEqual(['push', 'pull', 'legs', 'core', 'balance', 'mobility', 'engine', 'skill']);
    expect(all.every((r) => r.state === 'Not started' && r.last === null)).toBe(true);
  });
  it('follows the days you trained', () => {
    expect(row(history([set('push-2', '2026-03-20'), set('push-2', '2026-03-17')]), 'push')).toMatchObject({ state: 'Growing', days: 2, target: 2 });
    expect(row(history([set('push-2', '2026-03-17'), set('push-2', '2026-03-17')]), 'push')).toMatchObject({ state: 'Kept', days: 1 });
    expect(row(history([set('push-2', '2026-03-12')]), 'push')).toMatchObject({ state: 'Due', days: 0 });
    expect(row(history([set('push-2', '2026-03-06')]), 'push')).toMatchObject({ state: 'Due' });
    expect(row(history([set('push-2', '2026-03-05')]), 'push')).toMatchObject({ state: 'Fading', last: '2026-03-05' });
  });
  it('counts seven days with today, and never a set that was not done', () => {
    expect(row(history([set('push-2', '2026-03-14')]), 'push').state).toBe('Kept');
    expect(row(history([set('push-2', '2026-03-13')]), 'push').state).toBe('Due');
    expect(row(history([set('push-2', '2026-03-20', { reps: 0 })]), 'push').state).toBe('Not started');
  });
  it('asks for more where your goals are, and for two days to keep endurance', () => {
    expect(row(history([], { goals: ['strength'] }), 'push')).toMatchObject({ goal: true, target: 2 });
    expect(row(history([], { goals: ['mobility'] }), 'push')).toMatchObject({ goal: false, target: 1 });
    expect(row(history([], { goals: ['running'] }), 'engine')).toMatchObject({ goal: true, target: 3 });
    expect(row(history([set('run-easy', '2026-03-19', { metres: 3000 })], { goals: ['strength'] }), 'engine')).toMatchObject({ goal: false, target: 2, state: 'Due' });
    expect(row(history([], { goals: ['skills'] }), 'skill')).toMatchObject({ goal: true, target: 2 });
  });
  it('praises how often you trained, and does not claim that a single squat makes you stronger', () => {
    const h = history(['2026-03-16', '2026-03-18', '2026-03-20'].map((d) => set('legs-1', d, { reps: 1 })));
    expect(row(h, 'legs').text).toBe('3 days in the last seven. That’s often enough to improve.');
  });
  it('lets a painful area rest instead of calling it weak', () => {
    const checks = [{ id: 'c', day: '2026-03-01', finished_at: '2026-03-01T08:00:00Z', results: [{ test: 'push_ups' as const, value: null, pain: true }] }];
    expect(row({ ...history([set('push-2', '2026-03-01')]), checks }, 'push').state).toBe('Resting');
  });
});

describe('minutes on the move', () => {
  it('counts running, skating and cardio of the last seven days', () => {
    const sets = [set('run-easy', '2026-03-19', { metres: 3000, seconds: 1200 }), set('sk8-cruise', '2026-03-18', { seconds: 1800 }), set('cal-boxing', '2026-03-18', { seconds: 60 }), set('push-2', '2026-03-18'), set('run-easy', '2026-03-10', { seconds: 6000, metres: 9000 })];
    expect(movingMinutes(history(sets))).toBe(51);
  });
  it('does not guess a time that was not saved', () => {
    expect(movingMinutes(history([set('run-easy', '2026-03-19', { metres: 3000 })]))).toBe(0);
  });
});

describe('a session for what is missing', () => {
  const areas = (h: History) => bodyPlan(h).plan.flatMap((p) => bodyAreas(h.library.find(p.step_id)!));

  it('fits the time, the equipment and what hurts', () => {
    for (const profile of [{}, { equipment: [] }, { pain_areas: ['knee' as const] }, { minutes_per_day: 15 }, { medical_flag: true }, { minutes_per_day: 120, goals: ['strength' as const, 'running' as const] }]) {
      const h = history([], profile);
      const { plan, minutes } = bodyPlan(h);
      expect(plan.length).toBeGreaterThan(0);
      expect(minutes).toBe(planMinutes(plan, h.library));
      expect(minutes).toBeLessThanOrEqual(h.profile.minutes_per_day);
      for (const p of plan) for (const need of needsOf(h.library.find(p.step_id)!)) expect(h.profile.equipment).toContain(need);
      if (h.profile.pain_areas.length) for (const p of plan) expect(h.library.find(p.step_id)!.loads).not.toContain('knee');
    }
  });
  it('leaves out what is done, and hard work for what was trained yesterday or today', () => {
    const done = history([set('push-2', '2026-03-20'), set('push-2', '2026-03-17'), set('legs-2', '2026-03-19')], { minutes_per_day: 90 });
    expect(areas(done)).not.toContain('push');
    expect(areas(done)).not.toContain('legs');
    expect(areas(done)).toContain('core');
  });
  it('leaves the legs alone when the running plan needs them', () => {
    const from = '2026-03-16'; // A Monday, with runs on Tuesday, Thursday and Sunday.
    const plans = [{ id: 'plan', race: '10k' as const, started_on: from, schedule: [{ from, days: [1, 3, 6], long: 6 }], ended_on: null }];
    const ran = ['2026-03-10', '2026-03-12', '2026-03-15'].map((d) => set('run-easy', d, { metres: 6000, seconds: 2400 }));
    const on = (today: string) => ({ ...history(ran, { minutes_per_day: 120 }), today, running: { ...EMPTY_HISTORY.running, plans } });
    expect(runToday(on('2026-03-21'))!.spare).toMatch(/tomorrow/);
    for (const day of ['2026-03-21', '2026-03-22']) {
      expect([day, areas(on(day))]).toEqual([day, expect.not.arrayContaining(['legs'])]);
      expect([day, bodyPlan(on(day)).left.find((l) => l.title === 'Legs')?.why]).toEqual([day, 'should rest for your running plan']);
    }
    expect(areas(on('2026-03-18'))).toContain('legs');
  });
  it('asks for fewer sets, not easier ones, where you only keep it', () => {
    const h = history([], { goals: ['mobility'], minutes_per_day: 120 });
    const push = bodyPlan(h).plan.find((p) => bodyAreas(h.library.find(p.step_id)!).includes('push'))!;
    const step = h.library.find(push.step_id)!;
    expect(push.sets).toBeLessThan(step.rule.sets);
    expect(push.amount).toBe(step.rule.amount);
  });
  it('uses a combo you can do when it covers two missing areas', () => {
    const known = [set('combo-squat-press', '2026-02-20', { reps: 8, weight_kg: 10 }), set('combo-squat-press', '2026-02-20', { reps: 8, weight_kg: 10 }), set('combo-squat-press', '2026-02-20', { reps: 8, weight_kg: 10 })];
    const h = history(known, { equipment: ['weights'], minutes_per_day: 60 });
    expect(bodyPlan(h).plan.map((p) => p.step_id)).toContain('combo-squat-press');
    expect(areas(h).filter((a) => a === 'legs')).toHaveLength(1);
  });
  it('puts skills and balance first, while you are fresh, and mobility after strength', () => {
    const h = history([set('bal-juggle', '2026-03-01', { attempts: 10, successes: 8 })], { goals: ['strength', 'skills', 'mobility'], minutes_per_day: 120, equipment: ['bar'] });
    const order = bodyPlan(h).plan.map((p) => bodyAreas(h.library.find(p.step_id)!)[0]!);
    expect(order.indexOf('balance')).toBeLessThan(order.indexOf('legs'));
    expect(order.indexOf('skill')).toBeLessThan(order.indexOf('push'));
    expect(order.indexOf('mobility')).toBeGreaterThan(order.indexOf('core'));
  });
  it('is empty when everything is covered', () => {
    const days = ['2026-03-20', '2026-03-18', '2026-03-16'];
    const sets = days.flatMap((d) => ['push-2', 'pull-1', 'legs-2', 'core-2', 'balance-1', 'mobility-1', 'handstand-1'].map((id) => set(id, d, { reps: 9, seconds: 40 })).concat(set('run-easy', d, { metres: 3000 })));
    expect(bodyPlan(history(sets))).toMatchObject({ plan: [], minutes: 0 });
  });
});
