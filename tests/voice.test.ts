/** The voice says each kilometre once, also when the app was closed in between. */
import type { Repo } from '@/db/repo';
import type { Fix } from '@/domain/track';
import type * as Voice from '@/lib/voice';

import { openTestDb } from './support/db';
import { leg, SPEED } from './support/sampleRun';

const mockPhone = { repo: null as Repo | null, said: [] as string[], on: true };
jest.mock('expo-speech', () => ({ speak: (text: string) => { mockPhone.said.push(text); } }));
jest.mock('@/db', () => ({ getRepo: async () => mockPhone.repo }));
jest.mock('@/db/settings', () => ({ readSetting: async () => mockPhone.on }));

const START = Date.parse('2026-03-04T06:00:00Z');
let test: Awaited<ReturnType<typeof openTestDb>>;
let app: typeof Voice;
/** The phone closed the app. Everything in memory is gone. */
const restart = () => { jest.resetModules(); app = jest.requireActual<typeof Voice>('@/lib/voice'); };

beforeEach(async () => {
  restart();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  test = await openTestDb();
  Object.assign(mockPhone, { repo: test.repo, said: [], on: true });
  test.clock.now = new Date(START);
});
afterEach(() => jest.useRealTimers());

/** Hands positions over in groups of ten seconds, as Android does with a locked screen. */
async function move(fixes: Fix[], late = 0) {
  for (let i = 0; i < fixes.length; i += 10) {
    const group = fixes.slice(i, i + 10);
    jest.setSystemTime(group.at(-1)!.at + late);
    await test.repo.addFixes(group);
    await app.sayKilometres();
  }
}

it('says every kilometre once, also after a restart', async () => {
  await test.repo.startTrack('run', 'run-easy', null, true);
  const run = leg({ start: START, to: 3100 });
  await move(run.filter((f) => f.at <= START + (2010 / SPEED) * 1000));
  expect(mockPhone.said).toHaveLength(2);
  expect(mockPhone.said[0]).toMatch(/^1 kilometre\. Time, 5 minutes 4\d seconds\. Last kilometre, 5 minutes 4\d seconds\.$/);
  expect(mockPhone.said[1]).toMatch(/^2 kilometres\. Time, 11 minutes \d+ seconds\. Last kilometre, 5 minutes 4\d seconds\.$/);
  restart();
  await move(run.filter((f) => f.at > START + (2010 / SPEED) * 1000));
  expect(mockPhone.said).toHaveLength(3);
  expect(mockPhone.said[2]).toMatch(/^3 kilometres\. Time, 17 minutes/);
});

it('says the speed of a ride', async () => {
  await test.repo.startTrack('ride', 'ride-easy', null, true);
  await move(leg({ start: START, to: 1050, speed: 7 }));
  expect(mockPhone.said).toEqual([expect.stringMatching(/Last kilometre, 25 kilometres an hour\.$/)]);
});

it('stays quiet when it is switched off, and about kilometres that are long over', async () => {
  await test.repo.startTrack('run', 'run-easy');
  mockPhone.on = false;
  const run = leg({ start: START, to: 2100 });
  await move(run.filter((f) => f.at <= START + 400_000));
  mockPhone.on = true;
  await move(run.filter((f) => f.at > START + 400_000), 5 * 60_000);
  expect(mockPhone.said).toEqual([]);
  expect((await test.repo.track())!.spoken).toBe(2);
});

it('says nothing when nothing is recorded', async () => {
  await app.sayKilometres();
  expect(mockPhone.said).toEqual([]);
});
