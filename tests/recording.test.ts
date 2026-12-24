/** Opening the app again in the middle of a run: when it goes on, and when it counts as interrupted. */
import type { Repo } from '@/db/repo';
import type { Fix } from '@/domain/track';
import type * as Recording from '@/lib/recording';

import { openTestDb } from './support/db';

const mockPhone = { repo: null as Repo | null, measuring: false, fail: false, onBegin: null as (() => Promise<void>) | null };
jest.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => undefined }) } }));
jest.mock('@/db', () => ({ getRepo: async () => mockPhone.repo }));
jest.mock('@/db/settings', () => ({ getSetting: (_key: string, fallback: unknown) => fallback }));
jest.mock('@/device/tracking', () => ({
  begin: async () => { if (mockPhone.fail) throw new Error('No GPS'); mockPhone.measuring = true; await mockPhone.onBegin?.(); },
  end: async () => { mockPhone.measuring = false; },
  isMeasuring: async () => mockPhone.measuring,
}));

let app: typeof Recording;
/** The phone closed the app and it opens again. Everything in memory is gone. */
const restart = () => { jest.resetModules(); app = jest.requireActual<typeof Recording>('@/lib/recording'); };
const startRecording: typeof Recording.startRecording = (...a) => app.startRecording(...a);
const [pauseRecording, resumeRecording, checkRecording] = [() => app.pauseRecording(), () => app.resumeRecording(), () => app.checkRecording()];
const finishRecording = (title: string) => app.finishRecording(title);

const MINUTE = 60_000;
const START = Date.parse('2026-03-04T06:00:00Z');
let test: Awaited<ReturnType<typeof openTestDb>>;

const at = (time: number) => { jest.setSystemTime(time); test.clock.now = new Date(time); };
const fixes = (from: number, seconds: number): Fix[] => Array.from({ length: seconds }, (_, i) => ({ at: from + i * 1000, latitude: 17.385 + (from - START + i * 1000) * 2.7e-8, longitude: 78.4867, accuracy: 5, altitude: null, altitude_accuracy: null, speed: 3 }));
/** Runs the check and lets its waiting time pass. */
const open = async () => { const done = checkRecording(); await jest.advanceTimersByTimeAsync(6000); await done; };

beforeEach(async () => {
  restart();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  test = await openTestDb();
  Object.assign(mockPhone, { repo: test.repo, measuring: false, fail: false, onBegin: null });
  at(START);
});
afterEach(() => jest.useRealTimers());

describe('opening the app during a run', () => {
  it('goes on when positions kept arriving', async () => {
    await startRecording('run', 'run-easy', null);
    await test.repo.addFixes(fixes(START, 300));
    at(START + 5 * MINUTE);
    await open();
    expect(await test.repo.track()).toMatchObject({ stopped_at: null, legs: [{ ended_at: null }] });
    expect(mockPhone.measuring).toBe(true);
  });

  it('starts measuring again by itself after less than a minute', async () => {
    await startRecording('run', 'run-easy', null);
    await test.repo.addFixes(fixes(START, 60));
    restart();
    mockPhone.measuring = false; // The phone closed everything.
    at(START + 100_000);
    await open();
    expect(mockPhone.measuring).toBe(true);
    expect(await test.repo.track()).toMatchObject({ stopped_at: null, legs: [{ ended_at: null }] });
  });

  it('stops after a short interruption when GPS doesn’t start again', async () => {
    await startRecording('run', 'run-easy', null);
    await test.repo.addFixes(fixes(START, 60));
    restart();
    Object.assign(mockPhone, { measuring: false, fail: true });
    at(START + 100_000);
    await open();
    expect(await test.repo.track()).toMatchObject({ stopped_at: START + 59_000 });
  });

  it('waits for positions that were held back while the screen was locked', async () => {
    await startRecording('run', 'run-easy', null);
    await test.repo.addFixes(fixes(START, 60));
    at(START + 20 * MINUTE);
    restart();
    mockPhone.onBegin = async () => { await test.repo.addFixes(fixes(START + 18 * MINUTE, 120)); };
    await open();
    expect(await test.repo.track()).toMatchObject({ stopped_at: null, legs: [{ ended_at: null }] });
  });

  it('counts as interrupted when the phone had stopped the app, and drops what the new start measured', async () => {
    await startRecording('run', 'run-easy', null);
    await test.repo.addFixes(fixes(START, 60));
    restart();
    at(START + 180 * MINUTE); // Home again, three hours later. The system still thinks it is measuring.
    mockPhone.onBegin = async () => { await test.repo.addFixes([...fixes(START + 179 * MINUTE, 1), ...fixes(START + 180 * MINUTE, 4)]); };
    await open();
    expect(await test.repo.track()).toMatchObject({ stopped_at: START + 59_000, legs: [{ ended_at: START + 59_000 }] });
    expect(await test.db.all('SELECT * FROM track_points')).toHaveLength(60);
    expect(mockPhone.measuring).toBe(false);
  });

  it('doesn’t claim that the app was closed when only the signal was gone', async () => {
    await startRecording('run', 'run-easy', null);
    await test.repo.addFixes(fixes(START, 60));
    at(START + 14 * MINUTE);
    await open();
    expect(await test.repo.track()).toMatchObject({ stopped_at: null, legs: [{ ended_at: null }] });
    await test.repo.addFixes(fixes(START + 14 * MINUTE, 60));
    at(START + 15 * MINUTE);
    const [set] = await test.repo.sets(await finishRecording('Run'));
    expect(set!.seconds).toBe(900);
    expect((await test.repo.outings())[0]!.lost_seconds).toBeGreaterThan(700);
  });

  it('counts as interrupted when nothing measures any more', async () => {
    await startRecording('run', 'run-easy', null);
    await test.repo.addFixes(fixes(START, 60));
    mockPhone.measuring = false; // A restarted phone.
    at(START + 2 * MINUTE);
    await open();
    expect((await test.repo.track())!.stopped_at).toBe(START + 59_000);
    await resumeRecording();
    expect(await test.repo.track()).toMatchObject({ stopped_at: null, legs: [{ ended_at: START + 59_000 }, { ended_at: null }] });
  });

  it('stops measuring when nothing is being recorded, or during a pause', async () => {
    mockPhone.measuring = true;
    await open();
    expect(mockPhone.measuring).toBe(false);
    await startRecording('run', 'run-easy', null);
    await pauseRecording();
    mockPhone.measuring = true;
    await open();
    expect(mockPhone.measuring).toBe(false);
    expect((await test.repo.track())!.stopped_at).toBeNull();
  });
});

it('keeps nothing when GPS refuses to start, and does everything in turn', async () => {
  mockPhone.fail = true;
  await expect(startRecording('run', 'run-easy', null)).rejects.toThrow('No GPS');
  expect(await test.repo.track()).toBeNull();
  mockPhone.fail = false;
  // Two quick taps and a check at the same time must not disturb each other.
  const all = [startRecording('run', 'run-easy', null), startRecording('skate', 'sk8-cruise', null), checkRecording(), pauseRecording()];
  await jest.advanceTimersByTimeAsync(6000);
  await Promise.all(all);
  expect(await test.repo.track()).toMatchObject({ kind: 'run', stopped_at: null, legs: [{ ended_at: expect.any(Number) }] });
  await finishRecording('Easy run');
  expect(await test.repo.track()).toBeNull();
  expect(mockPhone.measuring).toBe(false);
});
