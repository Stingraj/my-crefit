import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { STANDARD } from '@/content/library';
import { ACTIVITY_SHARES, AUTO_PAUSE, COMBOS, DAILY_COACH, KITCHEN, migrate, OUTINGS, RUNNING } from '@/db/schema';
import { bestOf, qualifyingDays } from '@/domain/evidence';
import { challengeState as dayState } from '@/domain/challenge';
import { challengeState } from '@/domain/rewards';
import { currentPlan, planState } from '@/domain/runPlan';
import { currentShoe, goalOn, runsOf, shoeMetres } from '@/domain/running';
import { sessionMinutes, sessionReview } from '@/domain/today';

import { EMPTY_SET, openTestDb, PROFILE } from './support/db';

/** The app before combos had one of these versions, with and without food, friends, walks and challenges. */
const MIGRATED_BEFORE_COMBOS = [5, 6, 7, 8];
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

  it('opens a phone from the first version and keeps every row', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const old = await openTestDb(file, 1);
    const row = "'2026-03-01T09:00:00.000Z', '2026-03-01T09:00:00.000Z', NULL, 0";
    await old.db.exec(`
      INSERT INTO profiles (id, created_at, updated_at, deleted_at, dirty, name, days_per_week) VALUES ('p', ${row}, 'Asha', 4);
      INSERT INTO training_sessions (id, created_at, updated_at, deleted_at, dirty, day, title, started_at, finished_at) VALUES ('s', ${row}, '2026-03-01', 'Push', '2026-03-01T09:00:00.000Z', '2026-03-01T09:30:00.000Z');
      INSERT INTO training_sets (id, created_at, updated_at, deleted_at, dirty, session_id, step_id, position, day, reps) VALUES ('t', ${row}, 's', 'push-2', 0, '2026-03-01', 14);`);
    old.close();

    const { repo, close } = await openTestDb(file);
    expect(await repo.profile()).toMatchObject({ name: 'Asha', days_per_week: 4, coach_name: 'Mo', food_goal: 'maintain', height_cm: null, sleep_goal_min: 480, wake_time: '07:00' });
    expect(await repo.sessions()).toHaveLength(1);
    expect(await repo.sets()).toMatchObject([{ id: 't', reps: 14, weight_kg: null, rest_seconds: null }]);
    await repo.saveNight({ day: '2026-03-04', bed_time: '23:00', wake_time: '06:30', quality: 3 });
    expect(await repo.nights()).toHaveLength(1);
    close();
    rmSync(dir, { recursive: true });
  });

  it('opens a phone that already has the exercise library, and keeps its workouts and notes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const old = await openTestDb(file, 2);
    const row = "'2026-03-01T09:00:00.000Z', '2026-03-01T09:00:00.000Z', NULL, 0";
    await old.db.exec(`
      INSERT INTO workouts (id, created_at, updated_at, deleted_at, dirty, title, plan) VALUES ('w', ${row}, 'Legs at home', '[{"step_id":"cal-lunge","sets":3,"amount":10,"rest":90}]');
      INSERT INTO notes (id, created_at, updated_at, deleted_at, dirty, step_id, day, body) VALUES ('n', ${row}, 'str-row', '2026-03-01', 'Keep the back still');
      INSERT INTO training_sessions (id, created_at, updated_at, deleted_at, dirty, day, title, started_at, finished_at) VALUES ('s', ${row}, '2026-03-01', 'Pull', '2026-03-01T09:00:00.000Z', '2026-03-01T09:30:00.000Z');
      INSERT INTO training_sets (id, created_at, updated_at, deleted_at, dirty, session_id, step_id, position, day, reps, weight_kg, rest_seconds) VALUES ('t', ${row}, 's', 'str-row', 0, '2026-03-01', 8, 12.5, 70);`);
    old.close();

    const { repo, close } = await openTestDb(file);
    expect(await repo.workouts()).toMatchObject([{ title: 'Legs at home', plan: [{ step_id: 'cal-lunge' }] }]);
    expect(await repo.notes('str-row')).toMatchObject([{ body: 'Keep the back still' }]);
    expect(await repo.sets()).toMatchObject([{ reps: 8, weight_kg: 12.5, rest_seconds: 70 }]);
    await repo.saveWeight(70);
    expect(await repo.weights()).toHaveLength(1);
    close();
    rmSync(dir, { recursive: true });
  });

  // Two test apps used version 3 for different things. Both have to end up with everything.
  it.each([['runs', OUTINGS], ['the daily coach', DAILY_COACH]])('opens a phone whose third version only had %s', async (_, third) => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const old = await openTestDb(file, 2);
    await old.db.exec(third);
    const row = "'2026-03-01T09:00:00.000Z', '2026-03-01T09:00:00.000Z', NULL, 0";
    await old.db.exec(`
      PRAGMA user_version = 3;
      INSERT INTO profiles (id, created_at, updated_at, deleted_at, dirty, name) VALUES ('p', ${row}, 'Asha');
      INSERT INTO training_sessions (id, created_at, updated_at, deleted_at, dirty, day, title, started_at, finished_at) VALUES ('s', ${row}, '2026-03-01', 'Run', '2026-03-01T09:00:00.000Z', '2026-03-01T09:30:00.000Z');`);
    if (third === OUTINGS) await old.db.exec(`INSERT INTO outings (id, created_at, updated_at, deleted_at, dirty, session_id, kind, metres, seconds) VALUES ('o', ${row}, 's', 'run', 5000, 1500)`);
    else await old.db.exec(`INSERT INTO weight_logs (id, created_at, updated_at, deleted_at, dirty, day, kg) VALUES ('w', ${row}, '2026-03-01', 62)`);
    old.close();

    const fresh = await openTestDb();
    const { db, repo, close } = await openTestDb(file);
    const tables = 'SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name';
    expect(await db.all(tables)).toEqual(await fresh.db.all(tables));
    expect(await repo.profile()).toMatchObject({ name: 'Asha', coach_name: 'Mo' });
    expect(await repo.outings()).toHaveLength(third === OUTINGS ? 1 : 0);
    expect(await repo.weights()).toHaveLength(third === OUTINGS ? 0 : 1);
    expect(await repo.track()).toBeNull();
    fresh.close();
    close();
    rmSync(dir, { recursive: true });
  });

  it('gives a test phone with Friends the daily coach as well', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const old = await openTestDb(file, 2);
    await old.db.exec(`${OUTINGS} ${ACTIVITY_SHARES} PRAGMA user_version = 4;`);
    old.close();
    const { repo, close } = await openTestDb(file);
    await repo.saveWeight(70);
    expect(await repo.weights()).toHaveLength(1);
    expect(await repo.shareState('s')).toBe('private');
    close();
    rmSync(dir, { recursive: true });
  });

  // The test apps of walks, of the shopping list and of Friends each counted their own version after the same start.
  it.each([['walks and rides', 5, AUTO_PAUSE, 6], ['the shopping list', 5, KITCHEN, 6], ['Friends', 4, ACTIVITY_SHARES, 5], ['nothing extra', 5, '', 5], ['version 0.8.0 with', 7, '', 7], ['all but the kitchen and', 4, `${ACTIVITY_SHARES} ${RUNNING} ${AUTO_PAUSE}`, 7]])('gives a phone that had %s everything else as well', async (_, from, extra, version) => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const old = await openTestDb(file, from);
    await old.db.exec(`${extra}; PRAGMA user_version = ${version};`);
    await old.repo.saveWeight(62);
    old.close();
    const fresh = await openTestDb();
    const { db, repo, close } = await openTestDb(file);
    const tables = 'SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name';
    expect(await db.all(tables)).toEqual(await fresh.db.all(tables));
    expect(await repo.weights()).toHaveLength(1);
    expect(await repo.dayChallenges()).toEqual({ list: [], ticks: [] });
    fresh.close();
    close();
    rmSync(dir, { recursive: true });
  });

  it('keeps one entry for each night and each weighing', async () => {
    const { repo, db, clock } = await openTestDb();
    await repo.saveNight({ day: '2026-03-03', bed_time: '22:30', wake_time: '06:30', quality: 4 });
    await repo.saveNight({ day: '2026-03-04', bed_time: '23:00', wake_time: '06:30', quality: 3 });
    clock.now = new Date(clock.now.getTime() + 1000);
    await repo.saveNight({ day: '2026-03-04', bed_time: '00:30', wake_time: '07:00', quality: 2 });
    expect(await repo.nights()).toEqual([
      { day: '2026-03-04', bed_time: '00:30', wake_time: '07:00', quality: 2 }, { day: '2026-03-03', bed_time: '22:30', wake_time: '06:30', quality: 4 },
    ]);
    expect(await db.all('SELECT id FROM sleep_logs')).toHaveLength(2);
    await repo.deleteNight('2026-03-04');
    expect((await repo.nights()).map((n) => n.day)).toEqual(['2026-03-03']);
    await repo.saveWeight(70); await repo.saveWeight(69.5);
    expect(await repo.weights()).toMatchObject([{ day: '2026-03-04', kg: 69.5 }]);
  });

  it('keeps the nutrients of a meal with the meal', async () => {
    const { repo } = await openTestDb();
    const id = await repo.addMeal({ meal: 'lunch', food_id: 'dal-rice', name: 'Dal and rice', servings: 1.5, kcal: 630, protein: 21, carbs: 105, fat: 12 });
    await repo.addMeal({ day: '2026-03-03', meal: 'snack', food_id: null, name: 'Something', servings: 1, kcal: 100, protein: 0, carbs: 0, fat: 0 });
    expect(await repo.meals()).toMatchObject([{ day: '2026-03-03' }, { day: '2026-03-04', name: 'Dal and rice', servings: 1.5, kcal: 630 }]);
    await repo.deleteMeal(id);
    expect(await repo.meals()).toHaveLength(1);
  });

  it('keeps the chat in order, and clearing it removes the words too', async () => {
    const { repo, db, clock } = await openTestDb();
    await repo.addChat({ role: 'user', body: 'My knee hurts', card: null, source: 'rules' });
    clock.now = new Date(clock.now.getTime() + 1000);
    await repo.addChat({ role: 'coach', body: 'Rest it.', card: { kind: 'sleep' }, source: 'rules' });
    expect(await repo.chat()).toMatchObject([{ role: 'user', card: null }, { role: 'coach', card: { kind: 'sleep' } }]);
    await repo.clearChat();
    expect(await repo.chat()).toEqual([]);
    expect(JSON.stringify(await db.all('SELECT * FROM chat_messages'))).not.toContain('knee');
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

  it('counts every quick correction of a set, and stops at one', async () => {
    const { repo } = await openTestDb();
    const session = await repo.startSession('Push', plan);
    const reps = await repo.addSet({ ...EMPTY_SET, session_id: session, step_id: 'push-2', position: 0, reps: 12, weight_kg: 5, rest_seconds: 40 });
    await Promise.all([repo.correctSet(reps, { reps: 1 }), repo.correctSet(reps, { reps: 1 }), repo.correctSet(reps, { reps: 1 })]);
    expect((await repo.sets(session))[0]).toMatchObject({ reps: 15, seconds: null, weight_kg: 5, rest_seconds: 40 });
    const hold = await repo.addSet({ ...EMPTY_SET, session_id: session, step_id: 'core-1', position: 1, seconds: 2 });
    for (let i = 0; i < 4; i++) await repo.correctSet(hold, { seconds: -1 });
    expect((await repo.sets(session)).find((s) => s.id === hold)).toMatchObject({ seconds: 1, reps: null });
    await repo.deleteSet(reps);
    await repo.correctSet(reps, { reps: 1 }); // A tap that arrives after the set was removed.
    expect(await repo.sets(session)).toHaveLength(1);
  });

  it('keeps what the camera counted when the set is corrected, edited and exported', async () => {
    const { repo } = await openTestDb();
    const session = await repo.startSession('Push', plan);
    const id = await repo.addSet({ ...EMPTY_SET, session_id: session, step_id: 'push-2', position: 0, reps: 11, camera_count: 11 });
    await repo.correctSet(id, { reps: 1 });
    expect(await repo.sets(session)).toMatchObject([{ reps: 12, camera_count: 11 }]);
    await repo.saveSession(session, { title: 'Push', day: '2026-02-20', minutes: 20, sets: (await repo.sets(session)).map((s) => ({ ...s, reps: 13 })) });
    expect(await repo.sets(session)).toMatchObject([{ reps: 13, camera_count: 11 }]);
    expect((await repo.exportAll() as unknown as Record<string, unknown[]>).training_sets).toMatchObject([{ camera_count: 11 }]);
  });

  it('adds the camera’s count to a phone that already has training, and leaves the old sets alone', async () => {
    const { db, repo } = await openTestDb(':memory:', 9);
    await db.run("INSERT INTO training_sessions (id, created_at, updated_at, title, day, started_at, plan) VALUES ('s', '2026-01-01', '2026-01-01', 'Old', '2026-01-01', '2026-01-01', '[]')", []);
    await db.run("INSERT INTO training_sets (id, created_at, updated_at, session_id, step_id, position, day, reps) VALUES ('t', '2026-01-01', '2026-01-01', 's', 'push-2', 0, '2026-01-01', 9)", []);
    await migrate(db);
    expect(await repo.sets()).toMatchObject([{ id: 't', reps: 9, camera_count: null }]);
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

  it('counts a run recorded with GPS for the plan, the week and the shoes', async () => {
    const { repo, clock } = await openTestDb(); // Wednesday 4 March
    const shoe = await repo.saveShoe(null, { name: 'Blue', start_metres: 0, limit_metres: 700_000 });
    await repo.startRunPlan('10k', [2, 4, 6], 6);
    // From ten to midnight until 00:07, at 3 metres a second.
    const start = Date.parse('2026-03-04T23:50:00');
    clock.now = new Date(start);
    await repo.startTrack('run', 'run-easy');
    await repo.addFixes(Array.from({ length: 1021 }, (_, i) => ({ at: start + i * 1000, latitude: 17.385 + i * 0.000027, longitude: 78.4867, accuracy: 5, altitude: null, altitude_accuracy: null, speed: 3 })));
    clock.now = new Date(start + 1_020_000);
    const id = await repo.finishTrack('Easy run', false);
    expect(await repo.session(id)).toMatchObject({ day: '2026-03-04', shoe_id: shoe });
    const [sessions, sets, running] = [await repo.sessions(), await repo.sets(), await repo.running()];
    expect(shoeMetres(running.shoes[0]!, sessions, sets, STANDARD)).toBeGreaterThan(3000);
    expect(planState(running.plans[0]!, runsOf(sets, STANDARD), '2026-03-05').runs[0]!.doneOn).toBe('2026-03-04');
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

  it('keeps the long run where it is when it was done today and the days change', async () => {
    const { repo, clock } = await openTestDb();
    clock.now = new Date('2026-03-02T09:00:00');
    await repo.startRunPlan('10k', [1, 3, 6], 1);
    const id = (await repo.running()).plans[0]!.id;
    clock.now = new Date('2026-03-03T19:00:00');
    await repo.changeRunDays(id, [1, 3, 6], 6, true);
    expect((await repo.running()).plans[0]!.schedule.slice(-2)).toEqual([{ from: '2026-03-03', days: [1, 3, 6], long: 1 }, { from: '2026-03-09', days: [1, 3, 6], long: 6 }]);
  });

  it('puts no run on shoes that are newer than the run', async () => {
    const { repo } = await openTestDb(); // Wednesday 4 March
    const shoe = await repo.saveShoe(null, { name: 'Blue', start_metres: 0, limit_metres: 700_000 });
    const type = (day: string) => repo.saveSession(null, { title: 'Run', day, minutes: 40, sets: [{ ...EMPTY_SET, step_id: 'run-easy', metres: 6000 }] });
    expect((await repo.session(await type('2026-02-20')))!.shoe_id).toBeNull();
    expect((await repo.session(await type('2026-03-04')))!.shoe_id).toBe(shoe);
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
    // Yesterday's run was on the pair of yesterday.
    expect([await total(red), await total(blue)]).toEqual([107_000, 3000]);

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
    await phone.db.exec('DROP TABLE shoes; DROP TABLE run_plans; DROP TABLE distance_goals; DROP TABLE run_challenges; ALTER TABLE training_sessions DROP COLUMN shoe_id; ALTER TABLE tracks DROP COLUMN auto_pause; ALTER TABLE tracks DROP COLUMN spoken; PRAGMA user_version = 2');
    await migrate(phone.db);
    expect(await phone.repo.sessions()).toMatchObject([{ title: 'Easy run', shoe_id: null }]);
    await phone.repo.startRunPlan('10k', [1, 3, 6], 6);
    const { plans } = await phone.repo.running();
    expect(planState(plans[0]!, runsOf(await phone.repo.sets(), STANDARD), '2026-03-04').runs.some((r) => r.doneOn === '2026-03-04')).toBe(true);
  });

  it('goes on with a recording when the app is updated in the middle of it', async () => {
    const phone = await openTestDb();
    const id = await phone.repo.startTrack('run', 'run-easy');
    await phone.db.exec('ALTER TABLE tracks DROP COLUMN auto_pause; ALTER TABLE tracks DROP COLUMN spoken; PRAGMA user_version = 5');
    await migrate(phone.db);
    expect(await phone.repo.track()).toMatchObject({ id, kind: 'run', auto_pause: false, spoken: 0, stopped_at: null });
  });
});

describe('your kitchen', () => {
  const dal = { name: 'Family dal', serving: '1 bowl', slots: ['lunch' as const], portions: 4, kcal: null, protein: null, carbs: null, fat: null, price: null, recipe: [{ id: 'toor-dal', grams: 200 }] };

  it('opens a phone from before the kitchen and keeps its meals', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const old = await openTestDb(file, 4);
    await old.db.exec("INSERT INTO meal_logs (id, created_at, updated_at, dirty, day, meal, food_id, name, servings, kcal, protein, carbs, fat) VALUES ('m', '2026-03-01T09:00:00.000Z', '2026-03-01T09:00:00.000Z', 0, '2026-03-01', 'lunch', 'dal-rice', 'Dal and rice', 1, 420, 15, 73, 7);");
    old.close();
    const { repo, close } = await openTestDb(file);
    expect(await repo.meals()).toMatchObject([{ id: 'm', kcal: 420 }]); // The numbers it was logged with.
    expect(await repo.kitchen()).toEqual({ own: [], prices: [], plan: [], marks: [] });
    close();
    rmSync(dir, { recursive: true });
  });

  it('corrects a meal, and logs several at once', async () => {
    const { repo } = await openTestDb();
    const base = { food_id: null, servings: 1, kcal: 300, protein: 10, carbs: 40, fat: 8 };
    await repo.addMeals([{ ...base, day: '2026-03-04', meal: 'breakfast', name: 'Poha' }, { ...base, day: '2026-03-04', meal: 'breakfast', name: 'Banana' }]);
    const [poha] = await repo.meals();
    await repo.updateMeal(poha!.id, { servings: 2, kcal: 600, meal: 'lunch' });
    expect(await repo.meals()).toMatchObject([{ name: 'Poha', servings: 2, kcal: 600, meal: 'lunch', protein: 10 }, { name: 'Banana', kcal: 300 }]);
    expect(await repo.exportAll()).toMatchObject({ meal_logs: [{ name: 'Poha' }, { name: 'Banana' }], own_foods: [] });
  });

  it('saves, changes and deletes your own food, and takes it off the plan', async () => {
    const { repo } = await openTestDb();
    const id = await repo.saveOwnFood(null, dal);
    expect((await repo.kitchen()).own).toEqual([{ id, ...dal }]);
    await repo.saveOwnFood(id, { ...dal, portions: 2 });
    expect((await repo.kitchen()).own).toMatchObject([{ id, portions: 2 }]);
    await repo.addMeal({ meal: 'lunch', food_id: id, name: dal.name, servings: 1, kcal: 172, protein: 11, carbs: 31, fat: 1 });
    await repo.replacePlan([{ day: '2026-03-05', meal: 'lunch', food_id: id, servings: 1 }, { day: '2026-03-05', meal: 'dinner', food_id: 'dal-rice', servings: 1 }]);
    await repo.deleteOwnFood(id);
    const kitchen = await repo.kitchen();
    expect(kitchen.own).toEqual([]);
    expect(kitchen.plan).toMatchObject([{ food_id: 'dal-rice' }]);
    expect(await repo.meals()).toMatchObject([{ name: 'Family dal', kcal: 172 }]); // What you ate stays.
  });

  it('keeps one price for each ingredient', async () => {
    const { repo } = await openTestDb();
    await repo.savePrice('rice', { pack: 5000, price: 275 });
    await repo.savePrice('rice', { pack: 1000, price: 70 });
    await repo.savePrice('oil', { pack: 1000, price: 150 });
    expect((await repo.kitchen()).prices).toMatchObject([{ ingredient_id: 'rice', pack: 1000, price: 70 }, { ingredient_id: 'oil', price: 150 }]);
    await repo.savePrice('rice', null);
    expect((await repo.kitchen()).prices.map((p) => p.ingredient_id)).toEqual(['oil']);
  });

  it('starts a new list with a new plan, and remembers what is at home', async () => {
    const { repo } = await openTestDb();
    await repo.replacePlan([{ day: '2026-03-04', meal: 'lunch', food_id: 'dal-rice', servings: 1 }]);
    await repo.markShopping('rice', 'have');
    await repo.markShopping('onion', 'bought');
    await repo.markShopping('oil', 'bought');
    await repo.markShopping('oil', null);
    expect((await repo.kitchen()).marks).toEqual([{ ingredient_id: 'rice', state: 'have' }, { ingredient_id: 'onion', state: 'bought' }]);
    await repo.replacePlan([{ day: '2026-03-05', meal: 'dinner', food_id: 'poha', servings: 1.5 }]);
    const kitchen = await repo.kitchen();
    expect(kitchen.plan).toMatchObject([{ day: '2026-03-05', meal: 'dinner', food_id: 'poha', servings: 1.5 }]);
    expect(kitchen.marks).toEqual([{ ingredient_id: 'rice', state: 'have' }]);
    await repo.updatePlanned(kitchen.plan[0]!.id, { food_id: 'upma', servings: 1 });
    expect((await repo.kitchen()).plan).toMatchObject([{ food_id: 'upma', servings: 1 }]);
    await repo.deletePlanned(kitchen.plan[0]!.id);
    expect((await repo.kitchen()).plan).toEqual([]);
  });

  it('starts empty after everything is deleted', async () => {
    const { repo } = await openTestDb();
    await repo.saveOwnFood(null, dal);
    await repo.savePrice('rice', { pack: 1000, price: 70 });
    await repo.wipe();
    expect(await repo.kitchen()).toEqual({ own: [], prices: [], plan: [], marks: [] });
  });
});

describe('challenges over several days', () => {
  const values = { title: '30 days', days: 30, rule: 'carry' as const, tasks: [{ id: 'water', kind: 'water' as const, amount: 500 }, { id: 'read', kind: 'hand' as const, amount: 1, title: 'Read 10 pages' }], started_on: '2026-03-04' };

  it('saves a challenge, its ticks and what is undone again', async () => {
    const { repo, clock } = await openTestDb();
    const id = await repo.startDayChallenge(values);
    expect((await repo.dayChallenges()).list).toMatchObject([{ id, ...values, ended_on: null }]);
    await repo.tickTask(id, '2026-03-04', 'read', true);
    await repo.tickTask(id, '2026-03-04', 'read', true);
    expect((await repo.dayChallenges()).ticks).toHaveLength(1);
    await repo.addWater(500);
    clock.now = new Date('2026-03-05T09:00:00');
    const log = await repo.dayChallenges();
    const h = { sessions: [], sets: [], library: STANDARD, nights: [], meals: [], water: await repo.waterDays(), today: '2026-03-05' };
    expect(dayState(log.list[0]!, h, log.ticks)).toMatchObject({ number: 2, count: 1 });
    await repo.tickTask(id, '2026-03-04', 'read', false);
    expect((await repo.dayChallenges()).ticks).toEqual([]);
  });

  it('has one running challenge, keeps the old one, and stops or deletes it', async () => {
    const { repo, clock } = await openTestDb();
    const first = await repo.startDayChallenge(values);
    await repo.tickTask(first, '2026-03-04', 'read', true);
    clock.now = new Date('2026-03-06T09:00:00');
    const second = await repo.startDayChallenge({ ...values, title: 'Week', days: 7, started_on: '2026-03-06' });
    expect((await repo.dayChallenges()).list.map((c) => [c.id, c.ended_on])).toEqual([[first, '2026-03-06'], [second, null]]);
    await repo.stopDayChallenge(second);
    expect((await repo.dayChallenges()).list.map((c) => c.ended_on)).toEqual(['2026-03-06', '2026-03-06']);
    await repo.deleteDayChallenge(first);
    const { list, ticks } = await repo.dayChallenges();
    expect(list.map((c) => c.id)).toEqual([second]);
    expect(ticks).toEqual([]);
  });

  it('is part of the export and of the wipe', async () => {
    const { repo } = await openTestDb();
    await repo.saveProfile({ ...PROFILE, mo_wears: ['cap'] });
    await repo.tickTask(await repo.startDayChallenge(values), '2026-03-04', 'read', true);
    const data = await repo.exportAll() as unknown as Record<string, { mo_wears?: string[] }[]>;
    expect([data.day_challenges!.length, data.challenge_ticks!.length, data.profiles![0]!.mo_wears]).toEqual([1, 1, ['cap']]);
    await repo.wipe();
    expect(await repo.dayChallenges()).toEqual({ list: [], ticks: [] });
  });

  it('comes to a phone with version 0.7 without losing anything', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const old = await openTestDb(file, 5);
    const row = "'2026-03-01T09:00:00.000Z', '2026-03-01T09:00:00.000Z', NULL, 0";
    await old.db.exec(`
      INSERT INTO profiles (id, created_at, updated_at, deleted_at, dirty, name, coach_name) VALUES ('p', ${row}, 'Asha', 'Raja');
      INSERT INTO run_challenges (id, created_at, updated_at, deleted_at, dirty, month, kind, target) VALUES ('c', ${row}, '2026-03-01', 'runs', 8);`);
    old.close();
    const { repo, close } = await openTestDb(file);
    expect(await repo.profile()).toMatchObject({ name: 'Asha', coach_name: 'Raja', mo_wears: [] });
    expect((await repo.running()).challenges).toHaveLength(1);
    await repo.startDayChallenge(values);
    await repo.saveProfile({ mo_wears: ['cap', 'medal'] });
    expect((await repo.profile())!.mo_wears).toEqual(['cap', 'medal']);
    close();
    rmSync(dir, { recursive: true });
  });
});

describe('combos and official records', () => {
  const combo = { title: 'Skate, then squat', category: 'combos' as const, measure: 'attempts' as const, level: 1 as const, rule: { sets: 1, tries: 5, amount: 3, days: 3 }, is_skill: true, per_side: false, weighted: false, loads: [], how: '', parts: ['sk8-cruise', 'legs-1'], style: 'row' as const };
  const record = { title: 'Longest skate while juggling', scope: 'national' as const, organisation: 'Example Book', status: 'goal' as const, step_id: 'combo-skate-juggle', unit: 'seconds' as const, value: 120.5, lower_wins: false, beat: null, day: '2026-04-01', note: '', ready: [] };

  it('keeps the parts of a combo, and leaves other exercises without any', async () => {
    const { repo } = await openTestDb();
    const id = await repo.saveExercise(null, combo);
    const { parts: _parts, style: _style, ...plain } = combo;
    await repo.saveExercise(null, { ...plain, title: 'Plain', category: 'skating' });
    expect(await repo.ownExercises()).toMatchObject([{ id, parts: ['sk8-cruise', 'legs-1'], style: 'row' }, { title: 'Plain', parts: [], style: null }]);
  });

  it('saves, changes and removes an official record, and marks it for upload', async () => {
    const { repo, db } = await openTestDb();
    const id = await repo.saveOfficialRecord(null, record);
    expect(await repo.officialRecords()).toMatchObject([{ id, ...record }]);
    await db.run('UPDATE official_records SET dirty = 0', []);
    await repo.saveOfficialRecord(id, { status: 'held', value: 131, beat: 120.5, ready: ['video'] });
    expect(await repo.officialRecords()).toMatchObject([{ title: record.title, status: 'held', value: 131, beat: 120.5, ready: ['video'], lower_wins: false }]);
    expect(await db.all('SELECT dirty FROM official_records', [])).toEqual([{ dirty: 1 }]);
    await repo.deleteOfficialRecord(id);
    expect(await repo.officialRecords()).toEqual([]);
  });

  it('are in the export and gone after a wipe', async () => {
    const { repo, db } = await openTestDb();
    await repo.saveOfficialRecord(null, record);
    expect((await repo.exportAll() as unknown as Record<string, unknown[]>).official_records).toMatchObject([{ title: record.title }]);
    await repo.wipe();
    expect(await db.all('SELECT id FROM official_records', [])).toEqual([]);
  });

  it.each(MIGRATED_BEFORE_COMBOS)('arrive on a phone with version %i that already had exercises', async (version) => {
    const { db, repo } = await openTestDb(':memory:', version);
    await db.run("INSERT INTO exercises (id, created_at, updated_at, title, category, measure, level, rule, loads, how) VALUES ('old', '2026-01-01', '2026-01-01', 'Old trick', 'skating', 'attempts', 1, '{\"sets\":1,\"tries\":5,\"amount\":3,\"days\":3}', '[]', '')", []);
    await migrate(db);
    expect(await repo.ownExercises()).toMatchObject([{ id: 'old', parts: [], style: null }]);
    expect(await repo.officialRecords()).toEqual([]);
    expect((await repo.kitchen()).own).toEqual([]);
    expect(await repo.shareState('x')).toBe('private');
  });

  it('stay on a phone that had the record book before the challenges', async () => {
    const { db, repo } = await openTestDb(':memory:', 7);
    await db.exec(COMBOS);
    await db.exec('PRAGMA user_version = 8');
    await repo.saveOfficialRecord(null, record);
    await migrate(db);
    expect(await repo.officialRecords()).toMatchObject([{ title: record.title }]);
    expect(await repo.dayChallenges()).toEqual({ list: [], ticks: [] });
  });
});
