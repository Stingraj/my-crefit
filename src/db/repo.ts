import type { TestId } from '@/domain/bodyCheck';
import type { Day } from '@/domain/dates';
import { toDay } from '@/domain/dates';
import type { SetEntry } from '@/domain/evidence';
import type { BodyPart, Equipment, LadderId } from '@/content/path';

import { SYNCED, type SyncedTable } from './schema';
import type { Db, Row, Value } from './types';

export type Goal = 'strength' | 'skills' | 'running' | 'mobility' | 'consistency';
export type Diet = 'vegetarian' | 'vegan' | 'eggs' | 'non_vegetarian';
export type Experience = 'new' | 'some' | 'regular';

export type Profile = {
  id: string; name: string; goals: Goal[]; experience: Experience; minutes_per_day: number; days_per_week: number;
  equipment: Equipment[]; diet: Diet; food_budget_inr: number | null; pain_areas: BodyPart[]; medical_flag: boolean;
  water_target_ml: number; skill_names: Partial<Record<LadderId, string>>; onboarded_at: string | null; updated_at: string;
};

export type PlanItem = { step_id: string; sets: number; amount: number; rest: number };
export type Session = { id: string; day: Day; title: string; plan: PlanItem[]; started_at: string; finished_at: string | null; feeling: string | null };
export type TrainingSet = SetEntry & { id: string; session_id: string; position: number };
export type BodyCheck = { id: string; day: Day; finished_at: string | null; results: { test: TestId; value: number | null; pain: boolean }[] };

/** Turns a stored row into app values: JSON text into objects, 0 and 1 into booleans. */
export function decode<T>(table: SyncedTable, row: Row): T {
  const out: Record<string, unknown> = { ...row };
  for (const key of SYNCED[table].json) out[key] = JSON.parse(String(row[key] ?? 'null'));
  for (const key of SYNCED[table].bool) out[key] = row[key] === 1;
  return out as T;
}

export function encode(table: SyncedTable, values: Record<string, unknown>): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue;
    out[key] = (SYNCED[table].json as readonly string[]).includes(key) ? JSON.stringify(value)
      : typeof value === 'boolean' ? Number(value) : (value as Value);
  }
  return out;
}

export async function upsertRow(db: Db, table: SyncedTable, row: Row) {
  const keys = Object.keys(row);
  const updates = keys.filter((k) => k !== 'id' && k !== 'created_at').map((k) => `${k} = excluded.${k}`).join(', ');
  await db.run(
    `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET ${updates}`,
    keys.map((k) => row[k]!),
  );
}

/** All reads and writes of the user's own data. Every write marks the row for upload. */
export function createRepo(db: Db, tools: { newId: () => string; now?: () => Date; changed?: () => void }) {
  const now = tools.now ?? (() => new Date());
  const changed = tools.changed ?? (() => undefined);

  async function insert(table: SyncedTable, values: Record<string, unknown>, to: Db = db): Promise<string> {
    const id = (values.id as string | undefined) ?? tools.newId();
    const at = now().toISOString();
    await upsertRow(to, table, encode(table, { ...values, id, created_at: at, updated_at: at, deleted_at: null, dirty: 1 }));
    return id;
  }

  async function update(table: SyncedTable, id: string, values: Record<string, unknown>) {
    const row = encode(table, { ...values, updated_at: now().toISOString(), dirty: 1 });
    const keys = Object.keys(row);
    await db.run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => row[k]!), id]);
  }

  const live = async <T>(table: SyncedTable, rest = '', params: Value[] = []) =>
    (await db.all(`SELECT * FROM ${table} WHERE deleted_at IS NULL ${rest}`, params)).map((row) => decode<T>(table, row));

  const sixHoursAgo = () => new Date(now().getTime() - 6 * 3_600_000).toISOString();

  const repo = {
    async profile(): Promise<Profile | null> {
      return (await live<Profile>('profiles', 'ORDER BY updated_at DESC LIMIT 1'))[0] ?? null;
    },
    async saveProfile(values: Partial<Omit<Profile, 'id' | 'updated_at'>>) {
      const current = await repo.profile();
      if (current) await update('profiles', current.id, values);
      else await insert('profiles', values);
      changed();
    },

    async bodyChecks(): Promise<BodyCheck[]> {
      const checks = await live<Omit<BodyCheck, 'results'>>('body_checks', 'AND finished_at IS NOT NULL ORDER BY finished_at DESC');
      const results = await live<BodyCheck['results'][number] & { body_check_id: string }>('body_check_results');
      return checks.map((c) => ({ ...c, results: results.filter((r) => r.body_check_id === c.id).map(({ test, value, pain }) => ({ test, value, pain })) }));
    },
    async saveBodyCheck(results: BodyCheck['results']): Promise<string> {
      let id = '';
      await db.transaction(async (tx) => {
        id = await insert('body_checks', { day: toDay(now()), finished_at: now().toISOString() }, tx);
        for (const result of results) await insert('body_check_results', { body_check_id: id, ...result }, tx);
      });
      changed();
      return id;
    },
    async deleteBodyCheck(id: string) {
      const at = now().toISOString();
      await db.transaction(async (tx) => {
        await tx.run('UPDATE body_check_results SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE body_check_id = ?', [at, at, id]);
        await tx.run('UPDATE body_checks SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE id = ?', [at, at, id]);
      });
      changed();
    },

    /** Finished sessions that contain at least one set, newest first. */
    async sessions(): Promise<Session[]> {
      return live<Session>('training_sessions', `AND finished_at IS NOT NULL
        AND EXISTS (SELECT 1 FROM training_sets s WHERE s.session_id = training_sessions.id AND s.deleted_at IS NULL) ORDER BY started_at DESC`);
    },
    async session(id: string): Promise<Session | null> {
      return (await live<Session>('training_sessions', 'AND id = ?', [id]))[0] ?? null;
    },
    /** A session that can still go on, for example after the app was closed. It may cross midnight. */
    async openSession(): Promise<Session | null> {
      return (await live<Session>('training_sessions', 'AND finished_at IS NULL AND (day = ? OR started_at > ?) ORDER BY started_at DESC LIMIT 1', [toDay(now()), sixHoursAgo()]))[0] ?? null;
    },
    async startSession(title: string, plan: PlanItem[]): Promise<string> {
      const id = await insert('training_sessions', { day: toDay(now()), title, plan, started_at: now().toISOString() });
      changed();
      return id;
    },
    /** Sessions left open on an earlier day end at their last saved set. Empty ones are removed. */
    async closeOldSessions() {
      const old = await live<Session>('training_sessions', 'AND finished_at IS NULL AND day < ? AND started_at <= ?', [toDay(now()), sixHoursAgo()]);
      for (const { id } of old) {
        const [last] = await live<{ created_at: string }>('training_sets', 'AND session_id = ? ORDER BY created_at DESC LIMIT 1', [id]);
        await update('training_sessions', id, last ? { finished_at: last.created_at } : { deleted_at: now().toISOString() });
      }
      if (old.length) changed();
    },
    async finishSession(id: string, feeling: string | null) {
      await update('training_sessions', id, { finished_at: now().toISOString(), feeling });
      changed();
    },
    async rateSession(id: string, feeling: string) {
      await update('training_sessions', id, { feeling });
      changed();
    },
    async deleteSession(id: string) {
      const at = now().toISOString();
      await db.transaction(async (tx) => {
        await tx.run('UPDATE training_sets SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE session_id = ? AND deleted_at IS NULL', [at, at, id]);
        await tx.run('UPDATE training_sessions SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE id = ?', [at, at, id]);
      });
      changed();
    },

    /** Every recorded set, oldest first. Records and progress are worked out from this. */
    async sets(sessionId?: string): Promise<TrainingSet[]> {
      return sessionId
        ? live<TrainingSet>('training_sets', 'AND session_id = ? ORDER BY position, created_at', [sessionId])
        : live<TrainingSet>('training_sets', 'ORDER BY created_at');
    },
    async addSet(set: Omit<TrainingSet, 'id' | 'day'>): Promise<string> {
      const session = await repo.session(set.session_id);
      const id = await insert('training_sets', { ...set, day: session?.day ?? toDay(now()) });
      changed();
      return id;
    },
    async deleteSet(id: string) {
      await update('training_sets', id, { deleted_at: now().toISOString() });
      changed();
    },

    async water(day: Day): Promise<number> {
      const [row] = await db.all<{ ml: number | null }>('SELECT SUM(ml) AS ml FROM water_logs WHERE deleted_at IS NULL AND day = ?', [day]);
      return row?.ml ?? 0;
    },
    async addWater(ml: number) {
      await insert('water_logs', { day: toDay(now()), ml });
      changed();
    },
    async undoWater() {
      const [last] = await db.all<{ id: string }>('SELECT id FROM water_logs WHERE deleted_at IS NULL AND day = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', [toDay(now())]);
      if (last) await update('water_logs', last.id, { deleted_at: now().toISOString() });
      changed();
    },

    /** Everything the app knows about the user, for the export in Profile. */
    async exportAll() {
      const out: Record<string, unknown[]> = {};
      for (const table of Object.keys(SYNCED) as SyncedTable[]) {
        out[table] = (await live<Record<string, unknown>>(table)).map(({ dirty: _dirty, deleted_at: _deleted, ...row }) => row);
      }
      return { app: 'MOTION', exported_at: now().toISOString(), ...out };
    },
    /** Removes all personal data from this phone. Does not touch the account. */
    async wipe() {
      await db.transaction(async (tx) => {
        for (const table of (Object.keys(SYNCED) as SyncedTable[]).reverse()) await tx.run(`DELETE FROM ${table}`);
        await tx.run('DELETE FROM gps_check_points');
        await tx.run('DELETE FROM settings');
      });
      changed();
    },
  };
  return repo;
}

export type Repo = ReturnType<typeof createRepo>;
