import * as Speech from 'expo-speech';

import { getSetting, useSetting } from '@/db/settings';

/** Whether the coach speaks during a workout. Off until someone turns it on, because a phone that talks by itself is a surprise. */
export const useVoice = () => useSetting('voice', false);

/** Says something during a workout. What is new cuts off what is old. */
export function say(text: string) {
  if (!getSetting('voice', false)) return;
  void Speech.stop();
  Speech.speak(text, { language: 'en-IN' });
}

export const hush = () => { void Speech.stop(); };
