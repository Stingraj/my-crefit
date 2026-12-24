import { buildLibrary, STANDARD } from '@/content/library';
import { findStep } from '@/content/path';
import { RACES } from '@/content/runPlans';
import { WORKOUTS } from '@/content/workouts';
import type { BodyCheck, Profile, Session, TrainingSet } from '@/db/repo';
import { TESTS, type TestId } from '@/domain/bodyCheck';
import { addDays, daysBetween } from '@/domain/dates';
import { reply } from '@/domain/chat';
import { placeWeek, runToday, type RunPlan } from '@/domain/runPlan';
import { allProgress, decide, itemMinutes, neglected, nextPractice, nextRun, runItem, sessionMinutes, sessionReview, trainedDays, type History } from '@/domain/today';
import { sorePlaces } from '@/domain/sore';
import { buildWorkout, planKcal, targetFor, tooHard } from '@/domain/workouts';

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

  it('still has a plan after a walk, and doesn’t plan runs from one', () => {
    const walk = set('walk-easy', TODAY, { metres: 8000, seconds: 6000 });
    expect(decide(history({ sets: [walk] })).kind).toBe('train');
    expect(decide(history({ sets: [set('ride-easy', TODAY, { metres: 8000, seconds: 1500 })] })).kind).toBe('done');
    expect(nextRun(history({ sets: [walk] }))).toEqual(nextRun(history({})));
    expect(tooHard(STANDARD.find('walk-easy')!, { medical_flag: true })).toBe(false);
  });

  it('counts the same training days as Today and Progress', () => {
    const walks = [1, 2, 3].map((n) => set('walk-easy', addDays(TODAY, -n), { metres: 3000, seconds: 2100 }));
    expect(trainedDays(walks, STANDARD)).toEqual([]);
    expect(decide(history({ sets: walks })).kind).toBe('train');
    // The walk before a workout is not one of its sets.
    const both = [set('walk-easy', TODAY, { metres: 3000, seconds: 2100 }), set('push-2', TODAY, { reps: 12 })];
    expect(trainedDays(both, STANDARD)).toEqual([TODAY]);
    expect(decide(history({ sets: both })).facts[0]!.text).toBe('1 set recorded today');
  });

  it('knows that walking takes longer and cycling is quicker than running', () => {
    const minutes = (step_id: string, amount: number) => itemMinutes({ step_id, sets: 1, amount, rest: 0 }, STANDARD);
    expect(minutes('walk-easy', 3000)).toBeCloseTo(36, 0);
    expect(minutes('ride-easy', 10000)).toBeCloseTo(40, 0);
    expect(minutes('run-easy', 3000)).toBeCloseTo(21, 0);
    const kcal = (step_id: string, amount: number) => planKcal([{ step_id, sets: 1, amount, rest: 0 }], 70, STANDARD)!;
    expect(kcal('walk-easy', 3000)).toBeLessThan(kcal('run-easy', 3000));
    expect(kcal('ride-easy', 10000)).toBeLessThan(300);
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
    expect(sessionReview(session('2026-03-01'), first, STANDARD)).toEqual([{ id: 'pull-2', title: 'Pull-up', detail: '1 set, best 4 reps. Your first record here', record: false, first: true }]);
    expect(sessionReview(session('2026-03-04'), next, STANDARD)).toEqual([{ id: 'pull-2', title: 'Pull-up', detail: 'New best: 7 reps, up from 4', record: true, first: false }]);
    expect(sessionReview(session('2026-03-01'), next, STANDARD)[0]!.record).toBe(false);
  });
});

describe('what to practise', () => {
  it('names what has been left alone for two weeks, longest first', () => {
    const h = history({ sets: [set('push-2', '2026-02-01', { reps: 10 }), set('pull-2', '2026-02-10', { reps: 4 }), set('core-1', TODAY, { seconds: 30 })] });
    expect(neglected(h).map((n) => n.ladder)).toEqual(['push', 'pull']);
    expect(neglected(h)[0]!.days).toBe(daysBetween('2026-02-01', TODAY));
    // What loads a painful place rests on purpose.
    expect(neglected({ ...h, profile: { ...h.profile, pain_areas: ['shoulder', 'elbow', 'wrist'] } })).toEqual([]);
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
    expect(sessionReview(session('2026-03-04'), [light, heavy], STANDARD)).toEqual([{ id: 'str-row', title: 'Bent-over row', detail: 'New best: 12.5 kg for 8 reps, up from 10 kg for 12 reps', record: true, first: false }]);
    expect(sessionReview(session('2026-03-04'), [heavy, { ...light, session_id: 'x' }, set('str-row', '2026-03-04', { reps: 20, weight_kg: 10 })], STANDARD)[0]!.detail).toContain('12.5 kg');
    // A heavier try that went wrong doesn't hide the good ones.
    expect(sessionReview(session('2026-03-01'), [light, set('str-row', '2026-03-01', { reps: 0, weight_kg: 20 })], STANDARD)[0]!.detail).toContain('10 kg for 12 reps');
  });
});

describe('how far to run', () => {
  const run = (day: string, metres: number, step_id = 'run-easy'): TrainingSet => ({ ...EMPTY_SET, id: `${day}${metres}`, session_id: day, position: 0, step_id, day, metres, seconds: metres * 0.36 });
  const legs: TrainingSet = { ...EMPTY_SET, id: 'legs', session_id: '2026-03-03', position: 0, step_id: 'legs-1', day: '2026-03-03', reps: 5 };
  /** Fast enough in the Body Check for the 10 km step. */
  const checked = (seconds = 320) => [{ id: 'c', day: '2026-02-01', finished_at: '2026-02-01T09:00:00.000Z', results: [{ test: 'run_1km' as const, value: seconds, pain: false }] }];
  const runner = (sets: TrainingSet[], more: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, library: buildLibrary(), today: '2026-03-04', checks: checked(), sets, profile: { ...SAVED_PROFILE, goals: ['running'], equipment: [], minutes_per_day: 90, days_per_week: 4 }, ...more });

  it('starts at three kilometres, however fast the first kilometre was', () => {
    for (const seconds of [250, 320, 400]) expect(runItem(runner([], { checks: checked(seconds) }))).toMatchObject({ step_id: 'run-easy', amount: 3000 });
  });

  it('adds about a kilometre a week, not one with every run', () => {
    expect(nextRun(runner([run('2026-02-24', 4000)])).metres).toBe(5000);
    expect(nextRun(runner([run('2026-02-24', 4000), run('2026-03-01', 5000), run('2026-03-03', 5000)])).metres).toBe(5000);
    expect(nextRun(runner([run('2026-02-20', 16000)])).metres).toBe(17500);
  });

  it('starts small again after a long break', () => {
    expect(nextRun(runner([run('2025-10-01', 19000)]))).toEqual({ metres: 3000, longest: null });
  });

  it('keeps to the time you have, and says what the next goal is', () => {
    const h = runner([run('2026-02-24', 9000), legs], { profile: { ...SAVED_PROFILE, goals: ['running'], equipment: [], minutes_per_day: 30, days_per_week: 4 } });
    const advice = decide(h);
    expect(advice.focus).toBe('engine');
    expect(advice.plan[0]).toMatchObject({ step_id: 'run-easy', amount: 3500 });
    expect(advice.minutes).toBeLessThanOrEqual(30);
    expect(advice.message).toBe('Run 3.5 km today, at a pace where you can still talk. Your longest run in the last six weeks is 9 km. Your next goal is 10 km.');
  });

  it('plans the step itself once you are ready for it', () => {
    expect(runItem(runner([run('2026-02-20', 9500)]))).toMatchObject({ step_id: 'engine-3', amount: 10000 });
  });

  it('never asks for a half marathon again and again', () => {
    const h = runner([run('2026-02-20', 21100, 'engine-5'), legs]);
    expect(decide(h).focus).toBe('engine');
    expect(allProgress(h).engine.complete).toBe(true);
    expect(runItem(h)).toMatchObject({ step_id: 'run-easy', amount: 10000 });
    expect(decide(h).message).not.toMatch(/match it|run 21/i);
  });

  it('gives the same careful distance on the exercise page and in ready workouts', () => {
    const h = runner([run('2026-02-24', 4000)]);
    expect(targetFor(h.library.find('engine-5')!, h)).toBe(5000);
    expect(targetFor(h.library.find('run-easy')!, h)).toBe(3000);
    for (const def of WORKOUTS) for (const item of buildWorkout(def, h).plan) if (h.library.find(item.step_id)!.category === 'running') expect(item.amount).toBeLessThanOrEqual(5000);
  });

  it('makes a run shorter after a bad night, and says exactly that', () => {
    const advice = decide(runner([run('2026-02-24', 7000), legs], { nights: [{ day: '2026-03-04', bed_time: '02:00', wake_time: '06:00', quality: 1 }] }));
    expect(advice.plan[0]).toMatchObject({ step_id: 'run-easy', amount: 6000 });
    expect(advice.reasons.join(' ')).toContain('I made today shorter');
  });

  it('writes both distances of a new best the same way', () => {
    const sets = [run('2026-03-01', 5000), run('2026-03-04', 5200)];
    const [session] = [{ id: '2026-03-04', day: '2026-03-04' }] as Session[];
    expect(sessionReview(session!, sets, buildLibrary())[0]!.detail).toBe('New best: 5.2 km, up from 5 km');
  });
});

describe('pain and health', () => {
  const hurting = (test: string): BodyCheck => ({ id: test, day: '2026-03-01', finished_at: '2026-03-01T09:00:00.000Z', results: [{ test, value: null, pain: true }] as BodyCheck['results'] });
  const skipped = (test: string): BodyCheck => ({ id: 'later', day: '2026-03-03', finished_at: '2026-03-03T09:00:00.000Z', results: [{ test, value: null, pain: false }] as BodyCheck['results'] });
  const well = (test: string, value: number): BodyCheck => ({ ...skipped(test), results: [{ test, value, pain: false }] as BodyCheck['results'] });
  const person = (more: Partial<History>): History => ({ ...EMPTY_HISTORY, library: buildLibrary(), today: '2026-03-04', ...more });
  const leftOut = (h: History, id: string) => !!sorePlaces(h).why(h.library.find(id)!);

  it('leaves out other exercises that work what hurt in a test', () => {
    const push = person({ checks: [hurting('push_ups')] });
    for (const id of ['push-1', 'cal-burpee', 'cal-climber', 'handstand-1']) expect([id, leftOut(push, id)]).toEqual([id, true]);
    expect(leftOut(push, 'legs-1')).toBe(false);
    expect(leftOut(person({ checks: [hurting('balance_left')] }), 'run-easy')).toBe(true);
    expect(leftOut(person({ checks: [hurting('overhead_squat')] }), 'engine-2')).toBe(true);
  });

  it('doesn’t take a skipped test as "it no longer hurts", or as a lower level', () => {
    expect(leftOut(person({ checks: [skipped('push_ups'), hurting('push_ups')] }), 'push-1')).toBe(true);
    expect(leftOut(person({ checks: [well('push_ups', 12), hurting('push_ups')] }), 'push-1')).toBe(false);
    expect(allProgress(person({ checks: [skipped('push_ups'), well('push_ups', 22)] })).push.current).toBe(2);
  });

  it('leaves out running and squats for a hip, a knee or an ankle', () => {
    for (const [part, ids] of [['hip', ['run-easy', 'engine-2']], ['knee', ['mobility-4', 'run-tempo']], ['ankle', ['cal-burpee', 'run-easy']]] as const) {
      const h = person({ profile: { ...SAVED_PROFILE, pain_areas: [part] } });
      for (const id of ids) expect([part, id, leftOut(h, id)]).toEqual([part, id, true]);
    }
  });

  it('keeps everything light with a health condition', () => {
    const h = person({ profile: { ...SAVED_PROFILE, medical_flag: true, minutes_per_day: 60 }, checks: [{ ...well('plank', 200), results: [{ test: 'plank', value: 200, pain: false }, { test: 'push_ups', value: 30, pain: false }] }], nights: [{ day: '2026-03-04', bed_time: '22:00', wake_time: '06:30', quality: 4 }] });
    const advice = decide(h);
    for (const item of [...advice.plan, ...WORKOUTS.flatMap((w) => buildWorkout(w, h).plan)]) {
      const step = h.library.find(item.step_id)!;
      expect([step.id, tooHard(step, h.profile)]).toEqual([step.id, false]);
    }
    expect(advice.reasons.join(' ')).not.toMatch(/record/);
    expect(reply('how did I sleep', h, new Date('2026-03-04T09:00:00')).body).not.toMatch(/record/);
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
