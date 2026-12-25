import { STANDARD } from '@/content/library';
import { migrate, SYNCED_TABLES, type SyncedTable } from '@/db/schema';
import { challengeState as dayState } from '@/domain/challenge';
import { monthChallenges } from '@/domain/rewards';
import { currentPlan } from '@/domain/runPlan';
import { currentShoe, goalOn, shoeMetres } from '@/domain/running';
import { Refused, syncOnce, unsyncedRows, type Cursors, type Remote } from '@/sync/engine';

import { EMPTY_HISTORY, EMPTY_SET, openTestDb, PROFILE } from './support/db';

type Stored = Record<string, unknown> & { id: string; synced_at: string; updated_at: string };
type Server = {
  offline: boolean; table(name: SyncedTable): Map<string, Stored>; missing: Set<SyncedTable>; uploads: number; remote: Remote;
  /** Limits of the real tables: one bad row, and Postgres refuses the whole upload. */
  refuses(name: SyncedTable, row: Record<string, unknown>): boolean;
  afterPage(): void; stamp(name: SyncedTable, id: string): void;
};

/** Behaves like the real server: keeps the newer row and stamps its own time. */
function fakeServer() {
  const tables = new Map<SyncedTable, Map<string, Stored>>();
  let tick = Date.parse('2026-03-04T12:00:00Z');
  const table = (name: SyncedTable) => tables.get(name) ?? tables.set(name, new Map()).get(name)!;
  const server: Server = {
    offline: false, table,
    refuses: () => false, missing: new Set(), uploads: 0, afterPage: () => undefined,
    stamp: (name, id) => { table(name).get(id)!.synced_at = new Date((tick += 60_000)).toISOString(); },
    remote: {
      async push(name, rows) {
        if (server.offline) throw new Error('Network request failed');
        server.uploads++;
        if (server.missing.has(name)) throw new Refused(`No table ${name}`, true);
        if (rows.some((row) => server.refuses(name, row))) throw new Refused(`Upload of ${name} refused`);
        for (const row of rows as Stored[]) {
          const old = table(name).get(row.id);
          if (old && Date.parse(row.updated_at) < Date.parse(old.updated_at)) continue;
          // Postgres writes the same moment in another format.
          table(name).set(row.id, { ...row, updated_at: String(row.updated_at).replace('Z', '+00:00'), synced_at: new Date((tick += 60_000)).toISOString() });
        }
      },
      async pull(name, since, after, limit) {
        if (server.offline) throw new Error('Network request failed');
        if (server.missing.has(name)) throw new Refused(`No table ${name}`, true);
        const page = [...table(name).values()].filter((r) => (after ? r.synced_at > after.at || (r.synced_at === after.at && r.id > after.id) : !since || r.synced_at >= since))
          .sort((a, b) => a.synced_at.localeCompare(b.synced_at) || (a.id < b.id ? -1 : 1)).slice(0, limit).map((r) => ({ ...r }));
        server.afterPage();
        return page;
      },
    },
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

  it('keeps the account’s profile when a guest phone joins it, and adds what hurts now', async () => {
    const server = fakeServer();
    const old = await phone(server);
    await old.repo.saveProfile({ ...PROFILE, pain_areas: ['knee'], height_cm: 172, skill_names: { engine: 'Zone 2' } });
    await old.sync();
    const guest = await phone(server);
    guest.clock.now = new Date('2026-03-04T10:00:00');
    await guest.repo.saveProfile({ ...PROFILE, name: 'New phone', pain_areas: ['wrist'], medical_flag: true });
    await guest.repo.addWater(250);
    await guest.sync();
    expect(server.table('profiles').size).toBe(1);
    expect(server.table('water_logs').size).toBe(1);
    await old.sync();
    for (const p of [old, guest]) expect(await p.repo.profile()).toMatchObject({ name: 'Asha', height_cm: 172, skill_names: { engine: 'Zone 2' }, pain_areas: ['knee', 'wrist'], medical_flag: true });
    // Nothing new to say: the account's profile stays as it is.
    const third = await phone(server);
    third.clock.now = new Date('2026-03-04T11:00:00');
    await third.repo.saveProfile({ ...PROFILE, name: 'Third' });
    expect((await third.sync()).pushed).toBe(0);
    expect((await third.repo.profile())!.name).toBe('Asha');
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

  it('brings the ticks of two phones together, and takes a tick away from both', async () => {
    const server = fakeServer();
    const [a, b] = [await phone(server), await phone(server)];
    const tasks = [{ id: 'read', kind: 'hand' as const, amount: 1, title: 'Read' }, { id: 'walk', kind: 'hand' as const, amount: 1, title: 'Walk' }];
    const id = await a.repo.startDayChallenge({ title: 'Week', days: 7, rule: 'restart', tasks, started_on: '2026-03-04' });
    for (const p of [a, b]) await p.sync();
    // Offline, both tick the first task and only one ticks the second.
    await a.repo.tickTask(id, '2026-03-04', 'read', true);
    await b.repo.tickTask(id, '2026-03-04', 'read', true);
    await b.repo.tickTask(id, '2026-03-04', 'walk', true);
    for (const p of [a, b, a]) await p.sync();
    for (const p of [a, b]) {
      const log = await p.repo.dayChallenges();
      expect(dayState(log.list[0]!, { ...EMPTY_HISTORY, today: '2026-03-04' }, log.ticks)).toMatchObject({ todayDone: true, count: 1 });
    }
    a.clock.now = new Date('2026-03-04T12:00:00');
    await a.repo.tickTask(id, '2026-03-04', 'read', false);
    for (const p of [a, b]) await p.sync();
    expect((await b.repo.dayChallenges()).ticks.map((t) => t.task_id)).toEqual(['walk']);
  });

  it('syncs the numbers of a run, but never where it was', async () => {
    const server = fakeServer();
    const [a, b] = [await phone(server), await phone(server)];
    await a.repo.saveProfile(PROFILE);
    const start = a.clock.now.getTime();
    await a.repo.startTrack('run', 'run-easy');
    await a.repo.addFixes(Array.from({ length: 401 }, (_, i) => ({ at: start + i * 1000, latitude: 17.385 + i * 0.000027, longitude: 78.4867, accuracy: 5, altitude: null, altitude_accuracy: null, speed: 3 })));
    await a.sync(); // In the middle of the run.
    a.clock.now = new Date(start + 400_000);
    const session = await a.repo.finishTrack('Easy run', true);
    await a.sync();
    const everything = JSON.stringify(SYNCED_TABLES.map((name) => [...server.table(name).values()]));
    expect(everything).not.toMatch(/latitude|17\.38|78\.48/);
    await b.sync();
    expect(await b.repo.outings()).toEqual(await a.repo.outings());
    expect((await b.repo.outings())[0]!.splits).toHaveLength(1);
    expect(await b.repo.shapes()).toEqual({});

    b.clock.now = new Date(start + 900_000);
    await b.repo.deleteSession(session);
    await b.sync();
    await a.sync();
    await a.repo.dropLooseRoutes();
    expect(await a.repo.outings()).toEqual([]);
    expect(await a.repo.shapes()).toEqual({}); // Deleting the run on one phone also removes its route on the other.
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

  it('gives a combo its parts back on a phone that was updated later, also when its name was changed there', async () => {
    for (const renamed of [false, true]) {
      const server = fakeServer();
      const a = await phone(server);
      const id = await a.repo.saveExercise(null, { title: 'Skate, then squat', category: 'combos', measure: 'attempts', level: 1, rule: { sets: 1, tries: 5, amount: 3, days: 3 }, is_skill: true, per_side: false, weighted: false, loads: [], how: 'One round.', parts: ['sk8-cruise', 'legs-1'], style: 'row' });
      await a.sync();

      // This phone still has the version before combos. It saved the row without the columns it didn't know, and moved on.
      const b = await openTestDb(':memory:', 5);
      const row = server.table('exercises').get(id)!, stamp = new Date(row.updated_at).toISOString();
      const later = new Date(Date.parse(stamp) + 3_600_000).toISOString();
      await b.db.run('INSERT INTO exercises (id, created_at, updated_at, title, category, measure, level, rule, is_skill, loads, how, dirty) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)',
        [id, stamp, renamed ? later : stamp, renamed ? 'New name' : 'Skate, then squat', 'combos', 'attempts', 1, JSON.stringify(row.rule), '[]', 'One round.', renamed ? 1 : 0]);
      await b.db.run("INSERT INTO settings (key, value) VALUES ('cursors', ?)", [JSON.stringify({ exercises: row.synced_at })]);

      await migrate(b.db);
      const [saved] = await b.db.all<{ value: string }>("SELECT value FROM settings WHERE key = 'cursors'");
      await syncOnce(b.db, server.remote, saved ? JSON.parse(saved.value) as Cursors : {});
      await a.sync();
      for (const repo of [a.repo, b.repo]) expect(await repo.ownExercises()).toMatchObject([{ id, title: renamed ? 'New name' : 'Skate, then squat', parts: ['sk8-cruise', 'legs-1'], style: 'row' }]);
    }
  });

  it('uploads everything else when the server refuses one row', async () => {
    const server = fakeServer();
    const a = await phone(server);
    server.refuses = (name, row) => name === 'water_logs' && Number(row.ml) > 5000;
    await a.repo.saveProfile(PROFILE);
    for (let i = 0; i < 40; i++) await a.repo.addWater(i === 17 ? 9000 : 250);
    await a.repo.saveWeight(70);
    const first = await a.sync();
    expect(first).toMatchObject({ refused: 1, pushed: 41 });
    expect([server.table('water_logs').size, server.table('weight_logs').size]).toEqual([39, 1]);
    expect(await unsyncedRows(a.db)).toBe(1);
    expect(server.uploads).toBeLessThan(20); // It looks for the bad row in halves, not one by one.
    // The row is tried again, and goes up once it fits.
    await a.db.run('UPDATE water_logs SET ml = 500 WHERE ml = 9000');
    expect(await a.sync()).toMatchObject({ refused: 0, pushed: 1 });
    expect(await unsyncedRows(a.db)).toBe(0);
  });

  it('asks once and not row by row when the server doesn’t know a table yet', async () => {
    const server = fakeServer();
    const a = await phone(server);
    server.missing.add('water_logs');
    await a.db.transaction(async (tx) => {
      for (let i = 0; i < 700; i++) await tx.run("INSERT INTO water_logs (id, day, ml, created_at, updated_at, dirty) VALUES (?, '2026-03-04', 250, '2026-03-04T08:00:00.000Z', '2026-03-04T08:00:00.000Z', 1)", [`w${i}`]);
    });
    await a.repo.saveWeight(70);
    expect(await a.sync()).toMatchObject({ refused: 700, pushed: 1 });
    expect(server.uploads).toBe(2);
    // Nothing is lost: it all goes up once the server knows the table.
    server.missing.clear();
    expect(await a.sync()).toMatchObject({ refused: 0, pushed: 700 });
  });

  it('gets past more refused rows than fit on one page', async () => {
    const server = fakeServer();
    const a = await phone(server);
    server.refuses = (name, row) => name === 'water_logs' && row.ml === 2;
    await a.db.transaction(async (tx) => {
      for (let i = 0; i < 520; i++) await tx.run('INSERT INTO water_logs (id, created_at, updated_at, day, ml) VALUES (?, ?, ?, ?, ?)', [`w${i}`, `2026-03-04T0${i < 510 ? 8 : 9}:00:00.000Z`, '2026-03-04T09:00:00.000Z', '2026-03-04', i < 510 ? 2 : 1]);
    });
    expect(await a.sync()).toMatchObject({ refused: 510, pushed: 10 });
  });

  it('goes on with the other tables when the server doesn’t know one yet', async () => {
    const server = fakeServer();
    const a = await phone(server);
    server.missing.add('water_logs');
    await a.repo.addWater(250);
    await a.repo.saveWeight(70);
    expect(await a.sync()).toMatchObject({ refused: 1, pushed: 1 });
    server.missing.clear();
    expect(await a.sync()).toMatchObject({ refused: 0, pushed: 1 });
  });

  it('sends whole numbers where the server wants them', async () => {
    const server = fakeServer();
    const a = await phone(server);
    server.refuses = (name, row) => name === 'profiles' && !Number.isInteger(row.minutes_per_day);
    await a.repo.saveProfile(PROFILE);
    await a.db.run('UPDATE profiles SET minutes_per_day = 37.5'); // Saved by an older version of the app.
    await a.repo.saveWeight(70.5);
    expect(await a.sync()).toMatchObject({ refused: 0 });
    expect([...server.table('profiles').values()][0]!.minutes_per_day).toBe(38);
    expect([...server.table('weight_logs').values()][0]!.kg).toBe(70.5);
  });

  it('brings over changes and deletions made after the phone’s clock went back', async () => {
    const server = fakeServer();
    const [a, b] = [await phone(server), await phone(server)];
    await a.repo.saveProfile(PROFILE);
    const session = await a.repo.startSession('Push', []);
    await a.repo.addSet({ ...EMPTY_SET, session_id: session, step_id: 'push-2', position: 0, reps: 12 });
    await a.repo.finishSession(session, null);
    await a.repo.saveShare(session, { title: 'Push', day: '2026-03-04', minutes: 20, results: [] } as never);
    await a.repo.addChat({ role: 'user', body: 'Hello', card: null, source: 'rules' } as never);
    for (const p of [a, b]) await p.sync();
    a.clock.now = new Date('2026-03-03T09:00:00');
    await a.repo.saveProfile({ name: 'Later' });
    await a.repo.stopSharing(session);
    await a.repo.clearChat();
    await a.sync();
    expect(server.table('activity_shares').get(session)!.deleted_at).not.toBeNull();
    await a.repo.saveShare(session, { title: 'Again', day: '2026-03-04', minutes: 20, results: [] } as never);
    await a.sync();
    expect(server.table('activity_shares').get(session)).toMatchObject({ title: 'Again', deleted_at: null });
    await a.repo.deleteSession(session);
    await a.sync();
    await b.sync();
    expect((await b.repo.profile())!.name).toBe('Later');
    expect(await b.repo.sessions()).toEqual([]);
    expect(await b.repo.sets()).toEqual([]);
    expect(await b.repo.chat()).toEqual([]);
    expect(server.table('activity_shares').get(session)!.deleted_at).not.toBeNull();
  });

  it('misses no row when another phone uploads in the middle of a download', async () => {
    const server = fakeServer();
    const a = await phone(server);
    await a.db.transaction(async (tx) => {
      for (let i = 0; i < 1203; i++) await tx.run('INSERT INTO water_logs (id, created_at, updated_at, day, ml) VALUES (?, ?, ?, ?, 1)', [`w${i}`, '2026-03-04T09:00:00.000Z', '2026-03-04T09:00:00.000Z', '2026-03-04']);
    });
    await a.sync();
    const b = await phone(server);
    let moved = false;
    server.afterPage = () => { if (!moved && server.table('water_logs').size) { moved = true; for (const id of ['w0', 'w1', 'w2', 'w3']) server.stamp('water_logs', id); } };
    await b.sync();
    expect(await b.repo.water('2026-03-04')).toBe(1203);
  });

  it('gives an updated phone what older versions couldn’t save, also when it was changed there', async () => {
    for (const changed of [false, true]) {
      const server = fakeServer();
      const a = await phone(server);
      await a.repo.saveProfile({ ...PROFILE, height_cm: 172, coach_name: 'Coach Mo', mo_wears: ['cap'] as never });
      await a.sync();
      const [row] = [...server.table('profiles').values()];
      const stamp = new Date(row!.updated_at).toISOString(), later = new Date(Date.parse(stamp) + 3_600_000).toISOString();
      const b = await openTestDb(':memory:', 2); // Before height, the coach's name and what Mo wears.
      const known = (await b.db.all<{ name: string }>('PRAGMA table_info(profiles)')).map((c) => c.name);
      expect(known).not.toContain('height_cm');
      const json = (v: unknown) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : typeof v === 'boolean' ? Number(v) : v) as string;
      const values = known.map((k) => (k === 'updated_at' ? (changed ? later : stamp) : k === 'dirty' ? Number(changed) : k === 'name' && changed ? 'New name' : json(row![k] ?? null)));
      await b.db.run(`INSERT INTO profiles (${known.join(', ')}) VALUES (${known.map(() => '?').join(', ')})`, values);
      await b.db.run("INSERT INTO settings (key, value) VALUES ('cursors', ?)", [JSON.stringify({ profiles: row!.synced_at })]);
      await migrate(b.db);
      if (changed) await b.repo.saveProfile({ height_cm: 180 }); // Set after the update, before the first sync.
      const [saved] = await b.db.all<{ value: string }>("SELECT value FROM settings WHERE key = 'cursors'");
      await syncOnce(b.db, server.remote, saved ? JSON.parse(saved.value) as Cursors : {});
      await a.sync();
      for (const repo of [a.repo, b.repo]) expect(await repo.profile()).toMatchObject({ name: changed ? 'New name' : 'Asha', height_cm: changed ? 180 : 172, coach_name: 'Coach Mo', mo_wears: ['cap'] });
    }
  });
});
