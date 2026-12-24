import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

import { goBack } from '@/design/ui';

import { confirm } from './confirm';

/** Android's back button does what the back arrow on the screen does. */
export function useBackButton(back: () => void) {
  const latest = useRef(back);
  useEffect(() => { latest.current = back; });
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return undefined;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { latest.current(); return true; });
    return () => listener.remove();
  }, []));
}

/** Leaves a form, and asks first when something was typed that would be lost. */
export function useLeaveForm(values: unknown): () => void {
  const now = JSON.stringify(values);
  const start = useRef(now);
  const leave = async () => {
    if (now === start.current || await confirm('Leave without saving?', 'What you changed here is lost.', 'Leave')) goBack();
  };
  const back = () => void leave();
  useBackButton(back);
  return back;
}
