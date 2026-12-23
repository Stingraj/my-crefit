import type { SupabaseClient } from '@supabase/supabase-js';

import type { Remote } from './engine';

/** Supabase as the sync target. Row security on the server decides what this user may touch. */
export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async push(table, rows) {
      const { error } = await client.from(table).upsert(rows, { onConflict: 'id' });
      if (error) throw new Error(`Upload of ${table} failed: ${error.message}`);
    },
    async pull(table, since, offset, limit) {
      let query = client.from(table).select('*').order('synced_at').order('id').range(offset, offset + limit - 1);
      if (since) query = query.gte('synced_at', since);
      const { data, error } = await query;
      if (error) throw new Error(`Download of ${table} failed: ${error.message}`);
      return data;
    },
  };
}
