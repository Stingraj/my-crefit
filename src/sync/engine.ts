import { encode, upsertRow } from '@/db/repo';
import { columnsOf, NEW_COLUMNS, SYNCED, SYNCED_TABLES, type Columns, type SyncedTable } from '@/db/schema';
import type { Db, Row } from '@/db/types';

/** The server answered, but it won't take these rows or doesn't know this table. Trying again later doesn't help the other rows. */
export class Refused extends Error {
  /** `whole` when no row of this table can go up, so there is no point in looking for the bad one. */
  constructor(message: string, readonly whole = false) { super(message); }
}

/** The last row of a page. The next page starts right after it. */
export type Mark = { at: string; id: string };

/** What the engine needs from a server. Rows travel as plain JSON objects. */
export type Remote = {
  push(table: SyncedTable, rows: Record<string, unknown>[]): Promise<void>;
  /**
   * Rows stamped by the server at or after `since`, oldest first, or those right after `after`.
   * Counting rows instead would skip some when another phone uploads in between.
   */
  pull(table: SyncedTable, since: string | null, after: Mark | null, limit: number): Promise<(Record<string, unknown> & { id: string; synced_at: string; updated_at: string })[]>;
};

export type Cursors = Partial<Record<SyncedTable, string>>;

const PAGE = 500;
/** Ask again for the last few seconds, in case a slow write finished out of order. Applying a row twice is harmless. */
const OVERLAP_MS = 10_000;

/** Postgres and JavaScript write the same moment differently, so compare moments and not text. */
const time = (value: unknown) => new Date(String(value)).getTime();
const iso = (value: unknown) => (value === null || value === undefined ? null : new Date(String(value)).toISOString());

function toRemote(table: SyncedTable, row: Row, whole: ReadonlySet<string>): Record<string, unknown> {
  const { dirty: _dirty, ...rest } = row;
  const out: Record<string, unknown> = { ...rest };
  for (const key of SYNCED[table].json) out[key] = JSON.parse(String(row[key]));
  for (const key of SYNCED[table].bool) out[key] = row[key] === 1;
  // SQLite keeps 37.5 in a column for whole numbers. Postgres refuses it.
  for (const [key, value] of Object.entries(out)) if (typeof value === 'number' && whole.has(key)) out[key] = Math.round(value);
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
 * A row the server refuses stays on the phone and doesn't hold up the others.
 */
export async function syncOnce(db: Db, remote: Remote, cursors: Cursors): Promise<{ cursors: Cursors; pulled: number; pushed: number; refused: number }> {
  const next: Cursors = { ...cursors };
  let pulled = 0, pushed = 0, refused = 0;
  const [saved] = await db.all<{ value: string }>('SELECT value FROM settings WHERE key = ?', [NEW_COLUMNS]);
  const added = saved ? JSON.parse(saved.value) as Columns : {};

  for (const table of SYNCED_TABLES) {
    const info = await columnsOf(db, table);
    const columns = new Set(info.map((c) => c.name));
    const empty = info.filter((c) => added[table]?.includes(c.name));
    const since = cursors[table] ? new Date(time(cursors[table]) - OVERLAP_MS).toISOString() : null;
    for (let after: Mark | null = null; ;) {
      let rows: Awaited<ReturnType<Remote['pull']>>;
      try { rows = await remote.pull(table, since, after, PAGE); } catch (error) { if (error instanceof Refused) break; throw error; }
      await db.transaction(async (tx) => {
        for (const row of rows) {
          if (table === 'profiles' && await joinProfiles(tx, row, columns)) { pulled++; continue; }
          const [mine] = await tx.all<{ updated_at: string }>(`SELECT updated_at FROM ${table} WHERE id = ?`, [row.id]);
          if (!mine || time(row.updated_at) > time(mine.updated_at)) {
            await upsertRow(tx, table, toLocal(table, row, columns));
            pulled++;
          } else if (empty.length) {
            // This phone's row wins, but its new columns are still empty. A value chosen since the update stays.
            const theirs = toLocal(table, row, columns);
            for (const { name, dflt_value } of empty) if (theirs[name] !== undefined) await tx.run(`UPDATE ${table} SET ${name} = ? WHERE id = ? AND ${name} IS ${dflt_value ?? 'NULL'}`, [theirs[name], row.id]);
            pulled++;
          }
        }
      });
      const last = rows.at(-1);
      if (!last) break;
      if (!next[table] || time(last.synced_at) > time(next[table])) next[table] = last.synced_at;
      after = { at: last.synced_at, id: last.id };
      if (rows.length < PAGE) break;
    }
  }
  if (saved) await db.run('DELETE FROM settings WHERE key = ?', [NEW_COLUMNS]);

  for (const table of SYNCED_TABLES) {
    const whole = new Set((await columnsOf(db, table)).filter((c) => c.type === 'INTEGER').map((c) => c.name));
    let unknown = false;
    /** Looks for refused rows in halves, so one bad row among hundreds is found quickly. */
    const send = async (rows: Row[]): Promise<Row[]> => {
      try { await remote.push(table, rows.map((row) => toRemote(table, row, whole))); return []; } catch (error) {
        if (!(error instanceof Refused)) throw error;
        if (error.whole) unknown = true;
        if (rows.length === 1 || unknown) return rows;
        const half = Math.ceil(rows.length / 2);
        return [...await send(rows.slice(0, half)), ...await send(rows.slice(half))];
      }
    };
    for (let skip = 0; ;) {
      const rows = await db.all(`SELECT * FROM ${table} WHERE dirty = 1 ORDER BY created_at, rowid LIMIT ${PAGE} OFFSET ${skip}`);
      if (!rows.length) break;
      const bad = await send(rows);
      await db.transaction(async (tx) => {
        // If the row changed again during the upload it stays marked.
        for (const row of rows) if (!bad.includes(row)) await tx.run(`UPDATE ${table} SET dirty = 0 WHERE id = ? AND updated_at = ?`, [row.id!, row.updated_at!]);
      });
      pushed += rows.length - bad.length;
      if (unknown) {
        const [left] = await db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE dirty = 1`);
        refused += left!.n;
        break;
      }
      refused += bad.length;
      skip += bad.length;
      if (rows.length < PAGE) break;
    }
  }
  return { cursors: next, pulled, pushed, refused };
}

/**
 * An account has one profile. Someone who set up this phone as a guest and then signs in to an existing account has two.
 * The account's profile stays, because it holds more than the few answers a new phone asks for.
 * What hurts and a health condition are added to it, so nothing the user just said about safety gets lost.
 */
async function joinProfiles(tx: Db, row: Record<string, unknown> & { id: string }, columns: ReadonlySet<string>): Promise<boolean> {
  const [guest] = await tx.all<{ pain_areas: string; medical_flag: number }>('SELECT pain_areas, medical_flag FROM profiles WHERE id <> ? ORDER BY updated_at DESC', [row.id]);
  if (!guest) return false;
  await tx.run('DELETE FROM profiles WHERE id <> ?', [row.id]);
  if ((await tx.all('SELECT id FROM profiles WHERE id = ?', [row.id])).length) return false;
  const theirs = (row.pain_areas ?? []) as string[];
  const hurts = [...new Set([...theirs, ...JSON.parse(guest.pain_areas) as string[]])];
  const mine = toLocal('profiles', row, columns);
  const more = hurts.length > theirs.length || (guest.medical_flag === 1 && !row.medical_flag);
  await upsertRow(tx, 'profiles', more
    ? { ...mine, pain_areas: JSON.stringify(hurts), medical_flag: Number(guest.medical_flag === 1 || !!row.medical_flag), updated_at: new Date(Math.max(Date.now(), time(row.updated_at) + 1)).toISOString(), dirty: 1 }
    : mine);
  return true;
}

/** Rows that exist only on this phone so far. */
export async function unsyncedRows(db: Db): Promise<number> {
  let count = 0;
  for (const table of SYNCED_TABLES) count += (await db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE dirty = 1`))[0]?.n ?? 0;
  return count;
}
