import type { Session } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { getRepo } from '@/db';
import { openDb } from '@/db/client';
import { notifyChange, onChange } from '@/db/changes';
import { getSetting, loadSettings, setSetting } from '@/db/settings';
import { discardRecording } from '@/lib/recording';
import { removeAllVideoFiles } from '@/lib/videos';
import { clearMapCache } from '@/map/cache';

import { syncOnce, unsyncedRows, type Cursors } from './engine';
import { supabaseRemote } from './remote';
import { supabase } from './supabase';

export type SyncState = { status: 'off' | 'idle' | 'syncing' | 'error'; message?: string };

type Account = {
  /** False when this build was made without a backend. */
  available: boolean;
  ready: boolean;
  email: string | null;
  userId: string | null;
  /** The phone holds training that belongs to a different account. */
  conflict: boolean;
  sync: SyncState;
  signIn(email: string, password: string): Promise<string | null>;
  signUp(email: string, password: string): Promise<{ error: string | null; confirm: boolean }>;
  sendReset(email: string): Promise<string | null>;
  setPassword(password: string): Promise<string | null>;
  openLink(code: string): Promise<string | null>;
  /** Refuses to remove data from the phone while some of it exists nowhere else. */
  signOut(options: { removeData: boolean }): Promise<string | null>;
  deleteAccount(): Promise<string | null>;
  /** Drops what is on the phone and loads this account's data instead. */
  replaceLocalData(): Promise<void>;
  /** Deletes everything on this phone. Only for guests, because an account would download it again. */
  wipePhone(): Promise<void>;
  syncNow(): Promise<void>;
};

const AccountContext = createContext<Account | null>(null);
const NO_BACKEND = 'Accounts aren’t connected in this build.';

/** Says what happened and what to do, without repeating server jargon. */
function explain(error: { message: string; code?: string } | null): string | null {
  if (!error) return null;
  switch (error.code) {
    case 'invalid_credentials': return 'That email and password don’t match. Check both, or reset your password.';
    case 'email_not_confirmed': return 'Confirm your email first. Open the link we sent you.';
    case 'user_already_exists': return 'This email already has an account. Sign in instead.';
    case 'weak_password': return 'Choose a stronger password with at least 8 characters.';
    case 'same_password': return 'Choose a password you haven’t used before.';
    case 'over_email_send_rate_limit': return 'Too many emails sent. Wait a few minutes and try again.';
  }
  if (/fetch|network|Failed to/i.test(error.message)) return 'No connection. Your training is saved on this phone. Try again when you’re online.';
  return error.message;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [conflict, setConflict] = useState(false);
  const [sync, setSync] = useState<SyncState>({ status: 'off' });
  const running = useRef<Promise<void> | null>(null);
  const userId = session?.user.id ?? null;

  const syncNow = useCallback(async () => {
    if (!supabase || !userId) return;
    if (running.current) return running.current;
    const client = supabase;
    running.current = (async () => {
      // Never upload one person's training into another person's account.
      const owner = getSetting<string | null>('owner', null);
      if (owner && owner !== userId) { setConflict(true); setSync({ status: 'off' }); return; }
      setConflict(false);
      setSync({ status: 'syncing' });
      try {
        const db = await openDb();
        if (!owner) await setSetting('owner', userId, db);
        const result = await syncOnce(db, supabaseRemote(client), getSetting<Cursors>('cursors', {}));
        await setSetting('cursors', result.cursors, db);
        if (result.pulled) notifyChange();
        setSync(result.refused ? { status: 'error', message: `${result.refused === 1 ? 'One change' : `${result.refused} changes`} couldn’t be backed up. ${result.refused === 1 ? 'It’s' : 'They’re'} safe on this phone. Update the app, then sync again.` } : { status: 'idle' });
      } catch (error) {
        setSync({ status: 'error', message: explain(error as Error) ?? undefined });
      }
    })().finally(() => { running.current = null; });
    return running.current;
  }, [userId]);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); }, () => setReady(true));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  // Sync at sign-in, a moment after each change, and when the app comes back to the front.
  useEffect(() => {
    if (!userId) return;
    void syncNow();
    let timer: ReturnType<typeof setTimeout>;
    const stop = onChange(() => { clearTimeout(timer); timer = setTimeout(() => void syncNow(), 3000); });
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') void syncNow(); });
    return () => { stop(); clearTimeout(timer); app.remove(); };
  }, [userId, syncNow]);

  const value = useMemo<Account>(() => {
    const redirect = Platform.OS === 'web' ? `${globalThis.location?.origin}/auth-callback` : 'motion://auth-callback';
    const wipe = async () => {
      await running.current; // A download that is still going would put rows back.
      const appearance = getSetting('appearance', 'system');
      const db = await openDb();
      await discardRecording(); // Stops measuring as well.
      await removeAllVideoFiles();
      await clearMapCache().catch(() => undefined); // The personal data still has to go if the map doesn't answer.
      await (await getRepo()).wipe();
      await loadSettings(db);
      await setSetting('appearance', appearance, db);
      notifyChange();
    };
    return {
      available: !!supabase, ready, email: session?.user.email ?? null, userId, conflict: conflict && !!session, sync: session ? sync : { status: 'off' },
      async signIn(email, password) {
        if (!supabase) return NO_BACKEND;
        return explain((await supabase.auth.signInWithPassword({ email: email.trim(), password })).error);
      },
      async signUp(email, password) {
        if (!supabase) return { error: NO_BACKEND, confirm: false };
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirect } });
        return { error: explain(error), confirm: !error && !data.session };
      },
      async sendReset(email) {
        if (!supabase) return NO_BACKEND;
        return explain((await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${redirect}?next=password` })).error);
      },
      async setPassword(password) {
        if (!supabase) return NO_BACKEND;
        return explain((await supabase.auth.updateUser({ password })).error);
      },
      async openLink(code) {
        if (!supabase) return NO_BACKEND;
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        return error ? 'This link has expired or was opened on another device. Ask for a new one on this phone.' : null;
      },
      async signOut({ removeData }) {
        if (removeData) {
          if (await (await getRepo()).track()) return 'You’re still recording with GPS. Finish that first, so it isn’t lost.';
          await syncNow();
          if (await unsyncedRows(await openDb())) return 'Some training isn’t uploaded yet. Connect to the internet and try again, or keep the data on this phone.';
        }
        await supabase?.auth.signOut({ scope: 'local' });
        if (removeData) await wipe();
        return null;
      },
      async deleteAccount() {
        if (!supabase) return NO_BACKEND;
        await running.current;
        const { error } = await supabase.rpc('delete_my_account');
        if (error) return explain(error);
        await supabase.auth.signOut({ scope: 'local' });
        await wipe();
        return null;
      },
      async replaceLocalData() {
        await wipe();
        await syncNow();
      },
      wipePhone: wipe,
      syncNow,
    };
  }, [ready, session, userId, conflict, sync, syncNow]);

  return <AccountContext value={value}>{children}</AccountContext>;
}

export function useAccount(): Account {
  const account = use(AccountContext);
  if (!account) throw new Error('useAccount needs AccountProvider');
  return account;
}
