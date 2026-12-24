import type { ChatMessage } from '@/db';
import { supabase } from '@/sync/supabase';

const TIMEOUT = 30_000;

/** Asks the server for an AI answer. Null whenever there is none, and then the fixed rules answer. `messages` must come from `shareable`. */
export async function askAi(question: string, facts: string[], messages: readonly ChatMessage[]): Promise<string | null> {
  if (!supabase) return null;
  const recent = messages.map(({ role, body }) => ({ role, body }));
  try {
    const { data, error } = await supabase.functions.invoke<{ answer?: string }>('coach', { body: { question, facts, recent }, timeout: TIMEOUT });
    return error || typeof data?.answer !== 'string' ? null : data.answer.trim() || null;
  } catch { return null; }
}

/** Whether the server can give AI answers to the person who is signed in. */
export async function aiReady(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase.functions.invoke<{ ready?: boolean }>('coach', { body: { check: true }, timeout: TIMEOUT });
    return !error && data?.ready === true;
  } catch { return false; }
}
