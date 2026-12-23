import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { sessionStore } from './sessionStore';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Null when this build has no backend. The app then works as a guest, on the phone only. */
export const supabase: SupabaseClient | null = url && key
  ? createClient(url, key, {
      auth: { storage: sessionStore, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
    })
  : null;

// A phone pauses timers in the background, so refresh the login only while the app is open.
if (supabase && Platform.OS !== 'web') {
  const auth = supabase.auth;
  AppState.addEventListener('change', (state) => void (state === 'active' ? auth.startAutoRefresh() : auth.stopAutoRefresh()));
}
