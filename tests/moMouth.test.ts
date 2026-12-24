import { voiceOf } from '@/content/voices';
import { MoMouth } from '@/lib/talk/mouth';
import { callServer } from '@/lib/talk/stream';

jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn(), setAudioModeAsync: jest.fn() }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('@/db/settings', () => ({ getSetting: (_: string, standard: unknown) => standard }));
jest.mock('@/lib/talk/clipFile', () => ({ clipFile: () => ({ uri: 'file', remove: () => undefined }) }));
jest.mock('@/lib/talk/stream', () => ({ callServer: jest.fn() }));

const server = callServer as jest.Mock;
const speech = { json: async () => ({ audio: 'AAAA', seconds: 1, sounds: [[0, 'a']] }) };
const never = new AbortController().signal;
let now = 1_000_000;
beforeEach(() => { now = 1_000_000; server.mockReset(); jest.spyOn(Date, 'now').mockImplementation(() => now); });
afterEach(() => jest.restoreAllMocks());
const settle = () => new Promise((done) => setImmediate(done));

it('takes his own voice as soon as a sleeping server has woken up, and nobody waits for it', async () => {
  const mouth = new MoMouth();
  server.mockRejectedValue(new Error('asleep'));
  expect((await mouth.make('Hello.', voiceOf('sunny'), never)).own).toBe(false);
  now += 3000; await mouth.make('Hello.', voiceOf('sunny'), never);
  expect(server).toHaveBeenCalledTimes(1); // Not asked again with every sentence.

  now += 8000; server.mockResolvedValue(speech);
  expect((await mouth.make('Hello.', voiceOf('sunny'), never)).own).toBe(false);
  await settle();
  expect((await mouth.make('Hello.', voiceOf('sunny'), never)).own).toBe(true);
});

it('gives a server that fails in the middle a rest, and then tries again', async () => {
  const mouth = new MoMouth();
  server.mockResolvedValue(speech);
  expect((await mouth.make('Hello.', voiceOf('sunny'), never)).own).toBe(true);
  server.mockRejectedValue(new Error('gone'));
  expect((await mouth.make('Hello.', voiceOf('sunny'), never)).own).toBe(false);
  server.mockResolvedValue(speech); server.mockClear();
  now += 30_000; expect((await mouth.make('Hello.', voiceOf('sunny'), never)).own).toBe(false);
  expect(server).not.toHaveBeenCalled();
  now += 31_000; expect((await mouth.make('Hello.', voiceOf('sunny'), never)).own).toBe(true);
});
