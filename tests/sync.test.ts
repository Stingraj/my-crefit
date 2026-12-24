import { STANDARD } from '@/content/library';
import { SYNCED_TABLES, type SyncedTable } from '@/db/schema';
import { monthChallenges } from '@/domain/rewards';
import { currentPlan } from '@/domain/runPlan';
import { currentShoe, goalOn, shoeMetres } from '@/domain/running';
import { syncOnce, unsyncedRows, type Cursors, type Remote } from '@/sync/engine';

import { EMPTY_SET, openTestDb, PROFILE } from './support/db';

/** Behaves like the real server: keeps the newer row and stamps its own time. */
function fakeServer() {
  type Stored = Record<string, unknown> & { id: string; synced_at: string; updated_at: string };
  const tables = new Map<SyncedTable, Map<string, Stored>>();
  let tick = Date.parse('2026-03-04T12:00:00Z');
  const table = (name: SyncedTable) => tables.get(name) ?? tables.set(name, new Map()).get(name)!;
  const server = {
    offline: false, table,
    remote: {
      async push(name, rows) {
        if (server.offline) throw new Error('Network request failed');
        for (const row of rows as Stored[]) {
          const old = table(name).get(row.id);
          if (old && Date.parse(row.updated_at) < Date.parse(old.updated_at)) continue;
          // Postgres writes the same moment in another format.
          table(name).set(row.id, { ...row, updated_at: String(row.updated_at).replace('Z', '+00:00'), synced_at: new Date((tick += 60_000)).toISOString() });
        }
      },
      async pull(name, since, offset, limit) {
        if (server.offline) throw new Error('Network request failed');
        return [...table(name).values()].filter((r) => !since || r.synced_at >= since).sort((a, b) => a.synced_at.localeCompare(b.synced_at)).slice(offset, offset + limit);
      },
    } satisfies Remote as Remote,
  };
  return server;
}

async function phone(server: ReturnType<typeof fakeServer>) {
  const test = await openTestDb();
  let cursors: Cursors = {};
  return { ...test, sync: async () => { const r = await syncOnce(test.db, server.remote, cursors); cursors = r.cursors; return r; } };
}

describe('sync', () => {
  it('brings training to a second phone, including deletions', async () => {
    const server = fakeServer();
    const a = await phone(server);
    const b = await phone(server);
    await a.repo.saveProfile(PROFILE);
    const id = await a.repo.startSession('Push', [{ step_id: 'push-2', sets: 3, amount: 12, rest: 90 }]);
    await a.repo.addSet({ ...EMPTY_SET, session_id: id, step_id: 'push-2', position: 0, reps: 12 });
    await a.repo.finishSession(id, null);
    await a.sync();
    expect(await unsyncedRows(a.db)).toBe(0);
    await b.sync();
    expect(await b.repo.profile()).toMatchObject({ name: 'Asha', goals: ['strength'], medical_flag: false });
    expect(await b.repo.sessions()).toMatchObject([{ id, plan: [{ step_id: 'push-2' }] }]);

    b.clock.now = new Date('2026-03-04T10:00:00');
    await b.repo.deleteSession(id);
    await b.sync();
    await a.sync();
    expect(await a.repo.sessions()).toEqual([]);
  });

  it('keeps the newer edit, whichever phone syncs first', async () => {
    const server = fakeServer();
    const a = await phone(server);
    const b = await phone(server);
    await a.repo.saveProfile(PROFILE);
    await a.sync();
    await b.sync();
    a.clock.now = new Date('2026-03-04T10:00:00');
    await a.repo.saveProfile({ name: 'Older' });
    b.clock.now = new Date('2026-03-04T11:00:00');
    await b.repo.saveProfile({ name: 'Newer' });
    await b.sync();
    await a.sync();
    await b.sync();
    expect([(await a.repo.profile())!.name, (await b.repo.profile())!.name]).toEqual(['Newer', 'Newer']);
  });

  it('loses nothing while offline', async () => {
    const server = fakeServer();
    const a = await phone(server);
    server.offline = true;
    await a.repo.addWater(250);
    await expect(a.sync()).rejects.toThrow('Network');
    expect(await unsyncedRows(a.db)).toBe(1);
    server.offline = false;
    await a.sync();
    expect(server.table('water_logs').size).toBe(1);
  });

  it('joins a guest phone with an existing account without making two profiles', async () => {
    const server = fakeServer();
    const old = await phone(server);
    await old.repo.saveProfile(PROFILE);
    await old.sync();
    const guest = await phone(server);
    guest.clock.now = new Date('2026-03-04T10:00:00');
    await guest.repo.saveProfile({ ...PROFILE, name: 'Asha K' });
    await guest.repo.addWater(250);
    await guest.sync();
    expect(server.table('profiles').size).toBe(1);
    expect(server.table('water_logs').size).toBe(1);
    await old.sync();
    expect((await old.repo.profile())!.name).toBe('Asha K');
  });

  it('moves more rows than fit on one page', async () => {
    const server = fakeServer();
    const a = await phone(server);
    await a.db.transaction(async (tx) => {
      for (let i = 0; i < 1203; i++) await tx.run('INSERT INTO water_logs (id, created_at, updated_at, day, ml) VALUES (?, ?, ?, ?, 1)', [`w${i}`, '2026-03-04T09:00:00.000Z', '2026-03-04T09:00:00.000Z', '2026-03-04']);
    });
    expect((await a.sync()).pushed).toBe(1203);
    const b = await phone(server);
    await b.sync();
    expect(await b.repo.water('2026-03-04')).toBe(1203);
  });

  it('brings own exercises, targets, workouts and notes to a second phone, but not videos', async () => {
    const server = fakeServer();
    const a = await phone(server);
    const b = await phone(server);
    const trick = await a.repo.saveExercise(null, { title: 'Varial kickflip', category: 'skating', measure: 'attempts', level: 3, rule: { sets: 1, tries: 10, amount: 4, days: 3 }, is_skill: true, per_side: false, weighted: false, loads: [], how: '' });
    await a.repo.saveSkillGoal('skateboard-1', { sets: 1, tries: 5, amount: 4, days: 2 });
    await a.repo.saveWorkout(null, { title: 'Morning', plan: [{ step_id: 'push-2', sets: 3, amount: 12, rest: 90 }] });
    await a.repo.saveNote(null, trick, 'Scoop');
    await a.repo.addVideo('v1', trick, 'v1.mp4');
    await a.sync();
    await b.sync();
    expect(await b.repo.ownExercises()).toEqual(await a.repo.ownExercises());
    expect(await b.repo.skillGoals()).toHaveLength(1);
    expect(await b.repo.workouts()).toEqual(await a.repo.workouts());
    expect(await b.repo.notes(trick)).toMatchObject([{ body: 'Scoop' }]);
    expect(await b.repo.videos()).toEqual([]);
    expect(JSON.stringify([...SYNCED_TABLES].map((t) => [...server.table(t).values()]))).not.toContain('v1.mp4');
  });

  it('agrees on one plan, goal, challenge and pair of shoes when two phones each chose one offline', async () => {
    const server = fakeServer();
    const a = await phone(server);
    const b = await phone(server);
    const choose = async (p: typeof a, hour: number, race: '5k' | '10k', amount: number, name: string) => {
      p.clock.now = new Date(`2026-03-04T${hour}:00:00`);
      await p.repo.startRunPlan(race, [1, 3, 6], 6);
      await p.repo.saveWeeklyGoal(amount);
      await p.repo.saveChallenge('distance', amount);
      return p.repo.saveShoe(null, { name, start_metres: 0, limit_metres: 700_000 });
    };
    await choose(a, 10, '5k', 10_000, 'Red');
    const blue = await choose(b, 11, '10k', 20_000, 'Blue');
    const session = await b.repo.startSession('Easy run', []);
    await b.repo.addSet({ ...EMPTY_SET, session_id: session, step_id: 'run-easy', position: 0, metres: 5000 });
    await b.repo.finishSession(session, null);
    for (const p of [a, b, a]) await p.sync();
    for (const p of [a, b]) {
      const running = await p.repo.running();
      expect(currentPlan(running.plans)!.race).toBe('10k');
      expect(goalOn(running.goals, '2026-03-04')).toBe(20_000);
      expect(monthChallenges(running.challenges, '2026-03-04').map((c) => c.target)).toEqual([20_000]);
      expect(currentShoe(running.shoes)!.id).toBe(blue);
      expect(shoeMetres(running.shoes.find((s) => s.id === blue)!, await p.repo.sessions(), await p.repo.sets(), STANDARD)).toBe(5000);
    }
    // Stopping the plan stops both, so the other one doesn't come back.
    a.clock.now = new Date('2026-03-04T12:00:00');
    await a.repo.endRunPlan();
    for (const p of [a, b]) await p.sync();
    expect(currentPlan((await b.repo.running()).plans)).toBeNull();
  });

  it('keeps working when a newer app version stores more than this one knows', async () => {
    const server = fakeServer();
    const a = await phone(server);
    await a.repo.addWater(250);
    await a.sync();
    const [row] = [...server.table('water_logs').values()];
    const later = new Date(a.clock.now.getTime() + 3_600_000).toISOString();
    Object.assign(row!, { flavour: 'lemon', ml: 300, updated_at: later, synced_at: '2026-03-04T13:00:00.000Z' });
    await a.sync();
    expect(await a.repo.water('2026-03-04')).toBe(300);
  });
});
