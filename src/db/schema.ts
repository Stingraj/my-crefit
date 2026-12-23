import type { Db } from './types';

/**
 * The phone's database is the main copy. Supabase holds a synced copy.
 *
 * Synced tables share five columns: `id` is made on the phone, `updated_at`
 * decides which copy is newer, `deleted_at` marks a removal so it can sync, and
 * `dirty` (phone only) marks rows that still have to be uploaded.
 *
 * Records, streaks and levels are not stored. They are calculated from these rows.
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
];

/** Tables that sync, parents before children. */
export const SYNCED = {
  profiles: { json: ['goals', 'equipment', 'pain_areas', 'skill_names'], bool: ['medical_flag'] },
  body_checks: { json: [], bool: [] },
  body_check_results: { json: [], bool: ['pain'] },
  training_sessions: { json: ['plan'], bool: [] },
  training_sets: { json: [], bool: [] },
  water_logs: { json: [], bool: [] },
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
