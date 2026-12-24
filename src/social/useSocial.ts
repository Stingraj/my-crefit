import { useFocusEffect } from 'expo-router';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useAccount } from '@/sync/account';
import { supabase } from '@/sync/supabase';

import { createSocial, type Person, type Social } from './api';

/** Friends for the signed-in account, or null for guests and while the phone holds someone else's training. */
export function useSocial(): Social | null {
  const { userId, conflict } = useAccount();
  return useMemo(() => (supabase && userId && !conflict ? createSocial(supabase, userId) : null), [userId, conflict]);
}

type Friends = { social: Social; me: Person; /** Reads your own card again after it changed. */ reloadMe: () => Promise<void> };
export const FriendsContext = createContext<Friends | null>(null);

/** Inside the Friends screens there is always an account with a username. */
export function useFriends(): Friends {
  const friends = use(FriendsContext);
  if (!friends) throw new Error('useFriends needs the Friends layout');
  return friends;
}

const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

/** Says what to do about a request that failed. A code means that the server answered. */
export const explain = (error: Error & { code?: string }) =>
  (error.message === 'Too many comments' ? 'That’s a lot of comments in a short time. Wait ten minutes, then go on.' : error.code ? 'The server couldn’t do this. Try again in a moment.' : 'No connection. Friends need the internet. Try again when you’re online.');

/** Reads from the server each time the screen comes to the front or `key` changes. Keeps the last answer while it reads again. */
export function useServer<T>(read: () => Promise<T>, key?: string | number): { data: T | undefined; error: Error | null; reload: () => Promise<void> } {
  const [state, setState] = useState<{ data: T | undefined; error: Error | null }>({ data: undefined, error: null });
  const reader = useRef(read);
  useEffect(() => { reader.current = read; });
  const run = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++run.current;
    try {
      const data = await reader.current();
      if (mine === run.current) setState({ data, error: null });
    } catch (error) {
      if (mine === run.current) setState((s) => ({ ...s, error: toError(error) }));
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void reload();
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') void reload(); });
    return () => { app.remove(); run.current++; };
  }, [reload, key]));
  return { ...state, reload };
}

/** Runs one change at a time and keeps the reason when it failed. Resolves to whether it worked. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const act = async (work: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setFailed(null);
    try { await work(); return true; } catch (error) { setFailed(explain(toError(error))); return false; } finally { setBusy(false); }
  };
  return { busy, failed, act };
}
