import type { TestId } from '@/domain/bodyCheck';
import type { Day } from '@/domain/dates';
import { toDay } from '@/domain/dates';
import type { SetEntry } from '@/domain/evidence';
import type { OwnExercise, SkillGoal } from '@/content/library';
import type { BodyPart, Equipment, LadderId, Rule } from '@/content/path';
import type { Card } from '@/domain/chat';
import { metresOf, replay, type Position, type Press, type Sport, type Track, type TrackEvent } from '@/domain/track';
import type { Night, Quality } from '@/domain/sleep';

import { PHONE_ONLY, SYNCED, type SyncedTable } from './schema';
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
};

export type PlanItem = { step_id: string; sets: number; amount: number; rest: number };
export type Session = { id: string; day: Day; title: string; plan: PlanItem[]; started_at: string; finished_at: string | null; feeling: string | null };
export type TrainingSet = SetEntry & { id: string; session_id: string; position: number };
/** `kcal` and the nutrients are for all servings together. */
export type Meal = { id: string; day: Day; meal: MealSlot; food_id: string | null; name: string; servings: number; kcal: number; protein: number; carbs: number; fat: number; created_at: string };
export type Weight = { id: string; day: Day; kg: number };
export type WaterDay = { day: Day; ml: number };
export type ChatMessage = { id: string; role: 'user' | 'coach'; body: string; card: Card | null; source: 'rules' | 'ai'; created_at: string };
/** A recorded run, walk, ride or skate. The totals are filled in when it is finished. */
export type Activity = { id: string; day: Day; sport: Sport; auto_pause: boolean; started_at: string; finished_at: string | null; metres: number; moving_seconds: number; lost_seconds: number };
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
      let saved = id ?? '';
      await db.transaction(async (tx) => {
        if (id) await update('training_sessions', id, session, tx);
        else saved = await insert('training_sessions', session, tx);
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
      await db.run('UPDATE sleep_logs SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE day = ? AND deleted_at IS NULL', [at, at, day]);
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
    async deleteMeal(id: string) {
      await update('meal_logs', id, { deleted_at: now().toISOString() });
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
      await db.run('UPDATE weight_logs SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE day = ? AND deleted_at IS NULL', [at, at, day]);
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
      await db.run("UPDATE chat_messages SET deleted_at = ?, updated_at = ?, body = '', card = 'null', dirty = 1 WHERE deleted_at IS NULL", [at, at]);
      changed();
    },

    /** Finished activities, newest first. */
    async activities(limit = -1): Promise<Activity[]> {
      return live<Activity>('activities', 'AND finished_at IS NOT NULL ORDER BY started_at DESC LIMIT ?', [limit]);
    },
    async activity(id: string): Promise<Activity | null> {
      return (await live<Activity>('activities', 'AND id = ?', [id]))[0] ?? null;
    },
    /** The activity this phone is recording. One from another phone has no button presses here. */
    async openActivity(): Promise<Activity | null> {
      return (await live<Activity>('activities', `AND finished_at IS NULL
        AND EXISTS (SELECT 1 FROM activity_presses p WHERE p.activity_id = activities.id) ORDER BY started_at DESC LIMIT 1`))[0] ?? null;
    },
    async startActivity(sport: Sport, autoPause: boolean): Promise<string> {
      const at = now();
      let id = '';
      await db.transaction(async (tx) => {
        id = await insert('activities', { day: toDay(at), sport, auto_pause: autoPause, started_at: at.toISOString() }, tx);
        await tx.run("INSERT INTO activity_presses (activity_id, at, press) VALUES (?, ?, 'start')", [id, at.getTime()]);
      });
      changed();
      return id;
    },
    /** The same position twice is saved once. Doesn't refresh the screens, because this happens every second. */
    async addPoints(id: string, points: readonly Position[]) {
      await db.transaction(async (tx) => {
        for (const p of points) await tx.run('INSERT OR IGNORE INTO activity_points (activity_id, at, latitude, longitude, accuracy, altitude) VALUES (?, ?, ?, ?, ?, ?)', [id, p.at, p.latitude, p.longitude, p.accuracy, p.altitude]);
      });
    },
    /** A press never comes before the one it follows, even if the phone's clock was set back. */
    async addPress(id: string, press: Press['press']): Promise<Press> {
      const [last] = await db.all<{ at: number | null }>('SELECT MAX(at) AS at FROM activity_presses WHERE activity_id = ?', [id]);
      const at = Math.max(now().getTime(), (last?.at ?? 0) + 1);
      await db.run('INSERT INTO activity_presses (activity_id, at, press) VALUES (?, ?, ?)', [id, at, press]);
      return { at, press };
    },
    /** Everything the totals of an activity are worked out from, in order. */
    async trackEvents(id: string): Promise<TrackEvent[]> {
      const points = await db.all<Position>('SELECT at, latitude, longitude, accuracy, altitude FROM activity_points WHERE activity_id = ? ORDER BY at', [id]);
      const presses = await db.all<Press>('SELECT at, press FROM activity_presses WHERE activity_id = ? ORDER BY at', [id]);
      return [...points, ...presses].sort((a, b) => a.at - b.at);
    },
    async finishActivity(id: string, track: Track, at = now()) {
      await update('activities', id, { finished_at: at.toISOString(), metres: Math.round(metresOf(track)), moving_seconds: Math.round(track.movingMs / 1000), lost_seconds: Math.round(track.lostMs / 1000) });
      changed();
    },
    /** Removes the activity everywhere, and its route from this phone for good. */
    async deleteActivity(id: string) {
      await db.transaction(async (tx) => {
        for (const table of PHONE_ONLY) await tx.run(`DELETE FROM ${table} WHERE activity_id = ?`, [id]);
        await update('activities', id, { deleted_at: now().toISOString() }, tx);
      });
      changed();
    },
    /** Finishes an activity that gave no sign of life for six hours at its last position. Also drops routes of activities that were deleted on another phone. */
    async closeOldActivities() {
      for (const table of PHONE_ONLY) await db.run(`DELETE FROM ${table} WHERE activity_id IN (SELECT id FROM activities WHERE deleted_at IS NOT NULL)`);
      for (let open = await repo.openActivity(); open; open = await repo.openActivity()) {
        const events = await repo.trackEvents(open.id);
        const { at } = events.at(-1)!;
        if (at > now().getTime() - 6 * 3_600_000) return;
        const track = replay(open.sport, open.auto_pause, [...events, { press: 'finish', at }]);
        if (metresOf(track) < 1) { await repo.deleteActivity(open.id); continue; }
        await repo.addPress(open.id, 'finish');
        await repo.finishActivity(open.id, track, new Date(at));
      }
    },

    /** Everything the app knows about the user, for the export in Profile. */
    async exportAll() {
      const out: Record<string, unknown[]> = {};
      for (const table of Object.keys(SYNCED) as SyncedTable[]) {
        if (table === 'exercises') { out[table] = await repo.ownExercises(); continue; } // Old sets still point to removed ones.
        out[table] = (await live<Record<string, unknown>>(table)).map(({ dirty: _dirty, deleted_at: _deleted, ...row }) => row);
      }
      for (const table of PHONE_ONLY) out[table] = await db.all(`SELECT * FROM ${table} WHERE activity_id IN (SELECT id FROM activities WHERE deleted_at IS NULL) ORDER BY activity_id, at`);
      return { app: 'MOTION', exported_at: now().toISOString(), ...out };
    },
    /** Removes all personal data from this phone. Does not touch the account. */
    async wipe() {
      await db.transaction(async (tx) => {
        for (const table of PHONE_ONLY) await tx.run(`DELETE FROM ${table}`);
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
