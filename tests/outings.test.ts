import { buildLibrary } from '@/content/library';
import type { Repo } from '@/db/repo';
import { comparison, newRecords, outdoorRecords, tripsOf, tripText } from '@/domain/outings';
import { sessionMinutes } from '@/domain/today';
import type { Fix } from '@/domain/track';

import { EMPTY_SET, openTestDb } from './support/db';

const METRE = 1 / 111_194.93;
type Phone = Awaited<ReturnType<typeof openTestDb>>;

/** Moves north for some seconds while the phone saves every position. */
async function move({ repo, clock }: Phone, seconds: number, speed: number, more: Partial<Fix> = {}) {
  const start = clock.now.getTime();
  const base = 17.385 + (start % 1e7) * 1e-9;
  for (let i = 0; i <= seconds; i += 60) {
    const batch = Array.from({ length: Math.min(60, seconds - i + 1) }, (_, k): Fix => ({ at: start + (i + k) * 1000, latitude: base + (i + k) * speed * METRE, longitude: 78.4867, accuracy: 5, altitude: null, altitude_accuracy: null, speed, ...more }));
    clock.now = new Date(batch.at(-1)!.at);
    await repo.addFixes(batch);
  }
}
async function run(phone: Phone, day: string, seconds: number, speed: number, keep = true) {
  phone.clock.now = new Date(`${day}T06:00:00`);
  await phone.repo.startTrack('run', 'run-easy');
  await move(phone, seconds, speed);
  return phone.repo.finishTrack('Easy run', keep);
}
const all = async (repo: Repo) => ({ sessions: await repo.sessions(), sets: await repo.sets(), outings: await repo.outings(), library: buildLibrary() });

describe('recording', () => {
  it('turns a finished run into a session with its route', async () => {
    const phone = await openTestDb();
    const id = await run(phone, '2026-03-04', 1500, 3);
    expect(await phone.repo.track()).toBeNull();
    expect(await phone.repo.session(id)).toMatchObject({ title: 'Easy run', day: '2026-03-04' });
    const [set] = await phone.repo.sets(id);
    expect(set).toMatchObject({ step_id: 'run-easy', seconds: 1500 });
    expect(set!.metres).toBeGreaterThan(4480);
    const [outing] = await phone.repo.outings();
    expect(outing).toMatchObject({ id: set!.id, session_id: id, kind: 'run', metres: set!.metres, lost_seconds: 0 });
    expect(outing!.splits).toHaveLength(4);
    expect((await phone.repo.route(set!.id))![0]!.length).toBeGreaterThan(500);
    expect((await phone.repo.shapes())[set!.id]).toMatch(/^M50 94/);
    expect(await phone.db.all('SELECT * FROM track_points')).toEqual([]);
  });

  it('keeps everything when the phone closes the app in the middle', async () => {
    const phone = await openTestDb();
    phone.clock.now = new Date('2026-03-04T06:00:00');
    const id = await phone.repo.startTrack('run', 'run-easy');
    await move(phone, 300, 3);
    phone.clock.now = new Date('2026-03-04T09:00:00'); // Opened again hours later.
    await phone.repo.stopTrack();
    const track = (await phone.repo.track())!;
    expect(track).toMatchObject({ id, stopped_at: Date.parse('2026-03-04T06:05:00') });
    expect(track.legs).toHaveLength(1);
    await phone.repo.resumeTrack();
    expect((await phone.repo.track())!.stopped_at).toBeNull();
    await move(phone, 300, 3);
    const session = await phone.repo.finishTrack('Easy run', true);
    const [set] = await phone.repo.sets(session);
    expect(set!.seconds).toBe(600); // The three hours in between are not training.
    expect(set!.metres).toBeGreaterThan(1780);
    expect(set!.metres).toBeLessThanOrEqual(1800);
    expect(sessionMinutes((await phone.repo.session(session))!, await phone.repo.sets())).toBe(10);
  });

  it('ignores positions from a pause or from before the start', async () => {
    const phone = await openTestDb();
    phone.clock.now = new Date('2026-03-04T06:00:00');
    const old: Fix = { at: phone.clock.now.getTime() - 60_000, latitude: 17, longitude: 78, accuracy: 5, altitude: null, altitude_accuracy: null, speed: null };
    expect(await phone.repo.addFixes([old])).toBe(false); // Nothing is being recorded.
    const id = await phone.repo.startTrack('run', 'run-easy');
    expect(await phone.repo.addFixes([old])).toBe(true);
    await move(phone, 60, 3);
    await phone.repo.pauseTrack();
    const late = { ...old, at: phone.clock.now.getTime() - 500 };
    phone.clock.now = new Date(phone.clock.now.getTime() + 60_000);
    expect(await phone.repo.addFixes([{ ...old, at: phone.clock.now.getTime() }, late])).toBe(false); // Tells the phone to stop measuring.
    const saved = await phone.repo.fixes(id);
    expect(saved.at(-1)!.at).toBe(late.at); // It was taken before the pause, and only arrived late.
    expect(saved.some((f) => f.at === old.at)).toBe(false);
  });

  it('never records two things at once, and can be thrown away', async () => {
    const { repo } = await openTestDb();
    const id = await repo.startTrack('run', 'run-easy');
    expect(await repo.startTrack('skate', 'sk8-cruise')).toBe(id);
    expect((await repo.track())!.kind).toBe('run');
    await repo.discardTrack();
    expect(await repo.track()).toBeNull();
    expect(await repo.sessions()).toEqual([]);
    await expect(repo.finishTrack('Run', true)).rejects.toThrow();
  });

  it('saves tricks counted during a skate as their own sets', async () => {
    const phone = await openTestDb();
    phone.clock.now = new Date('2026-03-04T17:00:00');
    await phone.repo.startTrack('skate', 'sk8-cruise');
    await move(phone, 600, 4);
    for (const clean of [true, false, false, true, true]) await phone.repo.addTry('sk8-heelflip', clean);
    await phone.repo.undoTry('sk8-heelflip');
    await phone.repo.addTry('skateboard-3', false);
    expect((await phone.repo.track())!.tries).toEqual([{ step_id: 'sk8-heelflip', attempts: 4, successes: 2 }, { step_id: 'skateboard-3', attempts: 1, successes: 0 }]);
    const session = await phone.repo.finishTrack('Skate session', true);
    expect(await phone.repo.sets(session)).toMatchObject([{ step_id: 'sk8-cruise', seconds: 600 }, { step_id: 'sk8-heelflip', attempts: 4, successes: 2 }, { step_id: 'skateboard-3', attempts: 1, successes: 0 }]);
    const trips = tripsOf('skate', await all(phone.repo));
    expect(trips).toMatchObject([{ tries: 5, clean: 2 }]);
    expect(outdoorRecords('skate', trips).map((r) => r.title)).toEqual(['Longest distance', 'Longest session', 'Top speed']);
    expect(tripText('skate', trips[0]!)).toMatch(/^2\.\d+ km, 10:00, 2 of 5 clean$/);
  });

  it('adds a run to the guided session it was started from', async () => {
    const phone = await openTestDb();
    phone.clock.now = new Date('2026-03-04T06:00:00');
    const guided = await phone.repo.startSession('Running and core', [{ step_id: 'engine-2', sets: 1, amount: 5000, rest: 0 }, { step_id: 'core-1', sets: 3, amount: 30, rest: 60 }]);
    await phone.repo.startTrack('run', 'engine-2', guided);
    await move(phone, 1700, 3);
    expect(await phone.repo.finishTrack('5 km without stopping', true)).toBe(guided);
    expect((await phone.repo.session(guided))!.finished_at).toBeNull(); // The rest of the plan is still to do.
    expect(await phone.repo.sets(guided)).toMatchObject([{ step_id: 'engine-2', seconds: 1700 }]);
    // A guided session that was deleted meanwhile must not swallow the run.
    const other = await phone.repo.startSession('Running', [{ step_id: 'engine-2', sets: 1, amount: 5000, rest: 0 }]);
    await phone.repo.startTrack('run', 'engine-2', other);
    await phone.repo.deleteSession(other);
    await move(phone, 120, 3);
    const own = await phone.repo.finishTrack('5 km without stopping', true);
    expect(own).not.toBe(other);
    expect((await phone.repo.session(own))!.finished_at).not.toBeNull();
  });
});

describe('routes', () => {
  it('are not kept when the user says so, and can be deleted without losing the run', async () => {
    const phone = await openTestDb();
    const a = await run(phone, '2026-03-04', 600, 3, false);
    const b = await run(phone, '2026-03-05', 600, 3);
    expect(Object.keys(await phone.repo.shapes())).toEqual([(await phone.repo.sets(b))[0]!.id]);
    await phone.repo.deleteRoutes();
    expect(await phone.repo.shapes()).toEqual({});
    expect(await phone.repo.outings()).toHaveLength(2);
    expect(await phone.repo.sets(a)).toHaveLength(1);
  });

  it('go away with their run, however it is removed', async () => {
    const phone = await openTestDb();
    const [a, b, c] = [await run(phone, '2026-03-01', 300, 3), await run(phone, '2026-03-02', 300, 3), await run(phone, '2026-03-03', 300, 3)];
    await phone.repo.deleteSession(a!);
    await phone.repo.deleteSet((await phone.repo.sets(b!))[0]!.id);
    expect(Object.keys(await phone.repo.shapes())).toHaveLength(1);
    await phone.repo.saveSession(c!, { title: 'Other', day: '2026-03-03', minutes: 10, sets: [{ ...EMPTY_SET, step_id: 'push-2', reps: 10 }] });
    expect(await phone.repo.shapes()).toEqual({});
    expect(await phone.repo.outings()).toEqual([]);
  });

  it('are in the export, and gone after a wipe together with an open recording', async () => {
    const phone = await openTestDb();
    await run(phone, '2026-03-04', 300, 3);
    await phone.repo.startTrack('run', 'run-easy');
    await move(phone, 30, 3);
    const data = await phone.repo.exportAll() as unknown as { routes: { points: unknown[] }[]; outings: unknown[] };
    expect(data.outings).toHaveLength(1);
    expect(data.routes[0]!.points).toHaveLength(1);
    await phone.repo.wipe();
    for (const table of ['tracks', 'track_legs', 'track_points', 'track_tries', 'routes', 'outings']) expect(await phone.db.all(`SELECT * FROM ${table}`)).toEqual([]);
  });
});

describe('comparing runs', () => {
  it('sets records and compares the pace over a similar distance', async () => {
    const phone = await openTestDb();
    await run(phone, '2026-03-01', 1700, 3);
    await run(phone, '2026-03-02', 300, 3.2); // Just under a kilometre.
    const fast = await run(phone, '2026-03-04', 1450, 3.5);
    const trips = tripsOf('run', await all(phone.repo));
    expect(trips.map((t) => t.session.day)).toEqual(['2026-03-04', '2026-03-02', '2026-03-01']);
    const mine = trips[0]!;
    expect(mine.session.id).toBe(fast);
    expect(comparison('run', mine, trips, '2026-03-04')).toMatch(/^0:4[78] per km faster than your 5\.\d+ km run 3 days ago\.$/);
    expect(comparison('run', trips[1]!, trips, '2026-03-04')).toMatch(/shorter than your last run, 3 days ago\.$/);
    expect(comparison('run', trips[2]!, trips, '2026-03-04')).toBeNull();
    expect(newRecords('run', mine, trips).map((r) => r.title)).toEqual(['Best 1 km', 'Best 5 km']);
    expect(newRecords('run', trips[2]!, trips)).toEqual([]); // Nothing to beat yet.
  });

  it('stops trusting the splits when the distance was corrected by hand', async () => {
    const phone = await openTestDb();
    const id = await run(phone, '2026-03-04', 1700, 3);
    const session = (await phone.repo.session(id))!;
    const [set] = await phone.repo.sets(id);
    await phone.repo.saveSession(id, { title: session.title, day: session.day, minutes: 28, sets: [{ ...EMPTY_SET, id: set!.id, step_id: 'run-easy', metres: 4000, seconds: 1700 }] });
    const trips = tripsOf('run', await all(phone.repo));
    expect(trips[0]).toMatchObject({ metres: 4000 });
    expect(trips[0]!.outing).toBeUndefined();
    expect(outdoorRecords('run', trips).map((r) => [r.title, r.value])).toEqual([['Longest run', '4 km']]);
  });

  it('counts typed runs too', async () => {
    const { repo } = await openTestDb();
    await repo.saveSession(null, { title: 'Morning run', day: '2026-03-01', minutes: 30, sets: [{ ...EMPTY_SET, step_id: 'run-easy', metres: 6000, seconds: 1800 }] });
    const trips = tripsOf('run', await all(repo));
    expect(outdoorRecords('run', trips)).toMatchObject([{ title: 'Longest run', value: '6 km' }]);
    await repo.saveSession(null, { title: 'Test run', day: '2026-03-02', minutes: 25, sets: [{ ...EMPTY_SET, step_id: 'run-easy', metres: 5000, seconds: 1450 }] });
    expect(outdoorRecords('run', tripsOf('run', await all(repo)))).toMatchObject([{ title: 'Longest run' }, { title: 'Best 5 km', value: '24:10' }]);
    expect(tripText('run', trips[0]!)).toBe('6 km, 30:00, 5:00 per km');
  });
});
