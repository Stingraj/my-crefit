import * as Speech from 'expo-speech';

import { getRepo } from '@/db';
import { getSetting, readSetting, useSetting } from '@/db/settings';
import { extend, newTrace, splitsOf, type Trace } from '@/domain/track';
import { sayKilometre } from '@/domain/voice';

/** Whether the coach speaks during a workout. Off until someone turns it on, because a phone that talks by itself is a surprise. The voice for each kilometre has its own switch. */
export const useVoice = () => useSetting('workout_voice', false);

/** Says something during a workout. What is new cuts off what is old. */
export function say(text: string) {
  if (!getSetting('workout_voice', false)) return;
  void Speech.stop();
  Speech.speak(text, { language: 'en-IN' });
}

export const hush = () => { void Speech.stop(); };

/** A kilometre that lies further back than this is old news. */
const FRESH = 60_000;

/** What was worked out so far, so every new position doesn't start from zero. */
let heard: { key: string; trace: Trace; after: number } | null = null;
let queue: Promise<unknown> = Promise.resolve();

/** Says the time and pace of each full kilometre, once. Called after positions were saved, also without any screen. */
export const sayKilometres = () => (queue = queue.then(sayNew).catch(() => undefined));

async function sayNew() {
  const repo = await getRepo();
  const track = await repo.track();
  if (!track) { heard = null; return; }
  // After an interruption some positions may have been removed, so everything is read again.
  const key = `${track.id} ${track.legs.length} ${track.stopped_at}`;
  if (heard?.key !== key) heard = { key, trace: newTrace(track.kind, track.auto_pause), after: 0 };
  const fixes = await repo.fixes(track.id, heard.after);
  if (!fixes.length) return;
  heard = { key, trace: extend(heard.trace, fixes), after: fixes.at(-1)!.id };
  const { trace } = heard;
  const full = Math.floor(trace.metres / 1000);
  if (full <= track.spoken) return;
  // Saved first: a kilometre that is never said is better than one that is said twice.
  await repo.setSpoken(track.id, full);
  const passed = trace.points.find((p) => p.metres >= full * 1000)!.at;
  if (Date.now() - passed > FRESH || !(await readSetting('voice', true))) return;
  Speech.speak(sayKilometre(track.kind, splitsOf(trace, track.legs)), { language: 'en-IN', useApplicationAudioSession: false });
}
