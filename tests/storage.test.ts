import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { STANDARD } from '@/content/library';
import { DAILY_COACH, OUTINGS } from '@/db/schema';
import { bestOf, qualifyingDays } from '@/domain/evidence';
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
