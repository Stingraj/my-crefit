import { encode, upsertRow } from '@/db/repo';
import { SYNCED, SYNCED_TABLES, type SyncedTable } from '@/db/schema';
import type { Db, Row } from '@/db/types';

/** What the engine needs from a server. Rows travel as plain JSON objects. */
export type Remote = {
  push(table: SyncedTable, rows: Record<string, unknown>[]): Promise<void>;
  /** Rows stamped by the server at or after `since`, oldest first. */
  pull(table: SyncedTable, since: string | null, offset: number, limit: number): Promise<(Record<string, unknown> & { id: string; synced_at: string; updated_at: string })[]>;
};

export type Cursors = Partial<Record<SyncedTable, string>>;

const PAGE = 500;
/** Ask again for the last few seconds, in case a slow write finished out of order. Applying a row twice is harmless. */
const OVERLAP_MS = 10_000;

/** Postgres and JavaScript write the same moment differently, so compare moments and not text. */
const time = (value: unknown) => new Date(String(value)).getTime();
const iso = (value: unknown) => (value === null || value === undefined ? null : new Date(String(value)).toISOString());

function toRemote(table: SyncedTable, row: Row): Record<string, unknown> {
  const { dirty: _dirty, ...rest } = row;
  const out: Record<string, unknown> = { ...rest };
  for (const key of SYNCED[table].json) out[key] = JSON.parse(String(row[key]));
  for (const key of SYNCED[table].bool) out[key] = row[key] === 1;
  return out;
}

/** Only columns this version of the app knows, so an older app keeps syncing after the server has moved on. */
function toLocal(table: SyncedTable, row: Record<string, unknown>, columns: ReadonlySet<string>): Row {
  const rest = Object.fromEntries(Object.entries(row).filter(([key]) => columns.has(key)));
  for (const key of ['created_at', 'updated_at', 'deleted_at', 'started_at', 'finished_at', 'onboarded_at', 'worn_at']) if (key in rest) rest[key] = iso(rest[key]);
  return { ...encode(table, rest), dirty: 0 };
}

/**
 * Downloads changes, then uploads this phone's changes. Safe to repeat and safe to
 * interrupt: a row stays marked for upload until the server has it.
 */
export async function syncOnce(db: Db, remote: Remote, cursors: Cursors): Promise<{ cursors: Cursors; pulled: number; pushed: number }> {
  const next: Cursors = { ...cursors };
  let pulled = 0;
  let pushed = 0;

  for (const table of SYNCED_TABLES) {
    const columns = new Set((await db.all<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name));
    const since = cursors[table] ? new Date(time(cursors[table]) - OVERLAP_MS).toISOString() : null;
    for (let offset = 0; ; offset += PAGE) {
      const rows = await remote.pull(table, since, offset, PAGE);
      await db.transaction(async (tx) => {
        for (const row of rows) {
          if (table === 'profiles') await adoptProfileId(tx, row.id);
          const [mine] = await tx.all<{ updated_at: string }>(`SELECT updated_at FROM ${table} WHERE id = ?`, [row.id]);
          if (!mine || time(row.updated_at) > time(mine.updated_at)) {
            await upsertRow(tx, table, toLocal(table, row, columns));
            pulled++;
          } else if (table === 'exercises') await fillParts(tx, row);
        }
      });
      const last = rows.at(-1);
      if (last && (!next[table] || time(last.synced_at) > time(next[table]))) next[table] = last.synced_at;
      if (rows.length < PAGE) break;
    }
  }

  for (const table of SYNCED_TABLES) {
    for (;;) {
      const rows = await db.all(`SELECT * FROM ${table} WHERE dirty = 1 ORDER BY created_at LIMIT ${PAGE}`);
      if (!rows.length) break;
      await remote.push(table, rows.map((row) => toRemote(table, row)));
      await db.transaction(async (tx) => {
        // If the row changed again during the upload it stays marked.
        for (const row of rows) await tx.run(`UPDATE ${table} SET dirty = 0 WHERE id = ? AND updated_at = ?`, [row.id!, row.updated_at!]);
      });
      pushed += rows.length;
      if (rows.length < PAGE) break;
    }
  }
  return { cursors: next, pulled, pushed };
}

/** A phone that got a combo before it knew about parts takes them from the server, whichever of the two rows is newer. */
async function fillParts(tx: Db, row: Record<string, unknown> & { id: string }) {
  if (Array.isArray(row.parts) && row.parts.length) await tx.run("UPDATE exercises SET parts = ?, style = ? WHERE id = ? AND parts = '[]'", [JSON.stringify(row.parts), String(row.style ?? 'row'), row.id]);
}

/**
 * An account has one profile. Someone who set up this phone as a guest and then
 * signs in to an existing account has two, so the phone's copy takes the account's id.
 * The newer of the two then wins, like any other row.
 */
async function adoptProfileId(tx: Db, id: string) {
  const others = await tx.all<{ id: string }>('SELECT id FROM profiles WHERE id <> ? ORDER BY updated_at DESC', [id]);
  if (!others.length) return;
  const [exists] = await tx.all('SELECT id FROM profiles WHERE id = ?', [id]);
  if (exists) await tx.run('DELETE FROM profiles WHERE id <> ?', [id]);
  else {
    await tx.run('DELETE FROM profiles WHERE id NOT IN (?)', [others[0]!.id]);
    await tx.run('UPDATE profiles SET id = ? WHERE id = ?', [id, others[0]!.id]);
  }
}

/** Rows that exist only on this phone so far. */
export async function unsyncedRows(db: Db): Promise<number> {
  let count = 0;
  for (const table of SYNCED_TABLES) count += (await db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE dirty = 1`))[0]?.n ?? 0;
  return count;
}
