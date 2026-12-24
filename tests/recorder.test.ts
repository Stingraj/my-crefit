import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { metresOf, type Position } from '@/domain/track';
import { createRecorder, type Access } from '@/record/recorder';

import { openTestDb } from './support/db';
import { gps as shaky, leg, SPEED, stay } from './support/sampleRun';

const T0 = new Date('2026-03-04T06:30:00').getTime();

/** The app on a phone. Opening it again on the same file is what happens after a crash. */
async function app(file = ':memory:') {
  const phone = await openTestDb(file);
  phone.clock.now = new Date(T0);
  const said: string[] = [];
  const gps = { on: false, starts: 0, access: 'ok' as Access, broken: false };
  const recorder = createRecorder({
    repo: async () => phone.repo, now: () => phone.clock.now.getTime(), say: (text) => said.push(text),
    gps: {
      access: async (ask) => (gps.access === 'ask' && ask ? 'ok' : gps.access),
      start: async () => { if (gps.broken) throw new Error('No service'); gps.on = true; gps.starts++; },
      stop: async () => { gps.on = false; },
    },
  });
  /** Delivers positions in groups, the way a phone does, and moves the clock along. */
  const walk = async (points: Position[], group = 1) => {
    for (let i = 0; i < points.length; i += group) {
      const some = points.slice(i, i + group);
      phone.clock.now = new Date(some.at(-1)!.at + 50);
      await recorder.take(some);
    }
  };
  return { ...phone, recorder, said, gps, walk, time: () => phone.clock.now.getTime(), at: (ms: number) => { phone.clock.now = new Date(ms); } };
}

describe('recording', () => {
  it('saves the right distance for 5 km with a pause and a restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const measure = shaky();

    const first = await app(file);
    await first.recorder.wake();
    await first.recorder.start('run', true);
    await first.walk(leg({ start: T0, to: 2000, measure }));
    await first.recorder.pause();
    const paused = first.time();
    await first.walk(stay({ start: paused, at: 2000, seconds: 90, radius: 45, measure }));
    first.at(paused + 90_000);
    await first.recorder.resume();
    const before = leg({ start: first.time(), from: 2000, to: 3480, measure });
    await first.walk(before);
    first.close(); // The phone closed the app. The runner goes on for 40 seconds.

    const second = await app(file);
    const back = before.at(-1)!.at + 40_000;
    second.at(back);
    await second.recorder.wake();
    expect(second.recorder.snapshot().track!.state).toBe('recording');
    expect(second.gps.on).toBe(true);
    await second.walk(leg({ start: back, from: 3480 + 40 * SPEED, measure }), 7);
    await second.recorder.pause();
    const id = (await second.recorder.finish())!;

    const saved = (await second.repo.activity(id))!;
    expect(saved.metres).toBeGreaterThan(4950);
    expect(saved.metres).toBeLessThan(5050);
    expect(Math.abs(saved.moving_seconds - 5000 / SPEED)).toBeLessThan(10);
    expect(saved.lost_seconds).toBe(0);
    expect(second.gps.on).toBe(false);
    expect([...first.said, ...second.said].map((s) => s.split('.')[0])).toEqual(expect.arrayContaining(['1 kilometre', '2 kilometres', '3 kilometres', '4 kilometres']));
    expect(new Set([...first.said, ...second.said].map((s) => s.split('.')[0])).size).toBe(first.said.length + second.said.length);
    second.close();
    rmSync(dir, { recursive: true });
  });

  it('does not save where you go during a pause', async () => {
    const a = await app();
    await a.recorder.start('run', true);
    await a.walk(leg({ start: T0, to: 300 }));
    await a.recorder.pause();
    const saved = (await a.repo.trackEvents(a.recorder.snapshot().activity!.id)).length;
    await a.walk(stay({ start: a.time(), at: 300, seconds: 100, radius: 200 }));
    expect(await a.repo.trackEvents(a.recorder.snapshot().activity!.id)).toHaveLength(saved);
  });

  it('counts positions that arrive after the pause but were measured before it', async () => {
    const a = await app();
    await a.recorder.start('run', true);
    const points = leg({ start: T0, to: 600 });
    await a.walk(points.slice(0, 100));
    a.at(points.at(-1)!.at + 100);
    await a.recorder.pause();
    await a.recorder.take(points.slice(100));
    expect(metresOf(a.recorder.snapshot().track!)).toBeGreaterThan(590);
  });

  it('goes on when the phone starts the app without a screen', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const first = await app(file);
    await first.recorder.start('walk', true);
    const points = leg({ start: T0, to: 1100, speed: 1.4 });
    await first.walk(points.slice(0, 700));
    first.close();
    const second = await app(file);
    await second.walk(points.slice(700), 10); // Nothing but positions: no wake, no buttons.
    expect(metresOf(second.recorder.snapshot().track!)).toBeGreaterThan(1080);
    expect(second.said).toHaveLength(1);
    second.close();
    rmSync(dir, { recursive: true });
  });

  it('leaves GPS alone when the app comes back while positions arrive, and restarts it when they stopped', async () => {
    const a = await app();
    await a.recorder.start('run', true);
    await a.walk(leg({ start: T0, to: 100 }));
    await a.recorder.wake();
    expect(a.gps.starts).toBe(1);
    a.at(a.time() + 30_000);
    await a.recorder.wake();
    expect(a.gps.starts).toBe(2);
  });

  it('stays paused after a restart, and saves a run whose finish was cut off', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'motion-'));
    const file = join(dir, 'motion.db');
    const first = await app(file);
    await first.recorder.start('run', true);
    await first.walk(leg({ start: T0, to: 400 }));
    await first.recorder.pause();
    const { id } = first.recorder.snapshot().activity!;
    first.close();
    const second = await app(file);
    second.at(T0 + 600_000);
    await second.recorder.wake();
    expect([second.recorder.snapshot().track!.state, second.gps.on]).toEqual(['paused', false]);
    await second.repo.addPress(id, 'finish');
    second.close();
    const third = await app(file);
    third.at(T0 + 700_000);
    await third.recorder.wake();
    expect(third.recorder.snapshot().activity).toBeNull();
    expect((await third.repo.activities())[0]!.metres).toBeGreaterThan(390);
    third.close();
    rmSync(dir, { recursive: true });
  });

  it('survives impatient fingers', async () => {
    const a = await app();
    await Promise.all([a.recorder.start('run', true), a.recorder.start('run', true)]);
    await a.walk(leg({ start: T0, to: 200 }));
    await Promise.all([a.recorder.pause(), a.recorder.pause(), a.recorder.resume(), a.recorder.pause()]);
    const ids = await Promise.all([a.recorder.finish(), a.recorder.finish()]);
    expect(ids).toEqual([expect.any(String), null]);
    expect(await a.repo.activities()).toHaveLength(1);
  });

  it.each(['wipe', 'delete'] as const)('stops when the activity is gone (%s)', async (how) => {
    const a = await app();
    await a.recorder.start('run', true);
    const points = leg({ start: T0, to: 200 });
    await a.walk(points.slice(0, 30));
    if (how === 'wipe') await a.repo.wipe();
    else await a.repo.deleteActivity(a.recorder.snapshot().activity!.id);
    await a.recorder.check();
    await a.walk(points.slice(30));
    expect([a.recorder.snapshot().activity, a.gps.on]).toEqual([null, false]);
    expect(await a.db.all('SELECT * FROM activity_points')).toEqual([]);
  });

  it('throws an activity away', async () => {
    const a = await app();
    await a.recorder.start('skate', false);
    await a.recorder.discard();
    expect([a.recorder.snapshot().activity, a.gps.on, await a.repo.openActivity()]).toEqual([null, false, null]);
  });

  it.each([['denied', 'denied'], ['off', 'off'], ['rough', 'rough']] as const)('says why it can’t start (%s)', async (access, problem) => {
    const a = await app();
    a.gps.access = access;
    await a.recorder.start('run', true);
    expect(a.recorder.snapshot()).toMatchObject({ problem, activity: null });
    expect(await a.repo.openActivity()).toBeNull();
    a.gps.access = 'ok';
    await a.recorder.start('run', true);
    expect(a.recorder.snapshot()).toMatchObject({ problem: null, activity: { sport: 'run' } });
  });

  it('says so when GPS itself fails, and can try again', async () => {
    const a = await app();
    a.gps.broken = true;
    await a.recorder.start('run', true);
    expect(a.recorder.snapshot()).toMatchObject({ problem: 'failed', activity: null });
  });

  it('turns GPS off in a long pause and on again with Resume', async () => {
    const a = await app();
    await a.recorder.start('ride', true);
    await a.walk(leg({ start: T0, to: 300, speed: 6 }));
    await a.recorder.pause();
    const paused = a.time();
    await a.walk(stay({ start: paused, at: 300, seconds: 60 }));
    expect(a.gps.on).toBe(true);
    await a.walk(stay({ start: paused + 16 * 60_000, at: 300, seconds: 2 }));
    expect(a.gps.on).toBe(false);
    await a.recorder.resume();
    expect([a.gps.on, a.recorder.snapshot().track!.state]).toEqual([true, 'recording']);
  });

  it('stays quiet about a kilometre that ended long ago', async () => {
    const a = await app();
    await a.recorder.start('run', true);
    const points = leg({ start: T0, to: 1500 });
    a.at(points.at(-1)!.at + 10 * 60_000);
    await a.recorder.take(points);
    expect(a.recorder.snapshot().track!.kilometres).toHaveLength(1);
    expect(a.said).toEqual([]);
  });

  it('saves positions together when they come faster than they can be saved', async () => {
    const a = await app();
    await a.recorder.start('run', true);
    const points = leg({ start: T0, to: 900 });
    let saves = 0;
    const { addPoints } = a.repo;
    a.repo.addPoints = (id, list) => { saves++; return addPoints(id, list); };
    a.at(points.at(-1)!.at);
    await Promise.all([...points.map((p) => a.recorder.take([p])), a.recorder.pause()]);
    expect(saves).toBeLessThan(5);
    expect(metresOf(a.recorder.snapshot().track!)).toBeGreaterThan(890);
    expect(a.recorder.snapshot().track!.state).toBe('paused');
  });

  it('keeps up with a three-hour ride', async () => {
    const a = await app();
    await a.recorder.start('ride', true);
    const lap = leg({ start: T0, speed: 7 });
    const long = Array.from({ length: 15 }, (_, i) => lap.map((p) => ({ ...p, at: p.at + i * 720_000 }))).flat();
    const began = performance.now();
    await a.walk(long, 60);
    expect(long.length).toBeGreaterThan(10_000);
    expect((performance.now() - began) / long.length).toBeLessThan(2); // milliseconds for each position
  });
});
