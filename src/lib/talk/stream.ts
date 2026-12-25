import { fetch } from 'expo/fetch';

import { supabase } from '@/sync/supabase';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Calls one of MOTION's own server functions as the person who is signed in. Null for a guest, or when the server says no. */
export async function callServer(name: 'coach' | 'speak', body: object, signal: AbortSignal): Promise<Response | null> {
  if (!supabase || !url || !key) return null;
  const { data } = await supabase.auth.getSession();
  if (!data.session || signal.aborted) return null;
  // React Native's own fetch can't hand over an answer while it is still arriving. Expo's can.
  const answer = await fetch(`${url}/functions/v1/${name}`, {
    method: 'POST', signal, body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', apikey: key, authorization: `Bearer ${data.session.access_token}` },
  });
  return answer.ok ? (answer as unknown as Response) : null;
}

type Line = { text?: string; done?: true; error?: string };

/** The pieces of an answer as they arrive, one line of JSON each. Throws when it breaks off before its end. */
export async function* readAnswer(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader(), decoder = new TextDecoder();
  let rest = '', whole = false;
  try {
    while (!whole) {
      const { value, done } = await reader.read();
      rest += value ? decoder.decode(value, { stream: true }) : '';
      const lines = rest.split('\n');
      rest = lines.pop()!;
      for (const line of lines) {
        if (!line.trim()) continue;
        const piece = JSON.parse(line) as Line;
        if (piece.error) throw new Error(piece.error);
        if (piece.text) yield piece.text;
        if (piece.done) whole = true;
      }
      if (done) break;
    }
    if (!whole) throw new Error('broken');
  } finally { void reader.cancel().catch(() => undefined); }
}
