import { STANDARD } from '@/content/library';
import { shareOf } from '@/domain/share';
import { refreshShare, shareSession } from '@/lib/share';
import { cleanUsername, validUsername } from '@/social/api';
import { syncOnce, type Remote } from '@/sync/engine';

import { EMPTY_SET, openTestDb } from './support/db';

/** Everything this phone uploaded. */
let sent: { table: string; rows: Record<string, unknown>[] }[] = [];
const server: Remote = { push: async (table, rows) => { sent.push({ table, rows }); }, pull: async () => [] };
beforeEach(() => { sent = []; });

/** A phone with an earlier session of 10 push-ups, and one of 12, 12 and 9 to share. */
async function trained() {
  const phone = await openTestDb();
  const session = async (reps: number[], day: string) => phone.repo.saveSession(null, { title: 'Push day', day, minutes: 42, sets: reps.map((n) => ({ ...EMPTY_SET, step_id: 'push-2', reps: n })) });
  await session([10], '2026-03-01');
  const id = await session([12, 12, 9], '2026-03-03');
  await phone.repo.rateSession(id, 'hard');
  return { ...phone, id, sync: () => syncOnce(phone.db, server, {}), row: async () => (await phone.db.all('SELECT * FROM activity_shares')) };
}

describe('what is shared', () => {
  it('has a title, day, minutes and results, and nothing else', async () => {
    const { repo, id } = await trained();
    const copy = shareOf((await repo.session(id))!, await repo.sets(), STANDARD);
    expect(copy).toEqual({ day: '2026-03-03', title: 'Push day', minutes: 42, results: [{ title: STANDARD.find('push-2')!.title, detail: '3 sets, best 12 reps', best: true }] });
    expect(JSON.stringify(copy)).not.toMatch(/hard|T\d\d:|_at/);
  });

  it('describes runs, tries and misses in words', async () => {
    const { repo } = await openTestDb();
    const run = STANDARD.all.find((e) => e.measure === 'distance')!;
    const trick = STANDARD.all.find((e) => e.measure === 'attempts')!;
    const id = await repo.saveSession(null, { title: 'Mixed', day: '2026-03-03', minutes: 30, sets: [
      { ...EMPTY_SET, step_id: run.id, metres: 2900, seconds: 1320 },
      { ...EMPTY_SET, step_id: trick.id, attempts: 10, successes: 4 }, { ...EMPTY_SET, step_id: trick.id, attempts: 5, successes: 1 },
      { ...EMPTY_SET, step_id: 'not-on-this-phone', reps: 3 },
    ] });
    const { results } = shareOf((await repo.session(id))!, await repo.sets(), STANDARD);
    expect(results.map((r) => r.detail)).toEqual([expect.stringMatching(/^2\.9 km in 22:00/), '5 clean of 15', '1 set']);
    expect(results.every((r) => !r.best)).toBe(true); // A first record has nothing to beat.
  });

  it('fits the server’s limits however long the session is', async () => {
    const { repo, db } = await openTestDb();
    for (let i = 0; i < 45; i++) await repo.saveExercise(null, { title: `Exercise ${i}`, category: 'strength', measure: 'reps', level: 0, rule: { sets: 1, amount: 1, days: 1 }, is_skill: false, per_side: false, weighted: false, loads: [], how: '' });
    const own = await repo.ownExercises();
    const id = await repo.saveSession(null, { title: 'x'.repeat(200), day: '2026-03-03', minutes: 30_000, sets: own.map((e) => ({ ...EMPTY_SET, step_id: e.id, reps: 1 })) });
    await shareSession(repo, id);
    const [row] = await db.all('SELECT * FROM activity_shares');
    expect(JSON.parse(String(row!.results))).toHaveLength(40);
    expect(row!.minutes).toBe(10_080);
  });
});

describe('sharing on the phone', () => {
  it('is off until you choose it, and says where it stands', async () => {
    const { repo, id, sync, row } = await trained();
    expect(await repo.shareState(id)).toBe('private');
    expect(await row()).toEqual([]);
    await shareSession(repo, id);
    expect(await repo.shareState(id)).toBe('sharing');
    await sync();
    expect(await repo.shareState(id)).toBe('shared');
    await repo.stopSharingAll(); // Leaving Friends ends every share.
    expect(await repo.shareState(id)).toBe('stopping'); // The server hasn't heard yet.
    await sync();
    expect(await repo.shareState(id)).toBe('private');
    await shareSession(repo, id);
    expect(await repo.shareState(id)).toBe('sharing');
    expect(await row()).toHaveLength(1);
  });

  it('ends when the session is deleted', async () => {
    const { repo, id, row } = await trained();
    await shareSession(repo, id);
    await repo.deleteSession(id);
    expect(await row()).toMatchObject([{ id, deleted_at: expect.any(String), dirty: 1 }]);
  });

  it('follows corrections of a shared session and never shares a private one', async () => {
    const { repo, id, sync, row } = await trained();
    await refreshShare(repo, id);
    expect(await row()).toEqual([]);
    await shareSession(repo, id);
    await sync();
    const sets = await repo.sets(id);
    await repo.saveSession(id, { title: 'Pull day', day: '2026-03-02', minutes: 30, sets: sets.slice(0, 1) });
    await refreshShare(repo, id);
    expect(await row()).toMatchObject([{ title: 'Pull day', day: '2026-03-02', minutes: 30, dirty: 1 }]);
    await repo.stopSharing(id);
    await refreshShare(repo, id);
    expect(await repo.shareState(id)).toBe('stopping');
  });

  it.each([['run', 'run-easy', 'Easy run', /^1\.2 km in 6:40, 5:3\d per km$/], ['walk', 'walk-easy', 'Walk', /^1\.2 km in 6:40, 5:3\d per km$/], ['ride', 'ride-easy', 'Bike ride', /^1\.2 km in 6:40$/]] as const)('shares a GPS %s without sending a single position, not even the start or the end', async (kind, step, title, detail) => {
    const { db, repo, clock, sync } = await trained();
    await db.run('INSERT INTO gps_check_points (recorded_at, latitude, longitude, accuracy, in_background) VALUES (?, ?, ?, ?, ?)', [Date.now(), 17.385044, 78.486671, 5, 0]);
    const start = clock.now.getTime();
    await repo.startTrack(kind, step);
    await repo.addFixes(Array.from({ length: 401 }, (_, i) => ({ at: start + i * 1000, latitude: 17.385 + i * 0.000027, longitude: 78.4867, accuracy: 5, altitude: null, altitude_accuracy: null, speed: 3 })));
    clock.now = new Date(start + 400_000);
    const run = await repo.finishTrack(title, true);
    expect(Object.keys(await repo.shapes())).toHaveLength(1); // The phone did keep the route.
    await shareSession(repo, run);
    await sync();
    const { table, rows } = sent.find((s) => s.table === 'activity_shares')!;
    expect({ table, rows }).toMatchObject({ rows: [{ id: run, title, results: [{ title, detail: expect.stringMatching(detail), best: false }] }] });
    expect(Object.keys(rows[0]!).sort()).toEqual(['created_at', 'day', 'deleted_at', 'id', 'minutes', 'results', 'title', 'updated_at']);
    expect(JSON.stringify(sent)).not.toMatch(/gps|latitude|longitude|17\.38|17\.39|78\.48/i);
  });

  it('refuses a session that isn’t finished or doesn’t exist', async () => {
    const { repo } = await openTestDb();
    const open = await repo.startSession('Push', []);
    await expect(shareSession(repo, open)).rejects.toThrow();
    await expect(shareSession(repo, 'nothing')).rejects.toThrow();
  });
});

describe('usernames', () => {
  it('are read the way people type them', () => {
    expect(cleanUsername(' @Asha_K ')).toBe('asha_k');
    for (const good of ['asha', 'a_1', 'x'.repeat(20)]) expect(validUsername(good)).toBe(true);
    for (const bad of ['', 'ab', 'x'.repeat(21), 'two words', 'naïve', 'asha%']) expect(validUsername(bad)).toBe(false);
  });
});
