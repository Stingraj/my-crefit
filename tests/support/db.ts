import { DatabaseSync } from 'node:sqlite';

import { createDb } from '@/db/queue';
import { STANDARD } from '@/content/library';
import { createRepo, type Profile } from '@/db/repo';
import { EMPTY_KITCHEN } from '@/domain/kitchen';
import type { History } from '@/domain/today';
import { migrate } from '@/db/schema';

/** The app's own storage code on a throwaway database. The clock can be moved. */
export async function openTestDb(path = ':memory:', version?: number) {
  const sqlite = new DatabaseSync(path);
  const db = createDb({
    exec: async (sql) => sqlite.exec(sql),
    run: async (sql, params) => sqlite.prepare(sql).run(...params),
    all: async <T,>(sql: string, params: (string | number | null)[]) => sqlite.prepare(sql).all(...params) as T[],
  });
  await migrate(db, version);
  const clock = { now: new Date('2026-03-04T09:00:00') };
  /** How often the app was told to remove its shared copies. */
  const copies = { removed: 0 };
  const repo = createRepo(db, { newId: () => crypto.randomUUID(), now: () => new Date(clock.now), removed: () => { copies.removed++; } });
  return { db, repo, clock, copies, close: () => sqlite.close() };
}

export const PROFILE = {
  name: 'Asha', goals: ['strength' as const], experience: 'some' as const, minutes_per_day: 45, days_per_week: 3, equipment: ['bar' as const],
  diet: 'vegetarian' as const, food_budget_inr: 200, pain_areas: [], medical_flag: false, onboarded_at: '2026-03-01T09:00:00.000Z',
};

export { EMPTY_SET } from '@/domain/evidence';

/** The same person as a saved row, with the values the phone fills in. */
export const SAVED_PROFILE: Profile = {
  id: 'p', updated_at: '', water_target_ml: 2500, skill_names: {}, height_cm: null, birth_year: null, sex: null, food_goal: 'maintain',
  coach_name: 'Mo', sleep_goal_min: 480, wake_time: '07:00', mo_wears: [], ...PROFILE,
};

/** Someone with a profile and nothing saved yet. */
export const EMPTY_HISTORY: Omit<History, 'today'> = { profile: SAVED_PROFILE, checks: [], sessions: [], sets: [], outings: [], library: STANDARD, nights: [], meals: [], weights: [], water: [], running: { plans: [], goals: [], challenges: [], shoes: [] }, challenges: { list: [], ticks: [] }, official: [], kitchen: EMPTY_KITCHEN };
