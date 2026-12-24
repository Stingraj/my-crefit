/** Real accounts on the local Supabase from `npx supabase start`. Never a real project. */
import { execFileSync } from 'node:child_process';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabase = (...args: string[]) => execFileSync('npx', ['supabase', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

const env = JSON.parse(supabase('status', '-o', 'json')) as { API_URL: string; PUBLISHABLE_KEY: string };
if (!/127\.0\.0\.1|localhost/.test(env.API_URL)) throw new Error('These tests only run against a local Supabase.');

export const newClient = () => createClient(env.API_URL, env.PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const people: SupabaseClient[] = [];

export async function person() {
  const client = newClient();
  const email = `test-${crypto.randomUUID()}@example.com`;
  const { data, error } = await client.auth.signUp({ email, password: 'correct-horse-battery' });
  if (error || !data.session) throw new Error(error?.message ?? 'Local sign-up needs email confirmation turned off');
  people.push(client);
  return { client, email, id: data.user!.id };
}

export const removeEveryone = async () => { await Promise.all(people.splice(0).map((client) => client.rpc('delete_my_account'))); };

/** Reads as the database's owner, the way the Supabase dashboard does. */
export const asOwner = <T,>(sql: string): T[] => {
  const out = JSON.parse(supabase('db', 'query', '-o', 'json', sql)) as T[] | { rows: T[] };
  return Array.isArray(out) ? out : out.rows;
};
