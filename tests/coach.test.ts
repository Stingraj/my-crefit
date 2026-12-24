import { buildLibrary, STANDARD } from '@/content/library';
import { findStep } from '@/content/path';
import type { Profile, Session, TrainingSet } from '@/db/repo';
import { TESTS, type TestId } from '@/domain/bodyCheck';
import { addDays, daysBetween } from '@/domain/dates';
import { decide, followTime, neglected, nextPractice, sessionMinutes, sessionReview, type History } from '@/domain/today';

import { EMPTY_SET, PROFILE } from './support/db';

const TODAY = '2026-03-06'; // a Friday
const profile: Profile = { id: 'p', updated_at: '', water_target_ml: 2500, skill_names: {}, ...PROFILE };
const check = (values: Partial<Record<TestId, number>>, pain: TestId[] = [], day = '2026-03-01') =>
  ({ id: 'c', day, finished_at: `${day}T09:00:00.000Z`, results: TESTS.map((t) => ({ test: t.id, value: values[t.id] ?? null, pain: pain.includes(t.id) })) });
const FIT = { overhead_squat: 1, overhead_reach: 1, forward_fold: 1, balance_left: 40, balance_right: 40, plank: 45, push_ups: 22, dead_hang: 20, pull_ups: 0, run_1km: 400, skills: 0 };
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `${step_id}${day}${Math.random()}`, session_id: day, position: 0, step_id, day, ...values });
const history = (h: Partial<History>): History => ({ profile, checks: [check(FIT)], sessions: [], sets: [], outings: [], library: STANDARD, today: TODAY, ...h });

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

  it('lets the length of a session follow a corrected time', () => {
    const minutes = (n: number) => ({ seconds: n * 60 });
    expect(followTime({ minutes: 60, sets: [minutes(60)] }, [minutes(30)])).toBe(30);
    expect(followTime({ minutes: 30, sets: [minutes(30)] }, [minutes(60)])).toBe(60);
    // A workout with a run in it only loses what was taken off the run.
    expect(followTime({ minutes: 45, sets: [minutes(20), { seconds: null }] }, [minutes(10), { seconds: null }])).toBe(35);
    expect(followTime({ minutes: 45, sets: [minutes(20), { seconds: null }] }, [{ seconds: null }])).toBe(25);
    expect(followTime({ minutes: 45, sets: [{ seconds: null }] }, [{ seconds: null }, { seconds: null }])).toBe(45);
    expect(followTime({ minutes: 1, sets: [{ seconds: 20 }] }, [{ seconds: 10 }])).toBe(1);
    // Typed in afterwards: a timed run takes its own time, anything else starts at half an hour.
    expect(followTime(null, [], false)).toBe(30);
    expect(followTime(null, [{ seconds: 1330 }], true)).toBe(22);
    expect(followTime(null, [{ seconds: null }], true)).toBe(30);
    expect(followTime(null, [{ seconds: 600 }, { seconds: null }], true)).toBe(30);
    expect(followTime(null, [{ seconds: 1330 }], false)).toBe(30);
    expect(followTime(null, [{ seconds: 3600 }, { seconds: null }], false)).toBe(60);
  });

  it('counts every run, whatever it was logged as', () => {
    const runner: Profile = { ...profile, goals: ['running'], minutes_per_day: 90, days_per_week: 6 };
    const easy = [set('run-easy', '2026-03-01', { metres: 6000, seconds: 2160 }), set('run-easy', '2026-02-26', { metres: 3200 })];
    const checks = [check({ ...FIT, overhead_squat: 3, overhead_reach: 2, forward_fold: 2, balance_left: 60, balance_right: 60, push_ups: 45, plank: 130, pull_ups: 12 })];
    const advice = decide(history({ profile: runner, checks, sets: easy }));
    expect(advice.focus).toBe('engine');
    expect(advice.message).toBe('5 km without stopping: 1 of 2 days done. One more good day and you move up.');
    expect(advice.facts.map((f) => f.text)).toContain('Longest run: 6 km');
    const short = decide(history({ profile: runner, checks, sets: easy.slice(1) }));
    expect(short.message).toBe('Your best towards 5 km is 3.2 km. Try the full distance today, at a pace you can hold.');
    const proven = decide(history({ profile: runner, checks, sets: [...easy, set('run-tempo', '2026-02-24', { metres: 5000 })] }));
    expect(proven.plan.map((p) => p.step_id)).not.toContain('engine-2');
    const today = decide(history({ profile: runner, checks, sets: [...easy, set('run-easy', TODAY, { metres: 4000 })] }));
    expect(today).toMatchObject({ kind: 'done' });
    expect(today.facts.map((f) => f.text)).toEqual(['1 set recorded today', '4 km in 1 run this week', 'Longest run: 6 km']);
  });

  it('lets running rest after the user’s own run', () => {
    const own = { id: 'own-run', title: 'Lake loop', category: 'running' as const, measure: 'distance' as const, level: 0 as const, rule: { sets: 1, amount: 4000, days: 3 }, is_skill: false, per_side: false, weighted: false, loads: [], how: '', deleted_at: null };
    const h = history({ profile: { ...profile, goals: ['running'], days_per_week: 6 }, library: buildLibrary([own]), sets: [set('own-run', '2026-03-05', { metres: 4000 })] });
    expect(decide(h).plan.some((p) => p.step_id.startsWith('engine'))).toBe(false);
    expect(neglected({ ...h, sets: [set('push-2', '2026-02-01', { reps: 10 }), set('engine-2', '2026-02-01', { metres: 5000 }), ...h.sets] }).map((x) => x.ladder)).toEqual(['push']);
  });

  it('reviews a session against earlier ones', () => {
    const session = (id: string): Session => ({ id, day: id, title: 'Pull', plan: [], started_at: `${id}T09:00:00Z`, finished_at: `${id}T09:30:00Z`, feeling: null });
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
});
