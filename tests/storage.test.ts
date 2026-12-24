import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { STANDARD } from '@/content/library';
import { migrate } from '@/db/schema';
import { bestOf, qualifyingDays } from '@/domain/evidence';
import { challengeState } from '@/domain/rewards';
import { currentPlan, planState } from '@/domain/runPlan';
import { currentShoe, goalOn, runsOf, shoeMetres } from '@/domain/running';
import { sessionMinutes, sessionReview } from '@/domain/today';

import { EMPTY_SET, openTestDb, PROFILE } from './support/db';

const plan = [{ step_id: 'push-2', sets: 3, amount: 12, rest: 90 }];

describe('storage on the phone', () => {
  it('keeps everything after the app is closed and opened again', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const first = await openTestDb(file);
    await first.repo.saveProfile(PROFILE);
    await first.repo.saveBodyCheck([{ test: 'push_ups', value: 12, pain: false }, { test: 'plank', value: null, pain: true }]);
    const id = await first.repo.startSession('Push', plan);
    await first.repo.addSet({ ...EMPTY_SET, session_id: id, step_id: 'push-2', position: 0, reps: 12 });
    first.close(); // closed in the middle of a session

    const again = await openTestDb(file);
    expect(await again.repo.profile()).toMatchObject({ name: 'Asha', equipment: ['bar'], medical_flag: false, food_budget_inr: 200 });
    expect((await again.repo.bodyChecks())[0]!.results).toEqual(expect.arrayContaining([{ test: 'push_ups', value: 12, pain: false }, { test: 'plank', value: null, pain: true }]));
    expect(await again.repo.openSession()).toMatchObject({ id, plan });
    expect(await again.repo.sets(id)).toHaveLength(1);
    expect(await again.repo.sessions()).toEqual([]); // not finished yet
    await again.repo.finishSession(id, null);
    expect(await again.repo.openSession()).toBeNull();
    expect(await again.repo.sessions()).toHaveLength(1);
    again.close();
    rmSync(dir, { recursive: true });
  });

  it('edits one profile and never makes a second', async () => {
    const { repo, db } = await openTestDb();
    await repo.saveProfile(PROFILE);
    await repo.saveProfile({ days_per_week: 5, skill_names: { katana: 'Moon spin' } });
    expect(await repo.profile()).toMatchObject({ name: 'Asha', days_per_week: 5, skill_names: { katana: 'Moon spin' } });
    expect(await db.all('SELECT id FROM profiles')).toHaveLength(1);
  });

  it('books a late-night session on the day it started', async () => {
    const { repo, clock } = await openTestDb();
    clock.now = new Date('2026-03-04T23:50:00');
    const id = await repo.startSession('Late', plan);
    clock.now = new Date('2026-03-05T00:10:00');
    await repo.addSet({ ...EMPTY_SET, session_id: id, step_id: 'push-2', position: 0, reps: 12 });
    expect((await repo.sets())[0]!.day).toBe('2026-03-04');
  });

  it('ends a forgotten session at its last saved set, but not one that crosses midnight', async () => {
    const { repo, clock } = await openTestDb();
    clock.now = new Date('2026-03-04T23:50:00');
    const id = await repo.startSession('Late', plan);
    clock.now = new Date('2026-03-04T23:58:00');
    await repo.addSet({ ...EMPTY_SET, session_id: id, step_id: 'push-2', position: 0, reps: 12 });
    clock.now = new Date('2026-03-05T00:10:00');
    await repo.closeOldSessions();
    expect(await repo.openSession()).toMatchObject({ id });
    clock.now = new Date('2026-03-05T09:00:00');
    await repo.closeOldSessions();
    expect(await repo.openSession()).toBeNull();
    expect(await repo.sessions()).toMatchObject([{ id, finished_at: new Date('2026-03-04T23:58:00').toISOString() }]);
  });

  it('removes a forgotten session without sets', async () => {
    const { repo, clock } = await openTestDb();
    const id = await repo.startSession('Empty', plan);
    clock.now = new Date('2026-03-05T09:00:00');
    await repo.closeOldSessions();
    expect(await repo.session(id)).toBeNull();
  });

  it('deletes a session with its sets', async () => {
    const { repo } = await openTestDb();
    const id = await repo.startSession('Push', plan);
    await repo.addSet({ ...EMPTY_SET, session_id: id, step_id: 'push-2', position: 0, reps: 30 });
    await repo.finishSession(id, 'right');
    await repo.deleteSession(id);
    expect([await repo.sessions(), await repo.sets(), await repo.session(id)]).toEqual([[], [], null]);
  });

  it('adds up water for the day and takes back the last drink', async () => {
    const { repo, clock } = await openTestDb();
    await repo.addWater(250);
    clock.now = new Date(clock.now.getTime() + 1000);
    await repo.addWater(500);
    await repo.undoWater();
    expect(await repo.water('2026-03-04')).toBe(250);
    expect(await repo.water('2026-03-05')).toBe(0);
  });

  it('exports live data only, and wipes everything', async () => {
    const { repo, db } = await openTestDb();
    await repo.saveProfile(PROFILE);
    await repo.addWater(250);
    await repo.undoWater();
    const data = await repo.exportAll() as unknown as Record<string, unknown[]>;
    expect(data.profiles).toHaveLength(1);
    expect(data.water_logs).toEqual([]);
    expect(JSON.stringify(data)).not.toContain('dirty');
    await repo.wipe();
    expect(await repo.profile()).toBeNull();
    expect(await db.all('SELECT * FROM water_logs')).toEqual([]);
  });

  it('keeps writes made during a failing transaction', async () => {
    const { db, repo } = await openTestDb();
    const failing = db.transaction(async (tx) => { await tx.run("INSERT INTO settings (key, value) VALUES ('a', '1')"); throw new Error('stop'); });
    const water = repo.addWater(250);
    await expect(failing).rejects.toThrow('stop');
    await water;
    expect(await repo.water('2026-03-04')).toBe(250);
    expect(await db.all('SELECT * FROM settings')).toEqual([]);
  });
});

describe('correcting the past', () => {
  const reps = (n: number) => ({ ...EMPTY_SET, step_id: 'push-2', reps: n });
  const best = async (repo: Awaited<ReturnType<typeof openTestDb>>['repo']) => bestOf(STANDARD.find('push-2')!, await repo.sets());

  it('logs a past workout on its own day and length', async () => {
    const { repo } = await openTestDb();
    const id = await repo.saveSession(null, { title: 'Park', day: '2026-02-27', minutes: 40, sets: [reps(12), reps(10)] });
    const session = (await repo.session(id))!;
    const sets = await repo.sets(id);
    expect(session).toMatchObject({ title: 'Park', day: '2026-02-27', plan: [] });
    expect(sets.map((s) => [s.day, s.position, s.reps])).toEqual([['2026-02-27', 0, 12], ['2026-02-27', 1, 10]]);
    expect(sessionMinutes(session, sets)).toBe(40);
    expect(await repo.openSession()).toBeNull();
  });

  it('works out records again after a set is corrected, removed, or its session deleted', async () => {
    const { repo } = await openTestDb();
    const old = await repo.saveSession(null, { title: 'A', day: '2026-02-20', minutes: 20, sets: [reps(12)] });
    const typo = await repo.saveSession(null, { title: 'B', day: '2026-02-27', minutes: 20, sets: [reps(150), reps(14)] });
    expect(await best(repo)).toMatchObject({ amount: 150, day: '2026-02-27' });

    const [wrong, right] = await repo.sets(typo);
    await repo.saveSession(typo, { title: 'B', day: '2026-02-27', minutes: 20, sets: [{ ...wrong!, reps: 15 }, right!] });
    expect(await best(repo)).toMatchObject({ amount: 15 });
    expect(sessionReview((await repo.session(typo))!, await repo.sets(), STANDARD)[0]).toMatchObject({ record: true, detail: 'New best: 15 reps, up from 12' });

    await repo.saveSession(typo, { title: 'B', day: '2026-02-27', minutes: 20, sets: [right!] });
    expect(await best(repo)).toMatchObject({ amount: 14 });
    expect(await repo.sets(typo)).toHaveLength(1);

    await repo.deleteSession(typo);
    expect(await best(repo)).toMatchObject({ amount: 12, day: '2026-02-20' });
    await repo.deleteSession(old);
    expect(await best(repo)).toBeNull();
  });

  it('moves the evidence when the day of a session changes', async () => {
    const { repo } = await openTestDb();
    const step = STANDARD.find('push-2')!;
    const good = Array(step.rule.sets).fill(reps(step.rule.amount));
    await repo.saveSession(null, { title: 'A', day: '2026-02-20', minutes: 20, sets: good });
    const id = await repo.saveSession(null, { title: 'B', day: '2026-02-20', minutes: 20, sets: good });
    expect(qualifyingDays(step, await repo.sets())).toEqual(['2026-02-20']);
    await repo.saveSession(id, { title: 'B', day: '2026-02-21', minutes: 20, sets: await repo.sets(id) });
    expect(qualifyingDays(step, await repo.sets())).toEqual(['2026-02-20', '2026-02-21']);
    expect(await repo.session(id)).toMatchObject({ day: '2026-02-21' });
  });

  it('uploads only the sets that changed', async () => {
    const { repo, db } = await openTestDb();
    const id = await repo.saveSession(null, { title: 'A', day: '2026-02-20', minutes: 20, sets: [reps(10), reps(11)] });
    await db.run('UPDATE training_sets SET dirty = 0');
    const [first, second] = await repo.sets(id);
    await repo.saveSession(id, { title: 'A', day: '2026-02-20', minutes: 20, sets: [first!, { ...second!, reps: 12 }] });
    expect(await db.all('SELECT id FROM training_sets WHERE dirty = 1')).toEqual([{ id: second!.id }]);
  });

  it('refuses to edit a session that was deleted meanwhile', async () => {
    const { repo } = await openTestDb();
    const id = await repo.saveSession(null, { title: 'A', day: '2026-02-20', minutes: 20, sets: [reps(10)] });
    await repo.deleteSession(id);
    await expect(repo.saveSession(id, { title: 'A', day: '2026-02-20', minutes: 20, sets: [reps(10)] })).rejects.toThrow('deleted');
  });
});

describe('own exercises, workouts and notes', () => {
  const own = { title: 'Varial kickflip', category: 'skating' as const, measure: 'attempts' as const, level: 3 as const, rule: { sets: 1, tries: 10, amount: 4, days: 3 }, is_skill: true, per_side: false, weighted: false, loads: ['ankle' as const], how: 'Scoop' };

  it('keeps a removed exercise for old sessions, and in the export', async () => {
    const { repo } = await openTestDb();
    const id = await repo.saveExercise(null, own);
    await repo.saveExercise(id, { ...own, title: 'Varial flip' });
    await repo.deleteExercise(id);
    expect(await repo.ownExercises()).toMatchObject([{ id, title: 'Varial flip', is_skill: true, loads: ['ankle'], deleted_at: expect.any(String) }]);
    expect((await repo.exportAll() as unknown as Record<string, unknown[]>).exercises).toHaveLength(1);
  });

  it('keeps one target per skill and can go back to the standard', async () => {
    const { repo } = await openTestDb();
    await repo.saveSkillGoal('katana-1', { sets: 1, amount: 5, days: 2 });
    await repo.saveSkillGoal('katana-1', { sets: 1, amount: 8, days: 2, mastered: 9 });
    expect(await repo.skillGoals()).toMatchObject([{ step_id: 'katana-1', rule: { amount: 8, mastered: 9 } }]);
    await repo.saveSkillGoal('katana-1', null);
    expect(await repo.skillGoals()).toEqual([]);
  });

  it('saves, changes and deletes workouts and notes', async () => {
    const { repo } = await openTestDb();
    const workout = await repo.saveWorkout(null, { title: 'Morning', plan });
    await repo.saveWorkout(workout, { title: 'Evening', plan });
    expect(await repo.workouts()).toMatchObject([{ id: workout, title: 'Evening', plan }]);
    await repo.deleteWorkout(workout);
    expect(await repo.workouts()).toEqual([]);
    const note = await repo.saveNote(null, 'push-2', 'Elbows in');
    await repo.saveNote(note, 'push-2', 'Elbows closer');
    expect(await repo.notes('push-2')).toMatchObject([{ body: 'Elbows closer', day: '2026-03-04' }]);
    await repo.deleteNote(note);
    expect(await repo.notes('push-2')).toEqual([]);
  });

  it('keeps videos out of the export and forgets them on a wipe', async () => {
    const { repo } = await openTestDb();
    await repo.addVideo('v1', 'katana-1', 'v1.mp4');
    expect(await repo.videos('katana-1')).toMatchObject([{ id: 'v1', file: 'v1.mp4', day: '2026-03-04' }]);
    expect(JSON.stringify(await repo.exportAll())).not.toContain('v1.mp4');
    await repo.wipe();
    expect(await repo.videos()).toEqual([]);
  });
});

describe('running', () => {
  const run = async ({ repo }: Awaited<ReturnType<typeof openTestDb>>, metres: number) => {
    const id = await repo.startSession('Easy run', [{ step_id: 'run-easy', sets: 1, amount: metres, rest: 0 }]);
    await repo.addSet({ ...EMPTY_SET, session_id: id, step_id: 'run-easy', position: 0, metres });
    await repo.finishSession(id, 'right');
    return id;
  };

  it('starts one plan at a time, from the day it was chosen', async () => {
    const { repo, clock } = await openTestDb(); // Wednesday 4 March
    await repo.startRunPlan('5k', [1, 3, 6], 6);
    clock.now = new Date('2026-03-06T09:00:00');
    await repo.startRunPlan('10k', [1, 5], 5);
    const { plans } = await repo.running();
    expect(plans).toMatchObject([
      { race: '10k', started_on: '2026-03-06', ended_on: null, schedule: [{ from: '2026-03-06', days: [1, 5], long: 5 }] },
      { race: '5k', started_on: '2026-03-04', ended_on: '2026-03-06' },
    ]);
    await repo.endRunPlan();
    expect(currentPlan((await repo.running()).plans)).toBeNull();
  });

  it('can start a plan tomorrow, when today’s run belongs to the one before', async () => {
    const { repo } = await openTestDb();
    await repo.startRunPlan('10k', [1, 3, 6], 6, '2026-03-05');
    expect((await repo.running()).plans[0]).toMatchObject({ started_on: '2026-03-05', schedule: [{ from: '2026-03-05', days: [1, 3, 6], long: 6 }] });
  });

  it('keeps the old running days for earlier weeks', async () => {
    const { repo, clock } = await openTestDb();
    await repo.startRunPlan('10k', [1, 3, 6], 6);
    const id = (await repo.running()).plans[0]!.id;
    clock.now = new Date('2026-03-18T09:00:00');
    await repo.changeRunDays(id, [2, 5], 5);
    clock.now = new Date('2026-03-20T09:00:00'); // changed again in the same week
    await repo.changeRunDays(id, [0, 2, 4], 4);
    // This week keeps the Tuesday that already passed. The chosen days begin on Monday.
    expect((await repo.running()).plans[0]!.schedule).toEqual([{ from: '2026-03-04', days: [1, 3, 6], long: 6 }, { from: '2026-03-20', days: [1, 4], long: 4 }, { from: '2026-03-23', days: [0, 2, 4], long: 4 }]);
  });

  it('changes this week’s goal and leaves earlier weeks alone', async () => {
    const { repo, clock, db } = await openTestDb();
    await repo.saveWeeklyGoal(10_000);
    await repo.saveWeeklyGoal(12_000);
    expect(await db.all('SELECT id FROM distance_goals')).toHaveLength(1);
    clock.now = new Date('2026-03-15T23:59:00'); // Sunday, still the week of 9 March
    await repo.saveWeeklyGoal(15_000);
    const { goals } = await repo.running();
    expect(['2026-03-04', '2026-03-08', '2026-03-09', '2026-04-01'].map((d) => goalOn(goals, d))).toEqual([12_000, 12_000, 15_000, 15_000]);
    await repo.saveWeeklyGoal(0);
    expect(goalOn((await repo.running()).goals, '2026-03-15')).toBeNull();
  });

  it('counts a run over the end of a month for the month it started in', async () => {
    const phone = await openTestDb();
    phone.clock.now = new Date('2026-03-31T23:50:00');
    await phone.repo.saveChallenge('distance', 6000);
    const id = await phone.repo.startSession('Easy run', []);
    phone.clock.now = new Date('2026-04-01T00:20:00');
    await phone.repo.addSet({ ...EMPTY_SET, session_id: id, step_id: 'run-easy', position: 0, metres: 6000 });
    const { challenges } = await phone.repo.running();
    const runs = runsOf(await phone.repo.sets(), STANDARD);
    expect(challenges).toMatchObject([{ month: '2026-03-01', kind: 'distance' }]);
    expect(challengeState(challenges[0]!, runs, '2026-04-01')).toMatchObject({ status: 'done', doneOn: '2026-03-31' });
    // April starts with nothing.
    expect(challengeState({ ...challenges[0]!, month: '2026-04-01' }, runs, '2026-04-01')).toMatchObject({ done: 0, status: 'active' });
  });

  it('keeps one challenge of each kind in a month', async () => {
    const { repo } = await openTestDb();
    await repo.saveChallenge('distance', 30_000);
    await repo.saveChallenge('distance', 40_000);
    await repo.saveChallenge('runs', 9);
    const { challenges } = await repo.running();
    expect(challenges.map((c) => [c.kind, c.target])).toEqual([['distance', 40_000], ['runs', 9]]);
    await repo.deleteChallenge(challenges[0]!.id);
    expect((await repo.running()).challenges).toHaveLength(1);
  });

  it('puts every run on the pair in use, and lets you move it', async () => {
    const phone = await openTestDb();
    const { repo, clock } = phone;
    const before = await run(phone, 9000); // before there was a pair
    const red = await repo.saveShoe(null, { name: 'Red', start_metres: 100_000, limit_metres: 700_000 });
    await run(phone, 5000);
    clock.now = new Date('2026-03-05T09:00:00');
    const blue = await repo.saveShoe(null, { name: 'Blue', start_metres: 0, limit_metres: 600_000 });
    const third = await run(phone, 3000);
    const typed = await repo.saveSession(null, { title: 'Yesterday', day: '2026-03-04', minutes: 20, sets: [{ ...EMPTY_SET, step_id: 'run-easy', metres: 2000 }] });
    const total = async (id: string) => shoeMetres((await repo.running()).shoes.find((s) => s.id === id)!, await repo.sessions(), await repo.sets(), STANDARD);
    expect([await total(red), await total(blue)]).toEqual([105_000, 5000]);

    await repo.setSessionShoe(third, red);
    await repo.setSessionShoe(before, red);
    await repo.setSessionShoe(typed, null);
    expect([await total(red), await total(blue)]).toEqual([117_000, 0]);
    // Correcting a run keeps its pair.
    await repo.saveSession(third, { title: 'Easy run', day: '2026-03-05', minutes: 20, sets: [{ ...EMPTY_SET, step_id: 'run-easy', metres: 4000 }] });
    expect(await total(red)).toBe(118_000);
    await repo.deleteSession(before);
    expect(await total(red)).toBe(109_000);
  });

  it('goes back to the other pair when one is retired, and can bring it back', async () => {
    const { repo, clock } = await openTestDb();
    const red = await repo.saveShoe(null, { name: 'Red', start_metres: 0, limit_metres: 700_000 });
    clock.now = new Date('2026-03-05T09:00:00');
    const blue = await repo.saveShoe(null, { name: 'Blue', start_metres: 0, limit_metres: 700_000 });
    const current = async () => currentShoe((await repo.running()).shoes)?.id;
    expect(await current()).toBe(blue);
    clock.now = new Date('2026-03-06T09:00:00');
    await repo.retireShoe(blue);
    expect(await current()).toBe(red);
    await repo.wearShoe(blue);
    expect(await current()).toBe(blue);
    expect((await repo.running()).shoes.find((s) => s.id === blue)!.retired_on).toBeNull();
    await repo.deleteShoe(blue);
    expect((await repo.running()).shoes.map((s) => s.id)).toEqual([red]);
  });

  it('is part of the export and of the wipe', async () => {
    const { repo } = await openTestDb();
    await repo.startRunPlan('5k', [1, 6], 6);
    await repo.saveWeeklyGoal(10_000);
    await repo.saveChallenge('runs', 8);
    await repo.saveShoe(null, { name: 'Red', start_metres: 0, limit_metres: 700_000 });
    const data = await repo.exportAll() as unknown as Record<string, unknown[]>;
    expect(['run_plans', 'distance_goals', 'run_challenges', 'shoes'].map((t) => data[t]!.length)).toEqual([1, 1, 1, 1]);
    await repo.wipe();
    expect(await repo.running()).toEqual({ plans: [], goals: [], challenges: [], shoes: [] });
  });

  it('adds the new tables to a phone that already has data', async () => {
    const phone = await openTestDb();
    await run(phone, 5000);
    // Back to how the last version left it.
    await phone.db.exec('DROP TABLE shoes; DROP TABLE run_plans; DROP TABLE distance_goals; DROP TABLE run_challenges; ALTER TABLE training_sessions DROP COLUMN shoe_id; PRAGMA user_version = 2');
    await migrate(phone.db);
    expect(await phone.repo.sessions()).toMatchObject([{ title: 'Easy run', shoe_id: null }]);
    await phone.repo.startRunPlan('10k', [1, 3, 6], 6);
    const { plans } = await phone.repo.running();
    expect(planState(plans[0]!, runsOf(await phone.repo.sets(), STANDARD), '2026-03-04').runs.some((r) => r.doneOn === '2026-03-04')).toBe(true);
  });
});
