import type { Db } from './types';

/**
 * The phone's database is the main copy. Supabase holds a synced copy.
 *
 * Synced tables share five columns: `id` is made on the phone, `updated_at`
 * decides which copy is newer, `deleted_at` marks a removal so it can sync, and
 * `dirty` (phone only) marks rows that still have to be uploaded.
 *
 * Records, streaks, levels, badges and progress through a running plan are not stored. They are calculated from these rows.
 */
const synced = `id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, dirty INTEGER NOT NULL DEFAULT 1`;

const MIGRATIONS: string[] = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);

  CREATE TABLE profiles (${synced},
    name TEXT NOT NULL DEFAULT '', goals TEXT NOT NULL DEFAULT '[]', experience TEXT NOT NULL DEFAULT 'new',
    minutes_per_day INTEGER NOT NULL DEFAULT 30, days_per_week INTEGER NOT NULL DEFAULT 3,
    equipment TEXT NOT NULL DEFAULT '[]', diet TEXT NOT NULL DEFAULT 'vegetarian', food_budget_inr INTEGER,
    pain_areas TEXT NOT NULL DEFAULT '[]', medical_flag INTEGER NOT NULL DEFAULT 0,
    water_target_ml INTEGER NOT NULL DEFAULT 2500, skill_names TEXT NOT NULL DEFAULT '{}', onboarded_at TEXT);

  CREATE TABLE body_checks (${synced}, day TEXT NOT NULL, finished_at TEXT);
  CREATE TABLE body_check_results (${synced},
    body_check_id TEXT NOT NULL REFERENCES body_checks(id), test TEXT NOT NULL, value REAL, pain INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX body_check_results_check ON body_check_results(body_check_id);

  CREATE TABLE training_sessions (${synced},
    day TEXT NOT NULL, title TEXT NOT NULL, plan TEXT NOT NULL DEFAULT '[]', started_at TEXT NOT NULL, finished_at TEXT, feeling TEXT);
  CREATE INDEX training_sessions_day ON training_sessions(day);

  CREATE TABLE training_sets (${synced},
    session_id TEXT NOT NULL REFERENCES training_sessions(id), step_id TEXT NOT NULL, position INTEGER NOT NULL, day TEXT NOT NULL,
    reps INTEGER, seconds INTEGER, metres INTEGER, attempts INTEGER, successes INTEGER);
  CREATE INDEX training_sets_session ON training_sets(session_id);
  CREATE INDEX training_sets_step ON training_sets(step_id, day);

  CREATE TABLE water_logs (${synced}, day TEXT NOT NULL, ml INTEGER NOT NULL);
  CREATE INDEX water_logs_day ON water_logs(day);

  -- Used only by the camera and GPS check in Settings. Never synced.
  CREATE TABLE gps_check_points (id INTEGER PRIMARY KEY AUTOINCREMENT, recorded_at INTEGER NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, accuracy REAL, in_background INTEGER NOT NULL DEFAULT 0);
  `,
  `
  ALTER TABLE training_sets ADD COLUMN weight_kg REAL;
  ALTER TABLE training_sets ADD COLUMN rest_seconds INTEGER;

  CREATE TABLE exercises (${synced},
    title TEXT NOT NULL, category TEXT NOT NULL, measure TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 0, rule TEXT NOT NULL,
    is_skill INTEGER NOT NULL DEFAULT 0, per_side INTEGER NOT NULL DEFAULT 0, weighted INTEGER NOT NULL DEFAULT 0, loads TEXT NOT NULL DEFAULT '[]', how TEXT NOT NULL DEFAULT '');
  CREATE TABLE skill_goals (${synced}, step_id TEXT NOT NULL, rule TEXT NOT NULL);
  CREATE TABLE workouts (${synced}, title TEXT NOT NULL, plan TEXT NOT NULL DEFAULT '[]');
  CREATE TABLE notes (${synced}, step_id TEXT NOT NULL, day TEXT NOT NULL, body TEXT NOT NULL);
  CREATE INDEX notes_step ON notes(step_id, day);

  -- Practice videos stay on this phone. This table is never synced and the file is never uploaded.
  CREATE TABLE videos (id TEXT PRIMARY KEY NOT NULL, step_id TEXT NOT NULL, day TEXT NOT NULL, file TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE INDEX videos_step ON videos(step_id, created_at);
  `,
  `
  CREATE TABLE shoes (${synced}, name TEXT NOT NULL, start_metres INTEGER NOT NULL DEFAULT 0, limit_metres INTEGER NOT NULL, worn_at TEXT NOT NULL, retired_on TEXT);
  ALTER TABLE training_sessions ADD COLUMN shoe_id TEXT;
  CREATE TABLE run_plans (${synced}, race TEXT NOT NULL, started_on TEXT NOT NULL, schedule TEXT NOT NULL, ended_on TEXT);
  CREATE TABLE distance_goals (${synced}, from_day TEXT NOT NULL, metres INTEGER NOT NULL);
  CREATE TABLE run_challenges (${synced}, month TEXT NOT NULL, kind TEXT NOT NULL, target INTEGER NOT NULL);
  `,
];

/** Tables that sync, parents before children. */
export const SYNCED = {
  profiles: { json: ['goals', 'equipment', 'pain_areas', 'skill_names'], bool: ['medical_flag'] },
  body_checks: { json: [], bool: [] },
  body_check_results: { json: [], bool: ['pain'] },
  shoes: { json: [], bool: [] },
  training_sessions: { json: ['plan'], bool: [] },
  training_sets: { json: [], bool: [] },
  water_logs: { json: [], bool: [] },
  exercises: { json: ['rule', 'loads'], bool: ['is_skill', 'per_side', 'weighted'] },
  skill_goals: { json: ['rule'], bool: [] },
  workouts: { json: ['plan'], bool: [] },
  notes: { json: [], bool: [] },
  run_plans: { json: ['schedule'], bool: [] },
  distance_goals: { json: [], bool: [] },
  run_challenges: { json: [], bool: [] },
} as const satisfies Record<string, { json: readonly string[]; bool: readonly string[] }>;

export type SyncedTable = keyof typeof SYNCED;
export const SYNCED_TABLES = Object.keys(SYNCED) as SyncedTable[];

export async function migrate(db: Db): Promise<void> {
  const [row] = await db.all<{ user_version: number }>('PRAGMA user_version');
  for (let version = row?.user_version ?? 0; version < MIGRATIONS.length; version++) {
    await db.transaction(async (tx) => {
      await tx.exec(MIGRATIONS[version]!);
      await tx.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
