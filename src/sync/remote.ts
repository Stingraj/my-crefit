import type { SupabaseClient } from '@supabase/supabase-js';

import { Refused, type Remote } from './engine';

/** Data that doesn't fit (Postgres classes 22 and 23), or a table or column this server doesn't have yet. Anything else, such as no connection, stops the sync until later. */
const badRow = (code: string | undefined) => /^(22|23)/.test(code ?? '');
const unknownTable = (code: string | undefined) => code === '42P01' || code === 'PGRST204' || code === 'PGRST205';
const failure = (text: string, code: string | undefined) => (badRow(code) || unknownTable(code) ? new Refused(text, unknownTable(code)) : new Error(text));

/** Supabase as the sync target. Row security on the server decides what this user may touch. */
export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async push(table, rows) {
      const { error } = await client.from(table).upsert(rows, { onConflict: 'id' });
      if (error) throw failure(`Upload of ${table} failed: ${error.message}`, error.code);
    },
    async pull(table, since, after, limit) {
      let query = client.from(table).select('*').order('synced_at').order('id').limit(limit);
      if (after) query = query.or(`synced_at.gt."${after.at}",and(synced_at.eq."${after.at}",id.gt."${after.id}")`);
      else if (since) query = query.gte('synced_at', since);
      const { data, error } = await query;
      if (error) throw failure(`Download of ${table} failed: ${error.message}`, error.code);
      return data;
    },
  };
}
