import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { DEFAULT_VOICE, voiceOf } from '@/content/voices';
import { getRepo, type ChatMessage } from '@/db';
import { getSetting, setSetting } from '@/db/settings';
import { KEPT_PACES, type Pace } from '@/domain/talk';
import type { History } from '@/domain/today';
import { notSaved } from '@/lib/confirm';

import { answer, type AskAloud } from './brain';
import { Conversation } from './conversation';
import { PhoneEars } from './ears';
import { MoMouth, readyToTalk } from './mouth';
import { callServer, readAnswer } from './stream';

const askAloud: AskAloud = async (body, signal) => {
  const response = await callServer('coach', body, signal);
  return response?.body ? readAnswer(response.body as ReadableStream<Uint8Array>) : null;
};

/** Names he should expect to hear: the person's own exercises, and what they trained last. */
function namesIn({ library, sets }: History): string[] {
  const recent = [...new Set(sets.slice(-200).map((s) => s.step_id))].flatMap((id) => library.find(id)?.title ?? []);
  return [...new Set([...library.all.filter((e) => e.own).map((e) => e.title), ...recent])];
}

/**
 * One conversation for as long as its screen is open. It begins with a hello, and ends when the screen is left or the
 * app goes to the background, so the microphone is never open where nobody sees it.
 */
export function useTalk(history: History, messages: readonly ChatMessage[], onPhone: string | null, chooseVoice: () => void) {
  const latest = useRef({ history, chooseVoice });
  useEffect(() => { latest.current = { history, chooseVoice }; });

  const [talk] = useState(() => {
    const mouth = new MoMouth(), ears = new PhoneEars(namesIn(history), onPhone);
    const conversation = new Conversation({
      ears, mouth,
      answer: (text, said, voice, signal) => answer({ text, history: latest.current.history, messages: said, voice, signal }, getSetting('ai_coach', false) ? askAloud : null),
      save: (message) => { if (getSetting('talk_keep', true)) void getRepo().then((repo) => repo.addChat(message)).catch(() => undefined); },
      settings: { voice: () => voiceOf(getSetting<string>('talk_voice', DEFAULT_VOICE)).id, setVoice: (v) => void setSetting('talk_voice', v).catch(notSaved), interrupt: () => getSetting('talk_interrupt', true) },
      measured: (pace) => void setSetting('talk_paces', [...getSetting<Pace[]>('talk_paces', []), pace].slice(-KEPT_PACES)).catch(() => undefined),
      chooseVoice: () => latest.current.chooseVoice(),
    }, messages);
    return { conversation, ears, mouth };
  });
  const { conversation, ears, mouth } = talk;
  const now = useSyncExternalStore(conversation.subscribe, conversation.snapshot, conversation.snapshot);

  useEffect(() => {
    let gone = false;
    void mouth.wake();
    void activateKeepAwakeAsync('talk').catch(() => undefined);
    void readyToTalk(true).then(() => {
      if (gone) return;
      const { hello } = voiceOf(conversation.snapshot().voice);
      // The first conversation starts with the first hello, and later ones take turns.
      const count = getSetting('talk_count', 0);
      void setSetting('talk_count', count + 1).catch(() => undefined);
      conversation.start(hello[count % hello.length]!);
    });
    const app = AppState.addEventListener('change', (state) => { if (state === 'background') conversation.end(); });
    return () => {
      gone = true;
      app.remove(); conversation.end(); ears.close();
      void readyToTalk(false); void deactivateKeepAwake('talk').catch(() => undefined);
    };
  }, [conversation, ears, mouth]);

  // Another screen on top means that nobody is looking at him, so he stops. The voice may have been changed there.
  const focused = useIsFocused(), away = useRef(false);
  useEffect(() => {
    if (!focused) { away.current = true; conversation.end(); return; }
    if (!away.current) return;
    away.current = false;
    void readyToTalk(true).then(() => {
      const voice = voiceOf(getSetting<string>('talk_voice', DEFAULT_VOICE)).id;
      if (voice !== conversation.snapshot().voice) conversation.setVoice(voice);
    });
  }, [focused, conversation]);
  return { now, conversation };
}
