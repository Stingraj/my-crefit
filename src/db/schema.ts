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
  // The daily coach: sleep, food, weight and chat. Everything saved before stays as it is.
  `
  ALTER TABLE profiles ADD COLUMN height_cm INTEGER;
  ALTER TABLE profiles ADD COLUMN birth_year INTEGER;
  ALTER TABLE profiles ADD COLUMN sex TEXT;
  ALTER TABLE profiles ADD COLUMN food_goal TEXT NOT NULL DEFAULT 'maintain';
  ALTER TABLE profiles ADD COLUMN coach_name TEXT NOT NULL DEFAULT 'Mo';
  ALTER TABLE profiles ADD COLUMN sleep_goal_min INTEGER NOT NULL DEFAULT 480;
  ALTER TABLE profiles ADD COLUMN wake_time TEXT NOT NULL DEFAULT '07:00';

  -- One night, saved under the day you woke up. Times are HH:MM on the phone's clock.
  CREATE TABLE sleep_logs (${synced}, day TEXT NOT NULL, bed_time TEXT NOT NULL, wake_time TEXT NOT NULL, quality INTEGER NOT NULL);
  CREATE INDEX sleep_logs_day ON sleep_logs(day);

  -- Energy and nutrients are saved with the meal, for all its servings, so later changes to the food list never change the past.
  CREATE TABLE meal_logs (${synced},
    day TEXT NOT NULL, meal TEXT NOT NULL, food_id TEXT, name TEXT NOT NULL, servings REAL NOT NULL DEFAULT 1,
    kcal INTEGER NOT NULL, protein REAL NOT NULL DEFAULT 0, carbs REAL NOT NULL DEFAULT 0, fat REAL NOT NULL DEFAULT 0);
  CREATE INDEX meal_logs_day ON meal_logs(day);

  CREATE TABLE weight_logs (${synced}, day TEXT NOT NULL, kg REAL NOT NULL);
  CREATE INDEX weight_logs_day ON weight_logs(day);

  CREATE TABLE chat_messages (${synced}, role TEXT NOT NULL, body TEXT NOT NULL, card TEXT NOT NULL DEFAULT 'null', source TEXT NOT NULL DEFAULT 'rules');
  CREATE INDEX chat_messages_time ON chat_messages(created_at);
  `,
  // Recorded activities. Only the totals sync.
  `
  CREATE TABLE activities (${synced},
    day TEXT NOT NULL, sport TEXT NOT NULL, auto_pause INTEGER NOT NULL DEFAULT 1, started_at TEXT NOT NULL, finished_at TEXT,
    metres INTEGER NOT NULL DEFAULT 0, moving_seconds INTEGER NOT NULL DEFAULT 0, lost_seconds INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX activities_day ON activities(day);

  -- The route and the button presses stay on this phone. \`at\` is in milliseconds. The totals are worked out from these rows.
  CREATE TABLE activity_points (
    activity_id TEXT NOT NULL REFERENCES activities(id), at INTEGER NOT NULL, latitude REAL NOT NULL, longitude REAL NOT NULL, accuracy REAL, altitude REAL,
    PRIMARY KEY (activity_id, at)) WITHOUT ROWID;
  CREATE TABLE activity_presses (
    activity_id TEXT NOT NULL REFERENCES activities(id), at INTEGER NOT NULL, press TEXT NOT NULL,
    PRIMARY KEY (activity_id, at)) WITHOUT ROWID;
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
  sleep_logs: { json: [], bool: [] },
  meal_logs: { json: [], bool: [] },
  weight_logs: { json: [], bool: [] },
  chat_messages: { json: ['card'], bool: [] },
  exercises: { json: ['rule', 'loads'], bool: ['is_skill', 'per_side', 'weighted'] },
  skill_goals: { json: ['rule'], bool: [] },
  workouts: { json: ['plan'], bool: [] },
  notes: { json: [], bool: [] },
  activities: { json: [], bool: ['auto_pause'] },
} as const satisfies Record<string, { json: readonly string[]; bool: readonly string[] }>;

/** Tables with personal data that never leave the phone by themselves. They belong in the export and in "Delete everything". */
export const PHONE_ONLY = ['activity_points', 'activity_presses'] as const;

export type SyncedTable = keyof typeof SYNCED;
export const SYNCED_TABLES = Object.keys(SYNCED) as SyncedTable[];

/** `until` is for tests that need a phone with an older version of the app. */
export async function migrate(db: Db, until = MIGRATIONS.length): Promise<void> {
  const [row] = await db.all<{ user_version: number }>('PRAGMA user_version');
  for (let version = row?.user_version ?? 0; version < until; version++) {
    await db.transaction(async (tx) => {
      await tx.exec(MIGRATIONS[version]!);
      await tx.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
