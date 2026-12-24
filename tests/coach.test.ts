import { buildLibrary, STANDARD } from '@/content/library';
import { findStep } from '@/content/path';
import { RACES } from '@/content/runPlans';
import type { Profile, Session, TrainingSet } from '@/db/repo';
import { TESTS, type TestId } from '@/domain/bodyCheck';
import { addDays, daysBetween } from '@/domain/dates';
import { placeWeek, runToday, type RunPlan } from '@/domain/runPlan';
import { decide, neglected, nextPractice, sessionMinutes, sessionReview, type History } from '@/domain/today';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const TODAY = '2026-03-06'; // a Friday
const profile: Profile = SAVED_PROFILE;
const check = (values: Partial<Record<TestId, number>>, pain: TestId[] = [], day = '2026-03-01') =>
  ({ id: 'c', day, finished_at: `${day}T09:00:00.000Z`, results: TESTS.map((t) => ({ test: t.id, value: values[t.id] ?? null, pain: pain.includes(t.id) })) });
const FIT = { overhead_squat: 1, overhead_reach: 1, forward_fold: 1, balance_left: 40, balance_right: 40, plank: 45, push_ups: 22, dead_hang: 20, pull_ups: 0, run_1km: 400, skills: 0 };
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `${step_id}${day}${Math.random()}`, session_id: day, position: 0, step_id, day, ...values });
const history = (h: Partial<History>): History => ({ ...EMPTY_HISTORY, checks: [check(FIT)], today: TODAY, ...h });

const session = (id: string): Session => ({ id, day: id, title: 'Pull', plan: [], started_at: `${id}T09:00:00Z`, finished_at: `${id}T09:30:00Z`, feeling: null, shoe_id: null });

describe('coach', () => {
  it('asks for a Body Check instead of guessing a level', () => {
    const advice = decide(history({ checks: [] }));
    expect(advice.kind).toBe('check');
    expect(advice.plan).toEqual([]);
  });

  it('starts with the weakest area and fits the time available', () => {
    const advice = decide(history({}));
    expect(advice.kind).toBe('train');
    expect(advice.focus).toBe('pull');
    expect(advice.plan[0]!.step_id).toBe('pull-1');
    for (const minutes_per_day of [10, 20, 45, 90]) expect(decide(history({ profile: { ...profile, minutes_per_day } })).minutes).toBeLessThanOrEqual(Math.max(minutes_per_day, 15));
  });

  it('only says numbers that are in the records', () => {
    const yesterday = ['legs-1', 'push-3', 'core-2'].map((id) => set(id, '2026-03-05', { reps: 1, seconds: 1 }));
    const advice = decide(history({ sets: [set('pull-1', '2026-03-03', { seconds: 24 }), ...yesterday] }));
    expect(advice.message).toContain('Your best dead hang is 24 seconds');
    const none = decide(history({}));
    expect(none.message).not.toMatch(/best/i);
  });

  it('never plans equipment you do not have', () => {
    const advice = decide(history({ profile: { ...profile, equipment: [], goals: ['skills'] } }));
    expect(advice.plan.every((p) => !findStep(p.step_id)!.step.needs)).toBe(true);
    expect(advice.plan.length).toBeGreaterThan(0);
  });

  it('leaves out whatever hurts', () => {
    const marked = decide(history({ profile: { ...profile, pain_areas: ['shoulder', 'wrist'] } }));
    expect(marked.plan.some((p) => findStep(p.step_id)!.step.loads.some((l) => l === 'shoulder' || l === 'wrist'))).toBe(false);
    const reported = decide(history({ checks: [check(FIT, ['dead_hang'])] }));
    expect(reported.plan.some((p) => p.step_id.startsWith('pull'))).toBe(false);
    const everything = decide(history({ profile: { ...profile, pain_areas: ['wrist', 'elbow', 'shoulder', 'back', 'hip', 'knee', 'ankle'] } }));
    expect(everything).toMatchObject({ kind: 'rest', plan: [] });
  });

  it('keeps to light work with a health limit', () => {
    const advice = decide(history({ profile: { ...profile, medical_flag: true } }));
    expect(advice.plan.every((p) => /^(core|balance|mobility|katana)/.test(p.step_id))).toBe(true);
  });

  it('rests after three days in a row, after the weekly goal, and once you trained today', () => {
    const days = [1, 2, 3].map((n) => addDays(TODAY, -n));
    const advice = decide(history({ profile: { ...profile, days_per_week: 6 }, sets: days.map((d) => set('push-3', d, { reps: 3 })) }));
    expect(advice.kind).toBe('rest');
    expect(advice.plan.every((p) => /^(mobility|balance)/.test(p.step_id))).toBe(true);
    expect(decide(history({ sets: ['2026-03-02', '2026-03-03', '2026-03-05'].map((d) => set('push-3', d, { reps: 3 })) })).kind).toBe('rest');
    expect(decide(history({ sets: [set('push-3', TODAY, { reps: 3 })] })).kind).toBe('done');
  });

  it('does not repeat a hard area on the next day', () => {
    const advice = decide(history({ sets: [set('pull-1', '2026-03-05', { seconds: 24 })] }));
    expect(advice.plan.some((p) => p.step_id.startsWith('pull'))).toBe(false);
  });

  it('counts a run typed in afterwards with its own time', () => {
    const session = { id: '2026-03-01', started_at: '2026-03-01T09:00:00Z', finished_at: '2026-03-01T09:00:30Z' };
    expect(sessionMinutes(session, [set('engine-1', '2026-03-01', { seconds: 1200 })])).toBe(20);
    expect(sessionMinutes({ ...session, finished_at: '2026-03-01T09:30:00Z' }, [set('pull-1', '2026-03-01', { seconds: 40 })])).toBe(30);
  });

  it('reviews a session against earlier ones', () => {
    const first = [set('pull-2', '2026-03-01', { reps: 4 })];
    const next = [...first, set('pull-2', '2026-03-04', { reps: 6 }), set('pull-2', '2026-03-04', { reps: 7 })];
    expect(sessionReview(session('2026-03-01'), first, STANDARD)).toEqual([{ id: 'pull-2', title: 'Pull-up', detail: '1 set, best 4 reps. Your first record here', record: false }]);
    expect(sessionReview(session('2026-03-04'), next, STANDARD)).toEqual([{ id: 'pull-2', title: 'Pull-up', detail: 'New best: 7 reps, up from 4', record: true }]);
    expect(sessionReview(session('2026-03-01'), next, STANDARD)[0]!.record).toBe(false);
  });
});

describe('what to practise', () => {
  it('names what has been left alone for two weeks, longest first', () => {
    const h = history({ sets: [set('push-2', '2026-02-01', { reps: 10 }), set('pull-2', '2026-02-10', { reps: 4 }), set('core-1', TODAY, { seconds: 30 })] });
    expect(neglected(h).map((n) => n.ladder)).toEqual(['push', 'pull']);
    expect(neglected(h)[0]!.days).toBe(daysBetween('2026-02-01', TODAY));
  });

  it('builds the next step from recorded sets only', () => {
    const push = STANDARD.find('push-2')!;
    expect(nextPractice(push, [])).toContain('one easy session');
    expect(nextPractice(push, [set('push-2', TODAY, { reps: 5 })])).toBe('Your best is 5 reps. Aim for 6 reps next time.');
    expect(nextPractice(push, [1, 2].map(() => set('push-2', TODAY, { reps: push.rule.amount })))).toBe('You did 2 sets of 12 reps in one day. Your target is 3 sets.');
    const trick = STANDARD.all.find((e) => e.measure === 'attempts')!;
    expect(nextPractice(trick, [set(trick.id, TODAY, { attempts: 10, successes: 0 })])).toContain('No clean one in your last 10 tries');
  });

  it('counts a heavier weight as a new best, even with fewer reps', () => {
    const light = set('str-row', '2026-03-01', { reps: 12, weight_kg: 10 });
    const heavy = set('str-row', '2026-03-04', { reps: 8, weight_kg: 12.5 });
    expect(sessionReview(session('2026-03-04'), [light, heavy], STANDARD)).toEqual([{ id: 'str-row', title: 'Bent-over row', detail: 'New best: 12.5 kg for 8 reps, up from 10 kg for 12 reps', record: true }]);
    expect(sessionReview(session('2026-03-04'), [heavy, { ...light, session_id: 'x' }, set('str-row', '2026-03-04', { reps: 20, weight_kg: 10 })], STANDARD)[0]!.detail).toContain('12.5 kg');
    // A heavier try that went wrong doesn't hide the good ones.
    expect(sessionReview(session('2026-03-01'), [light, set('str-row', '2026-03-01', { reps: 0, weight_kg: 20 })], STANDARD)[0]!.detail).toContain('10 kg for 12 reps');
  });
});

describe('coach with a running plan', () => {
  // Friday 6 March. Runs on Monday, Wednesday and Friday, or on other days when asked.
  const plan = (days = [0, 2, 4], long = 4): RunPlan => ({ id: 'r', race: '10k', started_on: '2026-03-02', schedule: [{ from: '2026-03-02', days, long }], ended_on: null });
  const running = (p: RunPlan = plan()) => ({ plans: [p], goals: [], challenges: [], shoes: [] });
  const RUNNER: Profile = { ...profile, goals: ['running'], days_per_week: 5 };
  const isRun = (p: { step_id: string }) => STANDARD.find(p.step_id)!.category === 'running';

  it('offers only easy movement beside a planned run', () => {
    const advice = decide(history({ profile: RUNNER, running: running() }));
    expect(advice.kind).toBe('rest');
    expect(advice.title).toBe('Beside your run');
    expect(advice.plan.length).toBeGreaterThan(0);
    expect(advice.plan.every((p) => /^(mobility|balance)/.test(p.step_id))).toBe(true);
    expect(advice.message).toContain('run');
  });

  it('leaves running to the plan on the other days', () => {
    // Pulling and legs were yesterday, so running is what the coach would pick by itself.
    const sets = ['pull-1', 'legs-1'].map((id) => set(id, '2026-03-05', { reps: 5, seconds: 5 }));
    const checks = [check({ ...FIT, run_1km: 700 })];
    expect(decide(history({ profile: RUNNER, checks, sets })).plan.some(isRun)).toBe(true);
    const advice = decide(history({ profile: RUNNER, checks, sets, running: running(plan([0, 2, 5], 5)) }));
    expect(advice.kind).toBe('train');
    expect(advice.plan.some(isRun)).toBe(false);
    expect(advice.plan.length).toBeGreaterThan(0);
  });

  it('keeps training days free for the runs still to come', () => {
    // Two strength days done, runs on Saturday and Sunday, four training days a week.
    const sets = ['2026-03-02', '2026-03-04'].map((d) => set('push-3', d, { reps: 3 }));
    const runs = running({ ...plan([5, 6], 6), started_on: '2026-03-05' });
    const four = decide(history({ profile: { ...profile, days_per_week: 4 }, sets, running: runs }));
    expect(four.kind).toBe('rest');
    expect(four.message).toContain('for running');
    expect(decide(history({ profile: { ...profile, days_per_week: 5 }, sets, running: runs })).kind).toBe('train');
  });

  it('gives the days back once the race is run', () => {
    // The last week of the plan, with the race run on Monday and two easy runs left over.
    const start = '2025-12-29';
    const all = RACES['5k'].weeks.flatMap((week, i) => placeWeek(week, [0, 5, 6], 6).filter((r) => i < 7 || r.weekday === 0).map((r) => set(i < 7 ? r.workout.step_id : 'engine-2', addDays(start, i * 7 + (i < 7 ? r.weekday : 0)), i < 7 ? { seconds: r.workout.amount } : { metres: 5000 })));
    const p: RunPlan = { id: 'r', race: '5k', started_on: start, schedule: [{ from: start, days: [0, 5, 6], long: 6 }], ended_on: null };
    const h = history({ profile: { ...profile, days_per_week: 3 }, today: '2026-02-20', sets: all, running: running(p) });
    expect(runToday(h)!.state.status).toBe('finished');
    expect(JSON.stringify(decide(h))).not.toContain('for running');
    expect(JSON.stringify(decide(h))).not.toContain('planned run');
  });

  it('works as before when the run is done, the plan is over or paused', () => {
    const after = decide(history({ running: running(), sets: [set('run-long', TODAY, { metres: 5000 })] }));
    expect(after.kind).toBe('done');
    const ended = decide(history({ running: running({ ...plan(), ended_on: '2026-03-05' }) }));
    expect(ended).toEqual(decide(history({})));
    const paused = decide(history({ profile: { ...RUNNER, pain_areas: ['knee'] }, running: running() }));
    expect(paused.title).not.toBe('Beside your run');
    expect(paused.plan.some(isRun)).toBe(false);
  });

  it('still says a run is waiting after strength in the morning', () => {
    const h = history({ running: running(), sets: [set('push-3', TODAY, { reps: 8 })] });
    expect(runToday(h)!.due).not.toBeNull();
    const advice = decide(h);
    expect(advice.kind).toBe('done');
    expect(advice.message).toContain('run is still open');
  });
});
