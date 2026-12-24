import type { Db } from './types';

/**
 * The phone's database is the main copy. Supabase holds a synced copy.
 *
 * Synced tables share five columns: `id` is made on the phone, `updated_at`
 * decides which copy is newer, `deleted_at` marks a removal so it can sync, and
 * `dirty` (phone only) marks rows that still have to be uploaded.
 *
 * Records, streaks, levels, badges, achievements and progress through plans and challenges are not stored. They are calculated from these rows.
 */
const synced = `id TEXT PRIMARY KEY NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, dirty INTEGER NOT NULL DEFAULT 1`;

/** Runs and skates with GPS. */
export const OUTINGS = `
  -- What a GPS run or skate adds up to. It has the same id as its set in training_sets, and it contains no places.
  CREATE TABLE outings (${synced},
    session_id TEXT NOT NULL REFERENCES training_sessions(id), kind TEXT NOT NULL, metres INTEGER NOT NULL, seconds INTEGER NOT NULL,
    climb INTEGER, top_speed REAL, splits TEXT NOT NULL DEFAULT '[]', efforts TEXT NOT NULL DEFAULT '{}', lost_seconds INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX outings_session ON outings(session_id);

  -- Where someone was stays on this phone. None of the tables below are ever synced.
  -- A track is a run or skate that is being recorded. It becomes a session when it is finished.
  CREATE TABLE tracks (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, step_id TEXT NOT NULL, session_id TEXT, started_at INTEGER NOT NULL, stopped_at INTEGER);
  CREATE TABLE track_legs (track_id TEXT NOT NULL, leg INTEGER NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER, PRIMARY KEY (track_id, leg));
  CREATE TABLE track_points (id INTEGER PRIMARY KEY AUTOINCREMENT, track_id TEXT NOT NULL, leg INTEGER NOT NULL, at INTEGER NOT NULL,
    latitude REAL NOT NULL, longitude REAL NOT NULL, accuracy REAL, altitude REAL, altitude_accuracy REAL, speed REAL);
  CREATE INDEX track_points_track ON track_points(track_id, id);
  CREATE TABLE track_tries (id INTEGER PRIMARY KEY AUTOINCREMENT, track_id TEXT NOT NULL, step_id TEXT NOT NULL, clean INTEGER NOT NULL);
  -- Finished routes, by the id of their set. The shape is a small drawing for lists.
  CREATE TABLE routes (id TEXT PRIMARY KEY NOT NULL, session_id TEXT NOT NULL, points TEXT NOT NULL, shape TEXT NOT NULL);
  `;

/** The daily coach: sleep, food, weight and chat. Everything saved before stays as it is. */
export const DAILY_COACH = `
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
  `;

/** Running plans, goals, challenges and shoes. */
export const RUNNING = `
  CREATE TABLE shoes (${synced}, name TEXT NOT NULL, start_metres INTEGER NOT NULL DEFAULT 0, limit_metres INTEGER NOT NULL, worn_at TEXT NOT NULL, retired_on TEXT);
  ALTER TABLE training_sessions ADD COLUMN shoe_id TEXT;
  CREATE TABLE run_plans (${synced}, race TEXT NOT NULL, started_on TEXT NOT NULL, schedule TEXT NOT NULL, ended_on TEXT);
  CREATE TABLE distance_goals (${synced}, from_day TEXT NOT NULL, metres INTEGER NOT NULL);
  CREATE TABLE run_challenges (${synced}, month TEXT NOT NULL, kind TEXT NOT NULL, target INTEGER NOT NULL);
  `;

/**
 * Exercises made of other exercises, and the national and world records a user typed in.
 * The older app saved combos from another phone without their parts, so the next sync looks at everything once more.
 */
export const COMBOS = `
  DELETE FROM settings WHERE key = 'cursors';
  ALTER TABLE exercises ADD COLUMN parts TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE exercises ADD COLUMN style TEXT;
  CREATE TABLE official_records (${synced}, title TEXT NOT NULL, scope TEXT NOT NULL, organisation TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, step_id TEXT,
    unit TEXT NOT NULL, value REAL NOT NULL, lower_wins INTEGER NOT NULL DEFAULT 0, beat REAL, day TEXT, note TEXT NOT NULL DEFAULT '', ready TEXT NOT NULL DEFAULT '[]');
  `;

/** Friends. */
export const ACTIVITY_SHARES = `
  -- Sessions the user chose to share, with the copy that followers see. The id is the session's id.
  CREATE TABLE activity_shares (${synced}, day TEXT NOT NULL, title TEXT NOT NULL, minutes INTEGER NOT NULL, results TEXT NOT NULL);
  `;

/** Whether standing still stops the clock, and how many kilometres the voice has already said. */
export const AUTO_PAUSE = `
  ALTER TABLE tracks ADD COLUMN auto_pause INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE tracks ADD COLUMN spoken INTEGER NOT NULL DEFAULT 0;
  `;

/** Your own foods and prices, the meals you planned, and what you ticked on the shopping list. */
export const KITCHEN = `
  -- A food with typed numbers, or a recipe. A recipe is worked out from its ingredients, so its numbers stay empty here.
  CREATE TABLE own_foods (${synced},
    name TEXT NOT NULL, serving TEXT NOT NULL DEFAULT '1 serving', slots TEXT NOT NULL DEFAULT '[]', portions REAL NOT NULL DEFAULT 1,
    kcal REAL, protein REAL, carbs REAL, fat REAL, price REAL, recipe TEXT NOT NULL DEFAULT '[]');

  -- What you pay for one pack. The pack is in grams, millilitres or pieces, like the ingredient.
  CREATE TABLE food_prices (${synced}, ingredient_id TEXT NOT NULL, pack REAL NOT NULL, price REAL NOT NULL);

  -- The shopping list is not stored. It is added up from these meals.
  CREATE TABLE planned_meals (${synced}, day TEXT NOT NULL, meal TEXT NOT NULL, food_id TEXT NOT NULL, servings REAL NOT NULL DEFAULT 1);
  CREATE TABLE shopping_marks (${synced}, ingredient_id TEXT NOT NULL, state TEXT NOT NULL);
  `;

/** Challenges over several days, the tasks ticked by hand, and what Mo wears. */
export const CHALLENGES = `
  CREATE TABLE day_challenges (${synced}, title TEXT NOT NULL, days INTEGER NOT NULL, rule TEXT NOT NULL, tasks TEXT NOT NULL, started_on TEXT NOT NULL, ended_on TEXT);
  CREATE TABLE challenge_ticks (${synced}, challenge_id TEXT NOT NULL REFERENCES day_challenges(id), day TEXT NOT NULL, task_id TEXT NOT NULL);
  CREATE INDEX challenge_ticks_challenge ON challenge_ticks(challenge_id, day);
  ALTER TABLE profiles ADD COLUMN mo_wears TEXT NOT NULL DEFAULT '[]';
  `;

/** Either SQL to run, or SQL that is only run when the table it is named after doesn't exist yet. `table.column` asks for a column. */
type Migration = string | Record<string, string>;

/** Test apps with Friends, with walks and with the shopping list numbered their versions the same way. Each phone gets what it is missing. */
const LATEST: Migration = { sleep_logs: DAILY_COACH, shoes: RUNNING, activity_shares: ACTIVITY_SHARES, 'tracks.auto_pause': AUTO_PAUSE, own_foods: KITCHEN };

const MIGRATIONS: Migration[] = [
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
  { outings: OUTINGS },
  // Some test apps already had one of these two and not the other. Every phone gets what it is missing.
  { sleep_logs: DAILY_COACH, outings: OUTINGS },
  { shoes: RUNNING },
  // Twice, because some of those test apps had already counted one version further.
  LATEST,
  LATEST,
  { ...LATEST, day_challenges: CHALLENGES },
  // Some test apps had the record book before the challenges.
  { ...LATEST, day_challenges: CHALLENGES, official_records: COMBOS },
  { 'training_sets.camera_count': 'ALTER TABLE training_sets ADD COLUMN camera_count INTEGER;' },
];

/** Tables that sync, parents before children. */
export const SYNCED = {
  profiles: { json: ['goals', 'equipment', 'pain_areas', 'skill_names', 'mo_wears'], bool: ['medical_flag'] },
  body_checks: { json: [], bool: [] },
  body_check_results: { json: [], bool: ['pain'] },
  shoes: { json: [], bool: [] },
  training_sessions: { json: ['plan'], bool: [] },
  training_sets: { json: [], bool: [] },
  activity_shares: { json: ['results'], bool: [] },
  water_logs: { json: [], bool: [] },
  sleep_logs: { json: [], bool: [] },
  meal_logs: { json: [], bool: [] },
  weight_logs: { json: [], bool: [] },
  chat_messages: { json: ['card'], bool: [] },
  exercises: { json: ['rule', 'loads', 'parts'], bool: ['is_skill', 'per_side', 'weighted'] },
  skill_goals: { json: ['rule'], bool: [] },
  workouts: { json: ['plan'], bool: [] },
  notes: { json: [], bool: [] },
  run_plans: { json: ['schedule'], bool: [] },
  distance_goals: { json: [], bool: [] },
  run_challenges: { json: [], bool: [] },
  outings: { json: ['splits', 'efforts'], bool: [] },
  day_challenges: { json: ['tasks'], bool: [] },
  challenge_ticks: { json: [], bool: [] },
  official_records: { json: ['ready'], bool: ['lower_wins'] },
  own_foods: { json: ['slots', 'recipe'], bool: [] },
  food_prices: { json: [], bool: [] },
  planned_meals: { json: [], bool: [] },
  shopping_marks: { json: [], bool: [] },
} as const satisfies Record<string, { json: readonly string[]; bool: readonly string[] }>;

export type SyncedTable = keyof typeof SYNCED;
export const SYNCED_TABLES = Object.keys(SYNCED) as SyncedTable[];

/** Columns by synced table. */
export type Columns = Partial<Record<SyncedTable, string[]>>;
/** The setting that remembers which columns this phone got with an update, until the next download has filled them. */
export const NEW_COLUMNS = 'new_columns';
export const columnsOf = async (db: Db, table: string) => db.all<{ name: string; type: string; dflt_value: string | null }>('SELECT name, type, dflt_value FROM pragma_table_info(?)', [table]);

async function allColumns(db: Db): Promise<Columns> {
  const out: Columns = {};
  for (const table of SYNCED_TABLES) { const names = (await columnsOf(db, table)).map((c) => c.name); if (names.length) out[table] = names; }
  return out;
}

/**
 * Rows that came from the account before an update miss what the older app couldn't save.
 * So the next sync looks at everything once more, and fills the new columns.
 */
async function rememberNew(tx: Db, before: Columns) {
  const after = await allColumns(tx);
  const [saved] = await tx.all<{ value: string }>('SELECT value FROM settings WHERE key = ?', [NEW_COLUMNS]);
  const all: Columns = saved ? JSON.parse(saved.value) as Columns : {};
  let found = false;
  for (const table of SYNCED_TABLES) {
    const added = before[table] ? after[table]!.filter((c) => !before[table]!.includes(c)) : [];
    if (added.length) { found = true; all[table] = [...(all[table] ?? []), ...added]; }
  }
  if (!found) return;
  await tx.run("DELETE FROM settings WHERE key = 'cursors'");
  await tx.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [NEW_COLUMNS, JSON.stringify(all)]);
}

/** `until` is for tests that need a phone with an older version of the app. */
export async function migrate(db: Db, until = MIGRATIONS.length): Promise<void> {
  const [row] = await db.all<{ user_version: number }>('PRAGMA user_version');
  const start = row?.user_version ?? 0; // A new phone has no older rows to fill.
  for (let version = start; version < until; version++) {
    await db.transaction(async (tx) => {
      const step = MIGRATIONS[version]!;
      const before = start ? await allColumns(tx) : {};
      if (typeof step === 'string') await tx.exec(step);
      else for (const [table, sql] of Object.entries(step)) {
        const [name, column] = table.split('.');
        const known = await tx.all(column ? 'SELECT name FROM pragma_table_info(?) WHERE name = ?' : "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", column ? [name!, column] : [name!]);
        if (!known.length) await tx.exec(sql);
      }
      if (start) await rememberNew(tx, before);
      await tx.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
