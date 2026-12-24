import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { STANDARD } from '@/content/library';
import { SAMPLE_RUN } from '@/content/sampleRun';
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

describe('runs', () => {
  it('opens one sample run, also when asked twice at once', async () => {
    const { repo } = await openTestDb();
    const [a, b] = await Promise.all([repo.openSampleRun(), repo.openSampleRun()]);
    expect(a).toBe(b);
    expect(await repo.openSampleRun()).toBe(a);
    const run = await repo.run(a);
    expect(run).toMatchObject({ id: a, title: 'Morning run', day: '2026-03-04', sample: true });
    expect(run!.points).toEqual(SAMPLE_RUN.points);
  });

  it('makes a fresh sample after the old one was renamed and deleted', async () => {
    const { repo, db } = await openTestDb();
    const old = await repo.openSampleRun();
    await repo.renameRun(old, 'Mine');
    await repo.deleteRun(old);
    expect(await repo.run(old)).toBeNull();
    expect(await db.all('SELECT * FROM run_points')).toEqual([]);
    const fresh = await repo.openSampleRun();
    expect(fresh).not.toBe(old);
    expect(await repo.run(fresh)).toMatchObject({ title: 'Morning run' });
  });

  it('keeps a new name after the app is opened again, and refuses an empty or endless one', async () => {
    const { repo } = await openTestDb();
    const id = await repo.openSampleRun();
    await repo.renameRun(id, '  Sunday loop ');
    expect((await repo.run(await repo.openSampleRun()))!.title).toBe('Sunday loop');
    await repo.renameRun(id, 'x'.repeat(60));
    await expect(repo.renameRun(id, '   ')).rejects.toThrow();
    await expect(repo.renameRun(id, 'x'.repeat(61))).rejects.toThrow();
    expect((await repo.run(id))!.title).toBe('x'.repeat(60));
  });

  it('opens and deletes a run without points, and keeps points in order without heights', async () => {
    const { repo, db } = await openTestDb();
    await db.run("INSERT INTO runs (id, title, day, started_at, sample) VALUES ('r', 'Lost signal', '2026-03-01', '2026-03-01T06:00:00.000Z', 0)");
    expect(await repo.run('r')).toMatchObject({ title: 'Lost signal', sample: false, points: [] });
    await db.run("INSERT INTO run_points (run_id, seq, t, lat, lon, alt) VALUES ('r', 1, 3, 12.98, 77.59, NULL), ('r', 0, 0, 12.97, 77.59, NULL)");
    expect((await repo.run('r'))!.points).toEqual([{ t: 0, lat: 12.97, lon: 77.59, alt: null }, { t: 3, lat: 12.98, lon: 77.59, alt: null }]);
    await repo.deleteRun('r');
    expect(await repo.run('r')).toBeNull();
    expect(await repo.run('unknown')).toBeNull();
  });

  it('never counts the sample as training', async () => {
    const { repo } = await openTestDb();
    await repo.openSampleRun();
    expect(await repo.sessions()).toEqual([]);
    expect(await repo.sets()).toEqual([]);
    expect(await repo.openSession()).toBeNull();
  });

  it('puts runs in the export and removes them on a wipe', async () => {
    const { repo, db } = await openTestDb();
    const id = await repo.openSampleRun();
    const data = await repo.exportAll() as unknown as { runs: { id: string; points: unknown[] }[] };
    expect(data.runs).toHaveLength(1);
    expect(data.runs[0]).toMatchObject({ id, title: 'Morning run', sample: true });
    expect(data.runs[0]!.points).toHaveLength(SAMPLE_RUN.points.length);
    await repo.wipe();
    expect(await db.all('SELECT * FROM runs')).toEqual([]);
    expect(await db.all('SELECT * FROM run_points')).toEqual([]);
  });
});
