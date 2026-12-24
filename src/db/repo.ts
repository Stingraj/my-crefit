import type { TestId } from '@/domain/bodyCheck';
import type { Day } from '@/domain/dates';
import { toDay, weekOf } from '@/domain/dates';
import type { SetEntry } from '@/domain/evidence';
import { monthOf, type Challenge, type ChallengeKind } from '@/domain/rewards';
import { withDays, type RunPlan } from '@/domain/runPlan';
import { currentShoe, type DistanceGoal, type Shoe } from '@/domain/running';
import type { Running } from '@/domain/today';
import type { RaceId } from '@/content/runPlans';
import type { OwnExercise, SkillGoal } from '@/content/library';
import type { BodyPart, Equipment, LadderId, Rule } from '@/content/path';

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

export type PlanItem = { step_id: string; sets: number; amount: number; rest: number;
  /** What to do, when it differs from the lesson of the exercise. */
  note?: string };
export type Session = { id: string; day: Day; title: string; plan: PlanItem[]; started_at: string; finished_at: string | null; feeling: string | null;
  /** The pair in use when it started. Only means something when the session has a run in it. */
  shoe_id: string | null };
export type TrainingSet = SetEntry & { id: string; session_id: string; position: number };
export type Workout = { id: string; title: string; plan: PlanItem[] };
export type Note = { id: string; step_id: string; day: Day; body: string };
export type Video = { id: string; step_id: string; day: Day; file: string; created_at: string };
/** A finished session as it is typed in or corrected by hand. Sets without an id are new. */
export type SessionDraft = { title: string; day: Day; minutes: number; sets: (Omit<TrainingSet, 'id' | 'session_id' | 'position' | 'day'> & { id?: string })[] };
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

  async function update(table: SyncedTable, id: string, values: Record<string, unknown>, to: Db = db) {
    const row = encode(table, { ...values, updated_at: now().toISOString(), dirty: 1 });
    const keys = Object.keys(row);
    await to.run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => row[k]!), id]);
  }

  const remove = (table: SyncedTable, id: string, to: Db = db) => update(table, id, { deleted_at: now().toISOString() }, to);

  /** Adds the row, or changes it when it already has an id. */
  async function save(table: SyncedTable, id: string | null, values: Record<string, unknown>): Promise<string> {
    if (id) await update(table, id, values);
    const saved = id ?? await insert(table, values);
    changed();
    return saved;
  }

  const live = async <T>(table: SyncedTable, rest = '', params: Value[] = []) =>
    (await db.all(`SELECT * FROM ${table} WHERE deleted_at IS NULL ${rest}`, params)).map((row) => decode<T>(table, row));

  const sixHoursAgo = () => new Date(now().getTime() - 6 * 3_600_000).toISOString();

  const shoes = () => live<Shoe>('shoes', 'ORDER BY created_at');
  const shoeInUse = async () => currentShoe(await shoes())?.id ?? null;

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
      const id = await insert('training_sessions', { day: toDay(now()), title, plan, started_at: now().toISOString(), shoe_id: await shoeInUse() });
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

    /** Exercises added while training. */
    async changePlan(id: string, plan: PlanItem[]) {
      await update('training_sessions', id, { plan });
      changed();
    },
    /**
     * Saves a session that was typed in or corrected by hand, all of it or nothing.
     * Records are never stored, so every screen is right again as soon as this is done.
     */
    async saveSession(id: string | null, draft: SessionDraft): Promise<string> {
      const old = id ? await repo.session(id) : null;
      if (id && !old) throw new Error('This session was deleted.');
      const before = id ? await repo.sets(id) : [];
      // Noon stands for "some time that day" when a session is typed in afterwards.
      const time = old ? new Date(old.started_at) : draft.day === toDay(now()) ? new Date(now().getTime() - draft.minutes * 60_000) : new Date(`${draft.day}T12:00:00`);
      const started = old && old.day !== draft.day ? new Date(`${draft.day}T${time.toTimeString().slice(0, 8)}`) : time;
      const session = { title: draft.title, day: draft.day, started_at: started.toISOString(), finished_at: new Date(started.getTime() + draft.minutes * 60_000).toISOString() };
      const shoe = await shoeInUse();
      let saved = id ?? '';
      await db.transaction(async (tx) => {
        if (id) await update('training_sessions', id, session, tx);
        else saved = await insert('training_sessions', { ...session, shoe_id: shoe }, tx);
        const kept = new Set(draft.sets.map((s) => s.id));
        for (const set of before) if (!kept.has(set.id)) await remove('training_sets', set.id, tx);
        for (const [position, { id: setId, ...values }] of draft.sets.entries()) {
          const row = { ...values, session_id: saved, day: draft.day, position };
          const was = before.find((s) => s.id === setId);
          if (!was) await insert('training_sets', row, tx);
          else if (Object.entries(row).some(([key, value]) => was[key as keyof TrainingSet] !== value)) await update('training_sets', was.id, row, tx);
        }
      });
      changed();
      return saved;
    },

    /** Every recorded set, oldest first. Records and progress are worked out from this. */
    async sets(sessionId?: string): Promise<TrainingSet[]> {
      return sessionId
        ? live<TrainingSet>('training_sets', 'AND session_id = ? ORDER BY position, created_at', [sessionId])
        : live<TrainingSet>('training_sets', 'ORDER BY day, created_at, position');
    },
    async addSet(set: Omit<TrainingSet, 'id' | 'day'>): Promise<string> {
      const session = await repo.session(set.session_id);
      const id = await insert('training_sets', { ...set, day: session?.day ?? toDay(now()) });
      changed();
      return id;
    },
    async deleteSet(id: string) {
      await remove('training_sets', id);
      changed();
    },

    /** What the user chose for running. How far along they are is worked out from the sets. */
    async running(): Promise<Running> {
      const [plans, goals, challenges, pairs] = await Promise.all([
        live<RunPlan>('run_plans', 'ORDER BY created_at DESC'), live<DistanceGoal>('distance_goals', 'ORDER BY from_day, updated_at'), live<Challenge>('run_challenges', 'ORDER BY updated_at'), shoes(),
      ]);
      return { plans, goals, challenges, shoes: pairs };
    },
    /** Starts a plan, usually today, and ends the one before it. */
    async startRunPlan(race: RaceId, days: number[], long: number, from = toDay(now())) {
      const today = toDay(now());
      const old = (await live<RunPlan>('run_plans')).filter((p) => !p.ended_on);
      await db.transaction(async (tx) => {
        for (const plan of old) await update('run_plans', plan.id, { ended_on: today }, tx);
        await insert('run_plans', { race, started_on: from, schedule: [{ from, days, long }], ended_on: null }, tx);
      });
      changed();
    },
    /** New running days count from today. What lies behind stays as it was planned. */
    async changeRunDays(id: string, days: number[], long: number) {
      const [plan] = await live<RunPlan>('run_plans', 'AND id = ?', [id]);
      if (!plan) throw new Error('This plan was deleted.');
      await update('run_plans', id, { schedule: withDays(plan, toDay(now()), days, long) });
      changed();
    },
    /** Ends every open plan. There can be two when two phones each started one. */
    async endRunPlan() {
      for (const plan of await live<RunPlan>('run_plans')) if (!plan.ended_on) await update('run_plans', plan.id, { ended_on: toDay(now()) });
      changed();
    },
    /** The goal from this week on. 0 means no goal. */
    async saveWeeklyGoal(metres: number) {
      const from_day = weekOf(toDay(now()))[0]!;
      const [first] = await live<{ id: string }>('distance_goals', 'AND from_day = ? ORDER BY updated_at DESC', [from_day]);
      await save('distance_goals', first?.id ?? null, { from_day, metres });
    },
    /** One challenge of each kind for this month. */
    async saveChallenge(kind: ChallengeKind, target: number) {
      const month = monthOf(toDay(now()));
      const [first] = await live<{ id: string }>('run_challenges', 'AND month = ? AND kind = ? ORDER BY updated_at DESC', [month, kind]);
      await save('run_challenges', first?.id ?? null, { month, kind, target });
    },
    /** Removes a challenge, together with a second one of its kind from another phone. */
    async deleteChallenge(id: string) {
      const all = await live<Challenge>('run_challenges');
      const gone = all.find((c) => c.id === id);
      for (const c of all) if (gone && c.month === gone.month && c.kind === gone.kind) await remove('run_challenges', c.id);
      changed();
    },
    /** A new pair is put to use at once. */
    saveShoe: (id: string | null, values: Pick<Shoe, 'name' | 'start_metres' | 'limit_metres'>) => save('shoes', id, id ? values : { ...values, worn_at: now().toISOString(), retired_on: null }),
    async wearShoe(id: string) {
      await update('shoes', id, { worn_at: now().toISOString(), retired_on: null });
      changed();
    },
    async retireShoe(id: string) {
      await update('shoes', id, { retired_on: toDay(now()) });
      changed();
    },
    async deleteShoe(id: string) {
      await remove('shoes', id);
      changed();
    },
    async setSessionShoe(sessionId: string, shoeId: string | null) {
      await update('training_sessions', sessionId, { shoe_id: shoeId });
      changed();
    },

    /** The user's own exercises and tricks, with removed ones, so old sessions keep their names. */
    async ownExercises(): Promise<OwnExercise[]> {
      return (await db.all('SELECT * FROM exercises ORDER BY created_at')).map((row) => decode<OwnExercise>('exercises', row));
    },
    saveExercise: (id: string | null, values: Omit<OwnExercise, 'id' | 'deleted_at'>) => save('exercises', id, values),
    async deleteExercise(id: string) {
      await remove('exercises', id);
      changed();
    },

    /** The user's own targets for built-in skills. The newest wins if two phones each made one. */
    async skillGoals(): Promise<SkillGoal[]> {
      return live<SkillGoal>('skill_goals', 'ORDER BY updated_at');
    },
    async saveSkillGoal(stepId: string, rule: Rule | null) {
      const [first, ...extra] = await live<{ id: string }>('skill_goals', 'AND step_id = ? ORDER BY updated_at DESC', [stepId]);
      if (rule) await save('skill_goals', first?.id ?? null, { step_id: stepId, rule });
      for (const row of rule ? extra : [first, ...extra]) if (row) await remove('skill_goals', row.id);
      changed();
    },

    async workouts(): Promise<Workout[]> {
      return live<Workout>('workouts', 'ORDER BY created_at');
    },
    saveWorkout: (id: string | null, values: Omit<Workout, 'id'>) => save('workouts', id, values),
    async deleteWorkout(id: string) {
      await remove('workouts', id);
      changed();
    },

    async notes(stepId: string): Promise<Note[]> {
      return live<Note>('notes', 'AND step_id = ? ORDER BY day DESC, created_at DESC', [stepId]);
    },
    saveNote: (id: string | null, stepId: string, body: string) => save('notes', id, id ? { body } : { step_id: stepId, day: toDay(now()), body }),
    async deleteNote(id: string) {
      await remove('notes', id);
      changed();
    },

    /** Practice videos. Only the file name is kept here, and neither ever leaves the phone. */
    async videos(stepId?: string): Promise<Video[]> {
      return stepId ? db.all<Video>('SELECT * FROM videos WHERE step_id = ? ORDER BY created_at DESC', [stepId]) : db.all<Video>('SELECT * FROM videos ORDER BY created_at DESC');
    },
    async addVideo(id: string, stepId: string, file: string) {
      await db.run('INSERT INTO videos (id, step_id, day, file, created_at) VALUES (?, ?, ?, ?, ?)', [id, stepId, toDay(now()), file, now().toISOString()]);
      changed();
    },
    async deleteVideo(id: string) {
      await db.run('DELETE FROM videos WHERE id = ?', [id]);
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
        if (table === 'exercises') { out[table] = await repo.ownExercises(); continue; } // Old sets still point to removed ones.
        out[table] = (await live<Record<string, unknown>>(table)).map(({ dirty: _dirty, deleted_at: _deleted, ...row }) => row);
      }
      return { app: 'MOTION', exported_at: now().toISOString(), ...out };
    },
    /** Removes all personal data from this phone. Does not touch the account. */
    async wipe() {
      await db.transaction(async (tx) => {
        for (const table of (Object.keys(SYNCED) as SyncedTable[]).reverse()) await tx.run(`DELETE FROM ${table}`);
        await tx.run('DELETE FROM videos');
        await tx.run('DELETE FROM gps_check_points');
        await tx.run('DELETE FROM settings');
      });
      changed();
    },
  };
  return repo;
}

export type Repo = ReturnType<typeof createRepo>;
