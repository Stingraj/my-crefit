import * as Speech from 'expo-speech';
import { useSyncExternalStore } from 'react';

import { getRepo } from '@/db';
import { onChange } from '@/db/changes';
import { openDb } from '@/db/client';

import { gps, onPositions } from './gps';
import { createRecorder } from './recorder';

export const VOICE = 'record_voice';

/** Asks the database and not the loaded settings, because the phone may have started the app without a screen. */
async function speak(text: string) {
  const [row] = await (await openDb()).all<{ value: string }>('SELECT value FROM settings WHERE key = ?', [VOICE]);
  // Its own audio session lets music play on, quieter, on an iPhone.
  if (row?.value !== 'false') Speech.speak(text, { language: 'en-IN', useApplicationAudioSession: false });
}

/** The recorder on this phone. */
export const recorder = createRecorder({ repo: getRepo, gps, say: (text) => void speak(text).catch(() => undefined) });
onPositions(recorder.take);
onChange(() => void recorder.check().catch(() => undefined));

export const useRecorder = () => useSyncExternalStore(recorder.subscribe, recorder.snapshot, recorder.snapshot);
