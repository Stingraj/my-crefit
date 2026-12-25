import type { TestId } from '@/domain/bodyCheck';
import type { Day } from '@/domain/dates';
import { toDay, weekOf } from '@/domain/dates';
import { EMPTY_SET, type SetEntry } from '@/domain/evidence';
import type { ChallengeLog, DayChallenge, Tick } from '@/domain/challenge';
import { monthOf, type Challenge, type ChallengeKind } from '@/domain/rewards';
import { withDays, type RunPlan } from '@/domain/runPlan';
import { currentShoe, type DistanceGoal, type Shoe } from '@/domain/running';
import type { Running } from '@/domain/today';
import type { RaceId } from '@/content/runPlans';
import type { SharedCopy } from '@/domain/share';
import { extend, legAt, newTrace, routeOf, shapeOf, summarise, type Fix, type Kind, type Leg, type LegFix, type RouteLeg, type Summary } from '@/domain/track';
import type { Recipe } from '@/content/foods';
import type { OwnExercise, SkillGoal } from '@/content/library';
import type { BodyPart, Equipment, LadderId, Rule } from '@/content/path';
import type { Card } from '@/domain/chat';
import type { OfficialRecord } from '@/domain/officialRecords';
import type { Night, Quality } from '@/domain/sleep';

import { SYNCED, type SyncedTable } from './schema';
import type { Db, Row, Value } from './types';

export type Goal = 'strength' | 'skills' | 'running' | 'mobility' | 'consistency';
export type Diet = 'vegetarian' | 'vegan' | 'eggs' | 'non_vegetarian';
export type Experience = 'new' | 'some' | 'regular';
export type FoodGoal = 'lose' | 'maintain' | 'gain';
export type Sex = 'female' | 'male';
export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type Profile = {
  id: string; name: string; goals: Goal[]; experience: Experience; minutes_per_day: number; days_per_week: number;
  equipment: Equipment[]; diet: Diet; food_budget_inr: number | null; pain_areas: BodyPart[]; medical_flag: boolean;
  water_target_ml: number; skill_names: Partial<Record<LadderId, string>>; onboarded_at: string | null; updated_at: string;
  height_cm: number | null; birth_year: number | null; sex: Sex | null; food_goal: FoodGoal;
  coach_name: string; sleep_goal_min: number; wake_time: string;
  /** Things Mo has on, by their id. */
  mo_wears: string[];
};

export type PlanItem = { step_id: string; sets: number; amount: number; rest: number;
  /** What to do, when it differs from the lesson of the exercise. */
  note?: string };
export type Session = { id: string; day: Day; title: string; plan: PlanItem[]; started_at: string; finished_at: string | null; feeling: string | null;
  /** The pair in use when it started. Only means something when the session has a run in it. */
  shoe_id: string | null };
export type TrainingSet = SetEntry & { id: string; session_id: string; position: number };
/** `kcal` and the nutrients are for all servings together. */
export type Meal = { id: string; day: Day; meal: MealSlot; food_id: string | null; name: string; servings: number; kcal: number; protein: number; carbs: number; fat: number; created_at: string };
/** A food you added. It has typed numbers for one serving, or a recipe for all `portions` together. */
export type OwnFood = {
  id: string; name: string; serving: string; slots: MealSlot[]; portions: number;
  kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; price: number | null; recipe: Recipe;
};
export type FoodPrice = { id: string; ingredient_id: string; pack: number; price: number };
export type PlannedMeal = { id: string; day: Day; meal: MealSlot; food_id: string; servings: number };
/** `have`: you have enough at home. `bought`: it is in your basket. */
export type ShoppingMark = { ingredient_id: string; state: 'have' | 'bought' };
export type Kitchen = { own: OwnFood[]; prices: FoodPrice[]; plan: PlannedMeal[]; marks: ShoppingMark[] };
export type Weight = { id: string; day: Day; kg: number };
export type WaterDay = { day: Day; ml: number };
export type ChatMessage = { id: string; role: 'user' | 'coach'; body: string; card: Card | null; source: 'rules' | 'ai'; created_at: string };
export type Workout = { id: string; title: string; plan: PlanItem[] };
export type Note = { id: string; step_id: string; day: Day; body: string };
export type Video = { id: string; step_id: string; day: Day; file: string; created_at: string };
/** A finished session as it is typed in or corrected by hand. Sets without an id are new. */
export type SessionDraft = { title: string; day: Day; minutes: number; sets: (Omit<TrainingSet, 'id' | 'session_id' | 'position' | 'day'> & { id?: string })[] };
/** A run, walk, ride or skate that is being recorded on this phone. */
export type Track = {
  id: string; kind: Kind; step_id: string; /** The guided session it belongs to, if any. */ session_id: string | null; started_at: number;
  /** Set when recording ended without the user, for example because the phone closed the app. */
  stopped_at: number | null;
  /** Standing still stops the clock. */
  auto_pause: boolean;
  /** Full kilometres the voice has already said. */
  spoken: number;
  legs: Leg[]; tries: { step_id: string; attempts: number; successes: number }[];
};
export type Outing = Summary & { id: string; session_id: string; kind: Kind };
/** Whether followers can see a session. The two in between wait for the next sync. */
export type ShareState = 'private' | 'sharing' | 'shared' | 'stopping';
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

/**
 * The newer copy of a row wins, so a change must never look older than the row it changes.
 * That happens when the phone's clock was ahead and is right again. Then the change counts as one millisecond newer.
 * It takes the time twice.
 */
const STAMP = "updated_at = CASE WHEN ? >= updated_at THEN ? ELSE strftime('%Y-%m-%dT%H:%M:%fZ', updated_at, '+0.001 seconds') END";

/** All reads and writes of the user's own data. Every write marks the row for upload. */
export function createRepo(db: Db, tools: { newId: () => string; now?: () => Date; changed?: () => void; /** A run or its route was deleted, so copies of it must go too. */ removed?: () => void }) {
  const now = tools.now ?? (() => new Date());
  const changed = tools.changed ?? (() => undefined);
  const removed = tools.removed ?? (() => undefined);

  async function insert(table: SyncedTable, values: Record<string, unknown>, to: Db = db): Promise<string> {
    const id = (values.id as string | undefined) ?? tools.newId();
    // With an id of its own, the row may be back after it was deleted.
    const [old] = values.id ? await to.all<{ updated_at: string }>(`SELECT updated_at FROM ${table} WHERE id = ?`, [id]) : [];
    const at = old && Date.parse(old.updated_at) > now().getTime() ? new Date(Date.parse(old.updated_at) + 1).toISOString() : now().toISOString();
    await upsertRow(to, table, encode(table, { ...values, id, created_at: at, updated_at: at, deleted_at: null, dirty: 1 }));
    return id;
  }

  async function update(table: SyncedTable, id: string, values: Record<string, unknown>, to: Db = db) {
    const row = encode(table, { ...values, updated_at: now().toISOString(), dirty: 1 });
    const keys = Object.keys(row);
    await to.run(`UPDATE ${table} SET ${keys.map((k) => (k === 'updated_at' ? STAMP : `${k} = ?`)).join(', ')} WHERE id = ?`, [...keys.flatMap((k) => (k === 'updated_at' ? [row[k]!, row[k]!] : [row[k]!])), id]);
  }

  const remove = (table: SyncedTable, id: string, to: Db = db) => update(table, id, { deleted_at: now().toISOString() }, to);

  /** Adds the row, or changes it when it already has an id. */
  async function save(table: SyncedTable, id: string | null, values: Record<string, unknown>): Promise<string> {
    if (id) await update(table, id, values);
    const saved = id ?? await insert(table, values);
    changed();
    return saved;
  }

  /** A set and, for a GPS run, what was saved with it. */
  async function removeSet(id: string, to: Db) {
    const at = now().toISOString();
    await remove('training_sets', id, to);
    await to.run(`UPDATE outings SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE id = ? AND deleted_at IS NULL`, [at, at, at, id]);
    await to.run('DELETE FROM routes WHERE id = ?', [id]);
  }

  async function clearTrack(to: Db) {
    for (const table of ['track_tries', 'track_points', 'track_legs', 'tracks']) await to.run(`DELETE FROM ${table}`);
  }

  const live = async <T>(table: SyncedTable, rest = '', params: Value[] = []) =>
    (await db.all(`SELECT * FROM ${table} WHERE deleted_at IS NULL ${rest}`, params)).map((row) => decode<T>(table, row));

  const sixHoursAgo = () => new Date(now().getTime() - 6 * 3_600_000).toISOString();

  const shoes = () => live<Shoe>('shoes', 'ORDER BY created_at');
  /** The pair that was in use on a day. A run typed in afterwards doesn't go to a pair that is newer than the run. */
  const shoeInUse = async (day = toDay(now())) => currentShoe((await shoes()).filter((s) => toDay(new Date(s.worn_at)) <= day))?.id ?? null;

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
        await tx.run(`UPDATE body_check_results SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE body_check_id = ?`, [at, at, at, id]);
        await tx.run(`UPDATE body_checks SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE id = ?`, [at, at, at, id]);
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
    async renameSession(id: string, title: string) {
      if (!title.trim()) return;
      await update('training_sessions', id, { title: title.trim() });
      changed();
    },
    async deleteSession(id: string) {
      const at = now().toISOString();
      await db.transaction(async (tx) => {
        await tx.run(`UPDATE training_sets SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE session_id = ? AND deleted_at IS NULL`, [at, at, at, id]);
        await tx.run(`UPDATE outings SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE session_id = ? AND deleted_at IS NULL`, [at, at, at, id]);
        await tx.run(`UPDATE training_sessions SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE id = ?`, [at, at, at, id]);
        await tx.run(`UPDATE activity_shares SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE id = ? AND deleted_at IS NULL`, [at, at, at, id]);
        await tx.run('DELETE FROM routes WHERE session_id = ?', [id]);
      });
      changed();
      removed();
    },

    async shareState(id: string): Promise<ShareState> {
      const [row] = await db.all<{ deleted_at: string | null; dirty: number }>('SELECT deleted_at, dirty FROM activity_shares WHERE id = ?', [id]);
      if (!row) return 'private';
      if (row.deleted_at) return row.dirty ? 'stopping' : 'private';
      return row.dirty ? 'sharing' : 'shared';
    },
    async saveShare(id: string, copy: SharedCopy) {
      await insert('activity_shares', { id, ...copy });
      changed();
    },
    async stopSharing(id: string) {
      const at = now().toISOString();
      await db.run(`UPDATE activity_shares SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE id = ? AND deleted_at IS NULL`, [at, at, at, id]);
      changed();
    },
    async stopSharingAll() {
      const at = now().toISOString();
      await db.run(`UPDATE activity_shares SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE deleted_at IS NULL`, [at, at, at]);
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
      const shoe = await shoeInUse(draft.day);
      let saved = id ?? '';
      await db.transaction(async (tx) => {
        if (id) await update('training_sessions', id, session, tx);
        else saved = await insert('training_sessions', { ...session, shoe_id: shoe }, tx);
        const kept = new Set(draft.sets.map((s) => s.id));
        for (const set of before) if (!kept.has(set.id)) await removeSet(set.id, tx);
        for (const [position, { id: setId, ...values }] of draft.sets.entries()) {
          const row = { ...values, session_id: saved, day: draft.day, position };
          const was = before.find((s) => s.id === setId);
          if (!was) await insert('training_sets', row, tx);
          else if (Object.entries(row).some(([key, value]) => was[key as keyof TrainingSet] !== value)) await update('training_sets', was.id, row, tx);
        }
      });
      changed();
      if (before.some((set) => !draft.sets.some((s) => s.id === set.id))) removed();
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
    /** Corrects the repetitions or seconds of a saved set. It adds to what is stored, so quick taps all count. */
    async correctSet(id: string, by: { reps?: number; seconds?: number }) {
      await db.transaction(async (tx) => {
        const [set] = await tx.all<Pick<TrainingSet, 'reps' | 'seconds'>>('SELECT reps, seconds FROM training_sets WHERE id = ? AND deleted_at IS NULL', [id]);
        if (!set) return;
        await update('training_sets', id, { ...(by.reps && { reps: Math.max(1, (set.reps ?? 0) + by.reps) }), ...(by.seconds && { seconds: Math.max(1, (set.seconds ?? 0) + by.seconds) }) }, tx);
      });
      changed();
    },
    async deleteSet(id: string) {
      await db.transaction((tx) => removeSet(id, tx));
      changed();
      removed();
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
    /** New running days count from today, or from tomorrow when today's run is done (`ran`). What lies behind stays as it was planned. */
    async changeRunDays(id: string, days: number[], long: number, ran = false) {
      const [plan] = await live<RunPlan>('run_plans', 'AND id = ?', [id]);
      if (!plan) throw new Error('This plan was deleted.');
      await update('run_plans', id, { schedule: withDays(plan, toDay(now()), days, long, ran) });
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

    /** Challenges over several days, the oldest first. How far along they are is worked out from the records and the ticks. */
    async dayChallenges(): Promise<ChallengeLog> {
      const [list, ticks] = await Promise.all([live<DayChallenge>('day_challenges', 'ORDER BY created_at'), live<Tick>('challenge_ticks', 'ORDER BY day')]);
      return { list, ticks };
    },
    /** Starts a challenge and stops the one before it. */
    async startDayChallenge(values: Omit<DayChallenge, 'id' | 'ended_on'>): Promise<string> {
      const today = toDay(now());
      const old = (await live<DayChallenge>('day_challenges')).filter((c) => !c.ended_on);
      let id = '';
      await db.transaction(async (tx) => {
        for (const c of old) await update('day_challenges', c.id, { ended_on: today }, tx);
        id = await insert('day_challenges', { ...values, ended_on: null }, tx);
      });
      changed();
      return id;
    },
    /** Stops a challenge. Its complete days stay. */
    async stopDayChallenge(id: string) {
      await update('day_challenges', id, { ended_on: toDay(now()) });
      changed();
    },
    async deleteDayChallenge(id: string) {
      const at = now().toISOString();
      await db.transaction(async (tx) => {
        await tx.run(`UPDATE challenge_ticks SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE challenge_id = ? AND deleted_at IS NULL`, [at, at, at, id]);
        await remove('day_challenges', id, tx);
      });
      changed();
    },
    /** Ticks a task by hand, or takes the tick away, also when two phones both ticked it. */
    async tickTask(challengeId: string, day: Day, taskId: string, on: boolean) {
      const old = await live<{ id: string }>('challenge_ticks', 'AND challenge_id = ? AND day = ? AND task_id = ?', [challengeId, day, taskId]);
      if (on && !old.length) await insert('challenge_ticks', { challenge_id: challengeId, day, task_id: taskId });
      if (!on) for (const tick of old) await remove('challenge_ticks', tick.id);
      changed();
    },

    /** What is being recorded. There is never more than one. */
    async track(): Promise<Track | null> {
      const [track] = await db.all<Omit<Track, 'legs' | 'tries' | 'auto_pause'> & { auto_pause: number }>('SELECT * FROM tracks ORDER BY started_at LIMIT 1');
      if (!track) return null;
      return {
        ...track, auto_pause: track.auto_pause === 1, legs: await db.all<Leg>('SELECT started_at, ended_at FROM track_legs WHERE track_id = ? ORDER BY leg', [track.id]),
        tries: await db.all('SELECT step_id, COUNT(*) AS attempts, SUM(clean) AS successes FROM track_tries WHERE track_id = ? GROUP BY step_id ORDER BY MIN(id)', [track.id]),
      };
    },
    /** Starts recording, or returns the recording that is already open. */
    async startTrack(kind: Kind, stepId: string, sessionId: string | null = null, autoPause = false): Promise<string> {
      const open = await repo.track();
      if (open) return open.id;
      const id = tools.newId();
      const at = now().getTime();
      await db.transaction(async (tx) => {
        await tx.run('INSERT INTO tracks (id, kind, step_id, session_id, started_at, auto_pause) VALUES (?, ?, ?, ?, ?, ?)', [id, kind, stepId, sessionId, at, Number(autoPause)]);
        await tx.run('INSERT INTO track_legs (track_id, leg, started_at) VALUES (?, 0, ?)', [id, at]);
      });
      changed();
      return id;
    },
    /** Saves positions as they arrive. Returns false when nothing is being recorded, so the phone can stop measuring. */
    async addFixes(fixes: readonly Fix[]): Promise<boolean> {
      const track = await repo.track();
      if (!track) return false;
      const mine = fixes.flatMap((fix): LegFix[] => { const leg = legAt(track.legs, fix.at); return leg < 0 ? [] : [{ ...fix, leg }]; });
      if (mine.length) {
        await db.transaction(async (tx) => {
          if (!(await tx.all('SELECT id FROM tracks WHERE id = ?', [track.id])).length) return; // Discarded in this very moment.
          for (const f of mine) {
            await tx.run('INSERT INTO track_points (track_id, leg, at, latitude, longitude, accuracy, altitude, altitude_accuracy, speed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
              [track.id, f.leg, Math.round(f.at), f.latitude, f.longitude, f.accuracy, f.altitude, f.altitude_accuracy, f.speed]);
          }
        });
      }
      return track.legs.at(-1)?.ended_at === null;
    },
    /** Positions saved after a given one, so a screen only has to read what is new. */
    async fixes(trackId: string, after = 0): Promise<(LegFix & { id: number })[]> {
      return db.all('SELECT id, leg, at, latitude, longitude, accuracy, altitude, altitude_accuracy, speed FROM track_points WHERE track_id = ? AND id > ? ORDER BY id', [trackId, after]);
    },
    /** Remembers which kilometres were said, so none is said twice after a restart. */
    async setSpoken(trackId: string, kilometres: number) {
      await db.run('UPDATE tracks SET spoken = ? WHERE id = ?', [kilometres, trackId]);
    },
    async pauseTrack() {
      await db.run('UPDATE track_legs SET ended_at = ? WHERE ended_at IS NULL', [now().getTime()]);
      changed();
    },
    async resumeTrack() {
      const track = await repo.track();
      if (!track || track.legs.at(-1)?.ended_at === null) return;
      await db.transaction(async (tx) => {
        await tx.run('INSERT INTO track_legs (track_id, leg, started_at) VALUES (?, ?, ?)', [track.id, track.legs.length, now().getTime()]);
        await tx.run('UPDATE tracks SET stopped_at = NULL WHERE id = ?', [track.id]);
      });
      changed();
    },
    /** When the last position arrived, or when this stretch began if there was none. */
    async lastSeen(): Promise<number | null> {
      const [row] = await db.all<{ at: number }>('SELECT COALESCE((SELECT MAX(at) FROM track_points p WHERE p.track_id = l.track_id AND p.leg = l.leg), l.started_at) AS at FROM track_legs l WHERE ended_at IS NULL');
      return row?.at ?? null;
    },
    /** How many positions were taken between two moments of the open recording. */
    async countFixes(after: number, before: number): Promise<number> {
      const [row] = await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM track_points WHERE at > ? AND at < ?', [after, before]);
      return row?.n ?? 0;
    },
    /** Recording ended without the user. What came after `last` is not counted, because nobody knows what happened in between. */
    async stopTrack(last?: number) {
      const at = last ?? await repo.lastSeen();
      if (at === null) return;
      await db.transaction(async (tx) => {
        await tx.run('DELETE FROM track_points WHERE at > ? AND leg = (SELECT MAX(leg) FROM track_legs WHERE ended_at IS NULL)', [at]);
        await tx.run('UPDATE track_legs SET ended_at = ? WHERE ended_at IS NULL', [at]);
        await tx.run('UPDATE tracks SET stopped_at = ?', [at]);
      });
      changed();
    },
    async addTry(stepId: string, clean: boolean) {
      await db.run('INSERT INTO track_tries (track_id, step_id, clean) SELECT id, ?, ? FROM tracks', [stepId, Number(clean)]);
      changed();
    },
    async undoTry(stepId: string) {
      await db.run('DELETE FROM track_tries WHERE id = (SELECT MAX(id) FROM track_tries WHERE step_id = ?)', [stepId]);
      changed();
    },
    async discardTrack() {
      await db.transaction(clearTrack);
      changed();
    },
    /** Turns the recording into a session, all of it or nothing. Returns the session. */
    async finishTrack(title: string, keepRoute: boolean): Promise<string> {
      const track = await repo.track();
      if (!track) throw new Error('Nothing is being recorded.');
      const end = now().getTime();
      const legs = track.legs.map((leg) => ({ ...leg, ended_at: leg.ended_at ?? end }));
      const trace = extend(newTrace(track.kind, track.auto_pause), await db.all<LegFix>('SELECT leg, at, latitude, longitude, accuracy, altitude, altitude_accuracy, speed FROM track_points WHERE track_id = ? ORDER BY leg, at, id', [track.id])); // Batches can arrive out of order.
      const summary = summarise(trace, legs, end);
      const route = keepRoute ? routeOf(trace, legs) : [];
      const guided = track.session_id ? await repo.session(track.session_id) : null;
      const before = guided && !guided.finished_at ? await repo.sets(guided.id) : [];
      let sessionId = guided && !guided.finished_at ? guided.id : '';
      const shoe = await shoeInUse();
      await db.transaction(async (tx) => {
        const day = sessionId ? guided!.day : toDay(new Date(track.started_at));
        // The time in between pauses is left out, so training time stays honest.
        if (!sessionId) sessionId = await insert('training_sessions', { day, title, plan: [], started_at: new Date(track.started_at).toISOString(), finished_at: new Date(track.started_at + summary.seconds * 1000).toISOString(), shoe_id: shoe }, tx);
        const set = await insert('training_sets', { ...EMPTY_SET, session_id: sessionId, step_id: track.step_id, day, position: before.length, metres: summary.metres || null, seconds: summary.seconds }, tx);
        await insert('outings', { id: set, session_id: sessionId, kind: track.kind, ...summary }, tx);
        for (const [i, tries] of track.tries.entries()) await insert('training_sets', { ...EMPTY_SET, ...tries, session_id: sessionId, day, position: before.length + 1 + i }, tx);
        if (route.length) await tx.run('INSERT INTO routes (id, session_id, points, shape) VALUES (?, ?, ?, ?)', [set, sessionId, JSON.stringify(route), shapeOf(route)]);
        await clearTrack(tx);
      });
      changed();
      return sessionId;
    },

    async outings(): Promise<Outing[]> {
      return (await live<Outing>('outings', 'ORDER BY created_at DESC')).map(({ id, session_id, kind, metres, seconds, climb, top_speed, splits, efforts, lost_seconds }) => ({ id, session_id, kind, metres, seconds, climb, top_speed, splits, efforts, lost_seconds }));
    },
    async route(id: string): Promise<RouteLeg[] | null> {
      const [row] = await db.all<{ points: string }>('SELECT points FROM routes WHERE id = ?', [id]);
      return row ? (JSON.parse(row.points) as RouteLeg[]) : null;
    },
    /** Small drawings of all saved routes, by the id of their set. */
    async shapes(): Promise<Record<string, string>> {
      return Object.fromEntries((await db.all<{ id: string; shape: string }>('SELECT id, shape FROM routes')).map((row) => [row.id, row.shape]));
    },
    /** Deletes one route, or all of them. Distance, time and records stay. */
    async deleteRoutes(id?: string) {
      if (id) await db.run('DELETE FROM routes WHERE id = ?', [id]);
      else await db.run('DELETE FROM routes');
      changed();
      removed();
    },
    /** A run deleted on another phone takes its route on this phone with it. */
    async dropLooseRoutes() {
      const loose = await db.all<{ id: string }>('SELECT id FROM routes WHERE id IN (SELECT id FROM outings WHERE deleted_at IS NOT NULL)');
      for (const { id } of loose) await db.run('DELETE FROM routes WHERE id = ?', [id]);
      if (loose.length) removed();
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

    /** National and world records the user holds or wants to break. Typed in by the user, never by the app. */
    officialRecords: () => live<OfficialRecord>('official_records', 'ORDER BY created_at'),
    saveOfficialRecord: ((id: string | null, values: Partial<Omit<OfficialRecord, 'id'>>) => save('official_records', id, values)) as {
      (id: null, values: Omit<OfficialRecord, 'id'>): Promise<string>;
      (id: string, values: Partial<Omit<OfficialRecord, 'id'>>): Promise<string>;
    },
    async deleteOfficialRecord(id: string) {
      await remove('official_records', id);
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

    async waterDays(): Promise<WaterDay[]> {
      return db.all<WaterDay>('SELECT day, SUM(ml) AS ml FROM water_logs WHERE deleted_at IS NULL GROUP BY day ORDER BY day');
    },

    /** Nights, newest first. Two phones can both save the same night, and then the later entry counts. */
    async nights(): Promise<Night[]> {
      const rows = await live<Night & { updated_at: string }>('sleep_logs', 'ORDER BY day DESC, updated_at DESC');
      return rows.filter((row, i) => row.day !== rows[i - 1]?.day).map(({ day, bed_time, wake_time, quality }) => ({ day, bed_time, wake_time, quality }));
    },
    async saveNight(night: { day: Day; bed_time: string; wake_time: string; quality: Quality }) {
      const [old] = await db.all<{ id: string }>('SELECT id FROM sleep_logs WHERE deleted_at IS NULL AND day = ? ORDER BY updated_at DESC LIMIT 1', [night.day]);
      if (old) await update('sleep_logs', old.id, night);
      else await insert('sleep_logs', night);
      changed();
    },
    async deleteNight(day: Day) {
      const at = now().toISOString();
      await db.run(`UPDATE sleep_logs SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE day = ? AND deleted_at IS NULL`, [at, at, at, day]);
      changed();
    },

    /** Meals, oldest first. */
    async meals(): Promise<Meal[]> {
      return live<Meal>('meal_logs', 'ORDER BY day, created_at');
    },
    async addMeal(meal: Omit<Meal, 'id' | 'day' | 'created_at'> & { day?: Day }): Promise<string> {
      const id = await insert('meal_logs', { ...meal, day: meal.day ?? toDay(now()) });
      changed();
      return id;
    },
    /** Several meals at once, such as yesterday's breakfast. All of them or none. */
    async addMeals(meals: (Omit<Meal, 'id' | 'created_at'>)[]) {
      await db.transaction(async (tx) => { for (const meal of meals) await insert('meal_logs', meal, tx); });
      changed();
    },
    async updateMeal(id: string, values: Partial<Omit<Meal, 'id' | 'food_id' | 'created_at'>>) {
      await update('meal_logs', id, values);
      changed();
    },
    async deleteMeal(id: string) {
      await update('meal_logs', id, { deleted_at: now().toISOString() });
      changed();
    },

    /** Your own foods, prices, plan and shopping ticks. The newest wins if two phones each made one. */
    async kitchen(): Promise<Kitchen> {
      const [own, prices, plan, marks] = await Promise.all([
        live<OwnFood>('own_foods', 'ORDER BY created_at'), live<FoodPrice>('food_prices', 'ORDER BY updated_at'),
        live<PlannedMeal>('planned_meals', 'ORDER BY day, created_at'), live<ShoppingMark>('shopping_marks', 'ORDER BY updated_at'),
      ]);
      const newest = <T>(rows: T[], key: (row: T) => string) => [...new Map(rows.map((row) => [key(row), row])).values()];
      return {
        own: own.map(({ id, name, serving, slots, portions, kcal, protein, carbs, fat, price, recipe }) => ({ id, name, serving, slots, portions, kcal, protein, carbs, fat, price, recipe })),
        prices: newest(prices, (p) => p.ingredient_id).map(({ id, ingredient_id, pack, price }) => ({ id, ingredient_id, pack, price })),
        plan: newest(plan, (p) => `${p.day}/${p.meal}`).map(({ id, day, meal, food_id, servings }) => ({ id, day, meal, food_id, servings })),
        marks: newest(marks, (m) => m.ingredient_id).map(({ ingredient_id, state }) => ({ ingredient_id, state })),
      };
    },
    saveOwnFood: (id: string | null, values: Omit<OwnFood, 'id'>) => save('own_foods', id, values),
    /** Meals you logged keep their numbers. Planned meals with this food are taken off the plan. */
    async deleteOwnFood(id: string) {
      const at = now().toISOString();
      await db.transaction(async (tx) => {
        await remove('own_foods', id, tx);
        await tx.run(`UPDATE planned_meals SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE food_id = ? AND deleted_at IS NULL`, [at, at, at, id]);
      });
      changed();
    },
    /** Your price for an ingredient, or null to go back to the estimate. */
    async savePrice(ingredientId: string, values: { pack: number; price: number } | null) {
      const [first, ...extra] = await live<{ id: string }>('food_prices', 'AND ingredient_id = ? ORDER BY updated_at DESC', [ingredientId]);
      await db.transaction(async (tx) => {
        if (values && first) await update('food_prices', first.id, values, tx);
        else if (values) await insert('food_prices', { ingredient_id: ingredientId, ...values }, tx);
        for (const row of values ? extra : [first, ...extra]) if (row) await remove('food_prices', row.id, tx);
      });
      changed();
    },
    /** A new plan takes the place of the old one. What you have at home stays ticked, what was in your basket doesn't. */
    async replacePlan(meals: Omit<PlannedMeal, 'id'>[]) {
      const at = now().toISOString();
      await db.transaction(async (tx) => {
        await tx.run(`UPDATE planned_meals SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE deleted_at IS NULL`, [at, at, at]);
        await tx.run(`UPDATE shopping_marks SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE state = 'bought' AND deleted_at IS NULL`, [at, at, at]);
        for (const meal of meals) await insert('planned_meals', meal, tx);
      });
      changed();
    },
    async updatePlanned(id: string, values: Partial<Omit<PlannedMeal, 'id'>>) {
      await update('planned_meals', id, values);
      changed();
    },
    async deletePlanned(id: string) {
      await remove('planned_meals', id);
      changed();
    },
    async markShopping(ingredientId: string, state: ShoppingMark['state'] | null) {
      const [first, ...extra] = await live<{ id: string }>('shopping_marks', 'AND ingredient_id = ? ORDER BY updated_at DESC', [ingredientId]);
      await db.transaction(async (tx) => {
        if (state && first) await update('shopping_marks', first.id, { state }, tx);
        else if (state) await insert('shopping_marks', { ingredient_id: ingredientId, state }, tx);
        for (const row of state ? extra : [first, ...extra]) if (row) await remove('shopping_marks', row.id, tx);
      });
      changed();
    },

    /** Weight, oldest first, one per day. */
    async weights(): Promise<Weight[]> {
      const rows = await live<Weight>('weight_logs', 'ORDER BY day, updated_at');
      return rows.filter((row, i) => row.day !== rows[i + 1]?.day);
    },
    async saveWeight(kg: number) {
      const day = toDay(now());
      const [old] = await db.all<{ id: string }>('SELECT id FROM weight_logs WHERE deleted_at IS NULL AND day = ? ORDER BY updated_at DESC LIMIT 1', [day]);
      if (old) await update('weight_logs', old.id, { kg });
      else await insert('weight_logs', { day, kg });
      changed();
    },
    async deleteWeight(day: Day) {
      const at = now().toISOString();
      await db.run(`UPDATE weight_logs SET deleted_at = ?, ${STAMP}, dirty = 1 WHERE day = ? AND deleted_at IS NULL`, [at, at, at, day]);
      changed();
    },

    /** The last part of the conversation, oldest first. */
    async chat(limit = 80): Promise<ChatMessage[]> {
      return (await live<ChatMessage>('chat_messages', 'ORDER BY created_at DESC, rowid DESC LIMIT ?', [limit])).reverse();
    },
    async addChat(message: Omit<ChatMessage, 'id' | 'created_at'>): Promise<string> {
      const id = await insert('chat_messages', message);
      changed();
      return id;
    },
    async clearChat() {
      const at = now().toISOString();
      await db.run(`UPDATE chat_messages SET deleted_at = ?, ${STAMP}, body = '', card = 'null', dirty = 1 WHERE deleted_at IS NULL`, [at, at, at]);
      changed();
    },

    /** Everything the app knows about the user, for the export in Profile. */
    async exportAll() {
      const out: Record<string, unknown[]> = {};
      for (const table of Object.keys(SYNCED) as SyncedTable[]) {
        if (table === 'exercises') { out[table] = await repo.ownExercises(); continue; } // Old sets still point to removed ones.
        out[table] = (await live<Record<string, unknown>>(table)).map(({ dirty: _dirty, deleted_at: _deleted, ...row }) => row);
      }
      out.routes = (await db.all<{ id: string; session_id: string; points: string }>('SELECT id, session_id, points FROM routes')).map((row) => ({ ...row, points: JSON.parse(row.points) as unknown }));
      return { app: 'MOTION', exported_at: now().toISOString(), ...out };
    },
    /** Removes all personal data from this phone. Does not touch the account. */
    async wipe() {
      await db.transaction(async (tx) => {
        for (const table of (Object.keys(SYNCED) as SyncedTable[]).reverse()) await tx.run(`DELETE FROM ${table}`);
        await tx.run('DELETE FROM videos');
        await clearTrack(tx);
        await tx.run('DELETE FROM routes');
        await tx.run('DELETE FROM gps_check_points');
        await tx.run('DELETE FROM settings');
      });
      changed();
      removed();
    },
  };
  return repo;
}

export type Repo = ReturnType<typeof createRepo>;
