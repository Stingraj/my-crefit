import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
    expect(await repo.sets()).toMatchObject([{ id: 't', reps: 14, kg: null }]);
    await repo.saveNight({ day: '2026-03-04', bed_time: '23:00', wake_time: '06:30', quality: 3 });
    expect(await repo.nights()).toHaveLength(1);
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
