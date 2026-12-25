import { ExpoSpeechRecognitionModule as Recogniser, type ExpoSpeechRecognitionErrorCode, type ExpoSpeechRecognitionOptions } from 'expo-speech-recognition';
import { Platform } from 'react-native';

import { getSetting } from '@/db/settings';

import type { EarProblem, Ears } from './conversation';

const LANGUAGE = 'en-IN';
/** Problems that don't go away by trying again. Everything else is a pause, and he goes on listening. */
const FINAL: Partial<Record<ExpoSpeechRecognitionErrorCode, EarProblem>> = {
  'not-allowed': 'not-allowed', 'service-not-allowed': 'no-recogniser', 'language-not-supported': 'no-recogniser', 'audio-capture': 'failed', network: 'offline',
};
/** Android 12 and older can't listen on, so there he starts again after each sentence. */
const goesOn = Platform.OS !== 'android' || Number(Platform.Version) >= 33;

/** Whether this phone or browser can turn speech into text at all. */
export function canHear(): boolean { try { return Recogniser.isRecognitionAvailable(); } catch { return false; } }

/** The language this phone understands without sending the sound anywhere, or null. */
export async function onPhoneLanguage(): Promise<string | null> {
  try {
    if (Platform.OS === 'web' || !Recogniser.supportsOnDeviceRecognition()) return null;
    const { installedLocales } = await Recogniser.getSupportedLocales({});
    const has = installedLocales.map((l) => l.replace('_', '-'));
    return has.find((l) => l === LANGUAGE) ?? has.find((l) => l.startsWith('en-')) ?? null;
  } catch { return null; }
}

export type Access = 'ok' | 'ask' | 'denied';
const accessOf = (p: { granted: boolean; canAskAgain: boolean }): Access => (p.granted ? 'ok' : p.canAskAgain ? 'ask' : 'denied');
// A browser asks by itself, when he begins to listen.
export const micAccess = async (): Promise<Access> => (Platform.OS === 'web' ? 'ok' : accessOf(await Recogniser.getPermissionsAsync()));
export const askForMic = async (): Promise<Access> => (Platform.OS === 'web' ? 'ok' : accessOf(await Recogniser.requestPermissionsAsync()));

/** Some phones repeat the whole text at the end of a part, others only give the new part. */
const join = (a: string, b: string) => (!a ? b : !b ? a : b.toLowerCase().startsWith(a.toLowerCase()) ? b : `${a} ${b}`);

/**
 * Turns speech into text with the recogniser that Apple, Google or the browser provides. No sound is recorded or kept.
 * The recogniser needs a moment to stop before it can start again, so starts wait for the end of what ran before.
 */
export class PhoneEars implements Ears {
  private on: Parameters<Ears['start']>[0] | null = null;
  private running = false;
  private before = '';
  private now = '';
  private failures = 0;
  private late: ReturnType<typeof setTimeout> | null = null;
  private readonly subscriptions: { remove: () => void }[];

  /** `words` are names he should expect, such as someone's own exercises. */
  constructor(private readonly words: string[], private readonly onPhone: string | null) {
    this.subscriptions = [
      Recogniser.addListener('result', ({ isFinal, results }) => {
        const text = results[0]?.transcript.trim() ?? '';
        if (!this.on || this.turning) return;
        this.failures = 0;
        if (isFinal) { this.before = join(this.before, text); this.now = ''; } else this.now = text;
        const all = join(this.before, this.now);
        if (all) this.on.words(all);
      }),
      // From -2, which nobody can hear, to 10.
      Recogniser.addListener('volumechange', ({ value }) => { this.on?.level(Math.min(1, Math.max(0, (value + 1) / 9))); }),
      // A browser doesn't say how loud it is, only that someone began or stopped speaking.
      ...(Platform.OS === 'web' ? [Recogniser.addListener('speechstart', () => { this.on?.level(0.6); }), Recogniser.addListener('speechend', () => { this.on?.level(0); })] : []),
      Recogniser.addListener('error', ({ error }) => { if (error !== 'aborted' && error !== 'no-speech' && error !== 'speech-timeout') this.failed(FINAL[error]); }),
      Recogniser.addListener('end', () => { this.running = false; this.turning = false; if (this.late) clearTimeout(this.late); if (this.on) this.begin(); }),
    ];
  }
  /** True from asking the recogniser to stop until it has, so late words of an old turn don't end up in a new one. */
  private turning = false;

  private failed(problem: EarProblem | undefined) {
    if (!this.on || (!problem && ++this.failures < 5)) return;
    const { on } = this;
    this.on = null;
    on.lost(problem ?? 'failed');
  }

  start(on: Parameters<Ears['start']>[0]) {
    this.on = on; this.before = ''; this.now = ''; this.failures = 0;
    if (!this.running) { this.begin(); return; }
    this.halt();
  }
  stop() { this.on = null; if (this.running) this.halt(); }
  /** Lets go of the recogniser for good. */
  close() { this.stop(); for (const s of this.subscriptions) s.remove(); if (this.late) clearTimeout(this.late); }

  private halt() {
    if (this.turning) return;
    this.turning = true;
    // If the phone never says that it stopped, he goes on anyway.
    if (this.late) clearTimeout(this.late);
    this.late = setTimeout(() => { this.running = false; this.turning = false; if (this.on) this.begin(); }, 900);
    Recogniser.abort();
  }

  private begin() {
    this.before = join(this.before, this.now); this.now = '';
    const local = this.onPhone;
    const options: ExpoSpeechRecognitionOptions = {
      lang: local ?? LANGUAGE, interimResults: true, continuous: goesOn, maxAlternatives: 1, addsPunctuation: true, contextualStrings: ['Mo', ...this.words].slice(0, 100),
      requiresOnDeviceRecognition: !!local, volumeChangeEventOptions: { enabled: true, intervalMillis: 90 },
      // The iPhone takes his own voice out of what the microphone hears. The speaker and Bluetooth earphones both work.
      iosVoiceProcessingEnabled: getSetting('talk_interrupt', true), iosTaskHint: 'dictation',
      iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth'], mode: 'voiceChat' },
      // Otherwise Android would silence him whenever he listens.
      androidAudioFocus: false,
    };
    try { Recogniser.start(options); this.running = true; } catch { this.running = false; this.failed('failed'); }
  }
}
