import { VOICES, type VoiceId } from '@/content/voices';

import { exercisesAreSafe, numbersAreKnown, topicOf, type Topic } from './chat';
import { seriousIn } from './serious';
import { wordsToDigits } from './speech';
import type { History } from './today';

/** What is going on in a spoken conversation. */
export type TalkState = 'idle' | 'listening' | 'processing' | 'thinking' | 'speaking' | 'interrupted' | 'error';
export type TalkEvent = 'listen' | 'heard' | 'think' | 'speak' | 'interrupt' | 'fail' | 'stop';

const NEXT: Record<TalkState, Partial<Record<TalkEvent, TalkState>>> = {
  idle: { listen: 'listening', think: 'thinking', speak: 'speaking' },
  listening: { heard: 'processing', think: 'thinking', speak: 'speaking' },
  processing: { listen: 'listening', think: 'thinking', speak: 'speaking' },
  thinking: { speak: 'speaking', listen: 'listening', interrupt: 'interrupted' },
  speaking: { listen: 'listening', think: 'thinking', interrupt: 'interrupted' },
  interrupted: { listen: 'listening', heard: 'processing', think: 'thinking', speak: 'speaking' },
  error: { listen: 'listening', think: 'thinking', speak: 'speaking' },
};
/** What comes next. Something that can't happen now changes nothing. Stopping and failing always work. */
export const nextState = (state: TalkState, event: TalkEvent): TalkState => (event === 'stop' ? 'idle' : event === 'fail' ? 'error' : NEXT[state][event] ?? state);

/** Things people say to steer the conversation itself. They work at once and are never sent anywhere. */
export type Command = { kind: 'stop' } | { kind: 'repeat' } | { kind: 'mute' } | { kind: 'bye' } | { kind: 'voice'; voice: VoiceId | null };

export function commandIn(text: string): Command | null {
  // “Change your voice, I want to die” is not about his voice.
  if (seriousIn(text)) return null;
  const t = text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:hey|ok|okay|please|mo|wait|sorry|now|can you|could you) )+/, '').replace(/(?: (?:please|now|mo|thanks|thank you))+$/, '');
  if (/^(stop|stop (talking|speaking|it|that)|be quiet|quiet|shut up|shush|hush|enough|thats enough|bas|chup)$/.test(t)) return { kind: 'stop' };
  if (/^(repeat|repeat (that|it|yourself)|say (that|it) again|what did you( just)? say|what was that|come again|pardon|once more|again|what)$/.test(t)) return { kind: 'repeat' };
  if (/^(mute|mute (yourself|the mic|the microphone|my mic|me)|stop listening|dont listen|turn off the (mic|microphone))$/.test(t)) return { kind: 'mute' };
  if (/^(bye|bye bye|goodbye|good bye|see you( later| tomorrow| soon)?|talk (to you )?later|good night|thats all|(end|stop|finish|close) (the |this )?(conversation|chat|call)|im done talking)$/.test(t)) return { kind: 'bye' };
  if (/\b(voice|voices|personality)\b/.test(t) || /^(switch|change|go) (back )?to \w+$/.test(t) || /^be (more )?(calm|playful|sunny)$/.test(t)) {
    const voice = VOICES.find((v) => new RegExp(`\\b${v.id}\\b`).test(t))?.id ?? null;
    if (voice || /\b(change|switch|different|another|other|choose|pick|new)\b.*\bvoices?\b/.test(t)) return { kind: 'voice', voice };
  }
  return null;
}

/** Questions the app answers exactly and at once from saved records, so they never need the AI. */
const EXACT: readonly Topic[] = ['count', 'streak', 'bedtime', 'reminder'];
export const answersItself = (text: string, h: History) => EXACT.includes(topicOf(text, h.library)) && /^\W*(how|what|whats|when|did|do|am|is|show|tell|remind|can|could|please)\b/i.test(text.replace(/[’']/g, ''));

/** Whether Mo may say this sentence: no number he can't know, also when it is written out, and no exercise that would hurt. */
export const maySay = (sentence: string, facts: readonly string[], question: string, h: History) => numbersAreKnown(wordsToDigits(sentence), facts, wordsToDigits(question)) && exercisesAreSafe(sentence, h);

/** One answer, measured in milliseconds from the end of what the person said. Null when it never came to that. */
export type Pace = {
  /** From the last word until the phone knew that they had finished. */
  heard: number | null;
  /** Until the first sentence was written. */
  written: number | null;
  /** Until Mo began to speak. */
  spoken: number | null;
  /** Until he had finished. */
  done: number | null;
  /** Bytes of speech that were loaded. */
  bytes: number; failed: boolean;
};
export const KEPT_PACES = 50;
const middle = (values: number[]) => { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)]! : null; };

/** The usual times of the last answers. Half of them were faster. */
export function usualPace(paces: readonly Pace[]) {
  const of = (key: 'heard' | 'written' | 'spoken' | 'done') => middle(paces.flatMap((p) => (p[key] === null || p.failed ? [] : [p[key]])));
  const loaded = paces.filter((p) => p.bytes > 0);
  return { answers: paces.length, heard: of('heard'), written: of('written'), spoken: of('spoken'), done: of('done'), failed: paces.filter((p) => p.failed).length, bytes: loaded.length ? Math.round(loaded.reduce((sum, p) => sum + p.bytes, 0) / loaded.length) : null };
}
