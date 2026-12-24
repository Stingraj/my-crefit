import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SYNCED_TABLES, type SyncedTable } from '@/db/schema';
import { metresOf, replay } from '@/domain/track';
import { syncOnce } from '@/sync/engine';

import { openTestDb, PROFILE } from './support/db';
import { leg } from './support/sampleRun';

const START = new Date('2026-03-04T09:00:00');

/** A phone with a run of 1 km on it that is still going on. */
async function running(file?: string) {
  const phone = await openTestDb(file);
  const id = await phone.repo.startActivity('run', true);
  const points = leg({ start: START.getTime(), to: 1000 });
  await phone.repo.addPoints(id, points);
  const ended = points.at(-1)!.at;
  phone.clock.now = new Date(ended);
  return { ...phone, id, points, ended };
}
const count = async (db: { all: <T>(sql: string) => Promise<T[]> }, table: string) => (await db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))[0]!.n;

describe('recorded activities on the phone', () => {
  it('opens a phone from the version before and keeps every row', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const old = await openTestDb(file, 3);
    await old.repo.saveProfile(PROFILE);
    await old.repo.addWater(250);
    old.close();
    const { repo, close } = await openTestDb(file);
    expect(await repo.profile()).toMatchObject({ name: 'Asha' });
    expect(await repo.water('2026-03-04')).toBe(250);
    await repo.startActivity('walk', true);
    expect(await repo.openActivity()).toMatchObject({ sport: 'walk', day: '2026-03-04', finished_at: null });
    close();
    rmSync(dir, { recursive: true });
  });

  it('has every position and press after the app was closed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const first = await running(file);
    await first.repo.addPress(first.id, 'pause');
    const before = await first.repo.trackEvents(first.id);
    first.close();
    const again = await openTestDb(file);
    const open = (await again.repo.openActivity())!;
    expect(open).toMatchObject({ id: first.id, sport: 'run', auto_pause: true });
    expect(await again.repo.trackEvents(open.id)).toEqual(before);
    expect(before).toHaveLength(first.points.length + 2);
    again.close();
    rmSync(dir, { recursive: true });
  });

  it('saves the same position once', async () => {
    const { repo, db, id, points } = await running();
    await repo.addPoints(id, points.slice(0, 50));
    expect(await count(db, 'activity_points')).toBe(points.length);
  });

  it('keeps presses in order when the clock is set back', async () => {
    const { repo, clock, id } = await running();
    const pause = await repo.addPress(id, 'pause');
    clock.now = new Date(clock.now.getTime() - 3_600_000);
    const resume = await repo.addPress(id, 'resume');
    expect(resume.at).toBeGreaterThan(pause.at);
  });

  it('saves the totals when it is finished', async () => {
    const { repo, id } = await running();
    const activity = (await repo.activity(id))!;
    await repo.finishActivity(id, replay(activity.sport, activity.auto_pause, await repo.trackEvents(id)));
    expect(await repo.openActivity()).toBeNull();
    const [saved] = await repo.activities();
    expect(saved!.metres).toBeGreaterThan(990);
    expect(saved!.metres).toBeLessThanOrEqual(1000);
    expect(saved).toMatchObject({ id, moving_seconds: 345, lost_seconds: 0 });
  });

  it('finishes a forgotten run at its last position, but not one that still gets positions', async () => {
    const { repo, clock, id, points, ended } = await running();
    clock.now = new Date(ended + 5 * 3_600_000);
    await repo.closeOldActivities();
    expect(await repo.openActivity()).toMatchObject({ id });
    await repo.addPoints(id, [{ ...points.at(-1)!, at: ended + 5 * 3_600_000 }]);
    clock.now = new Date(ended + 8 * 3_600_000);
    await repo.closeOldActivities();
    expect(await repo.openActivity()).toMatchObject({ id });
    clock.now = new Date(ended + 12 * 3_600_000);
    await repo.closeOldActivities();
    expect(await repo.openActivity()).toBeNull();
    const [saved] = await repo.activities();
    expect(saved!.metres).toBeGreaterThan(990);
    expect(saved!.finished_at).toBe(new Date(ended + 5 * 3_600_000).toISOString());
  });

  it('removes a forgotten activity without distance', async () => {
    const { repo, clock, db } = await openTestDb();
    await repo.startActivity('ride', true);
    clock.now = new Date('2026-03-05T09:00:00');
    await repo.closeOldActivities();
    expect([await repo.openActivity(), await repo.activities(), await count(db, 'activity_presses')]).toEqual([null, [], 0]);
  });

  it('removes the route with the activity, and with everything else', async () => {
    const one = await running();
    await one.repo.deleteActivity(one.id);
    expect(await one.repo.activity(one.id)).toBeNull();
    expect([await count(one.db, 'activity_points'), await count(one.db, 'activity_presses')]).toEqual([0, 0]);
    const two = await running();
    await two.repo.wipe();
    expect([await count(two.db, 'activities'), await count(two.db, 'activity_points'), await count(two.db, 'activity_presses')]).toEqual([0, 0, 0]);
  });

  it('puts the route in the export', async () => {
    const { repo, points } = await running();
    const data = await repo.exportAll() as unknown as Record<string, unknown[]>;
    expect(data.activities).toHaveLength(1);
    expect(data.activity_points).toHaveLength(points.length);
    expect(data.activity_presses).toMatchObject([{ press: 'start' }]);
  });

  it('uploads the totals and never the route', async () => {
    const { db, repo, id } = await running();
    await repo.finishActivity(id, replay('run', true, await repo.trackEvents(id)));
    const sent: Partial<Record<SyncedTable, Record<string, unknown>[]>> = {};
    const { pushed } = await syncOnce(db, { push: async (table, rows) => { sent[table] = rows; }, pull: async () => [] }, {});
    expect(pushed).toBe(1);
    expect(sent.activities).toMatchObject([{ id, auto_pause: true, moving_seconds: 345 }]);
    expect(JSON.stringify(sent)).not.toMatch(/latitude|longitude|12\.97|77\.59/);
    expect(SYNCED_TABLES as string[]).not.toEqual(expect.arrayContaining(['activity_points']));
  });

  it('does not offer to continue a run that another phone is recording, and forgets the route of one deleted there', async () => {
    const a = await running();
    const b = await openTestDb();
    const copy = async (from: typeof a.db, to: typeof a.db) => {
      const rows: Record<string, Record<string, unknown>[]> = {};
      await syncOnce(from, { push: async (table, sent) => { rows[table] = sent; }, pull: async () => [] }, {});
      await syncOnce(to, { push: async () => undefined, pull: async (table) => (rows[table] ?? []).map((r) => ({ ...r, synced_at: new Date().toISOString() })) as never }, {});
    };
    await copy(a.db, b.db);
    expect(await b.repo.activity(a.id)).toMatchObject({ sport: 'run', auto_pause: true });
    expect(await b.repo.openActivity()).toBeNull();
    b.clock.now = new Date(a.ended + 60_000);
    await b.repo.deleteActivity(a.id);
    await copy(b.db, a.db);
    expect(await a.repo.openActivity()).toBeNull();
    await a.repo.closeOldActivities();
    expect(await count(a.db, 'activity_points')).toBe(0);
  });

  it('works out the same distance from the saved rows as from the positions', async () => {
    const { repo, id, points } = await running();
    expect(metresOf(replay('run', true, await repo.trackEvents(id)))).toBeCloseTo(metresOf(replay('run', true, [{ press: 'start', at: START.getTime() }, ...points])), 6);
  });
});
