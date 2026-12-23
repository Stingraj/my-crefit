import { DatabaseSync } from 'node:sqlite';

import { createDb } from '@/db/queue';
import { createRepo } from '@/db/repo';
import { migrate } from '@/db/schema';

/** The app's own storage code on a throwaway database. The clock can be moved. */
export async function openTestDb(path = ':memory:') {
  const sqlite = new DatabaseSync(path);
  const db = createDb({
    exec: async (sql) => sqlite.exec(sql),
    run: async (sql, params) => sqlite.prepare(sql).run(...params),
    all: async <T,>(sql: string, params: (string | number | null)[]) => sqlite.prepare(sql).all(...params) as T[],
  });
  await migrate(db);
  const clock = { now: new Date('2026-03-04T09:00:00') };
  const repo = createRepo(db, { newId: () => crypto.randomUUID(), now: () => new Date(clock.now) });
  return { db, repo, clock, close: () => sqlite.close() };
}

export const PROFILE = {
  name: 'Asha', goals: ['strength' as const], experience: 'some' as const, minutes_per_day: 45, days_per_week: 3, equipment: ['bar' as const],
  diet: 'vegetarian' as const, food_budget_inr: 200, pain_areas: [], medical_flag: false, onboarded_at: '2026-03-01T09:00:00.000Z',
};

export const EMPTY_SET = { reps: null, seconds: null, metres: null, attempts: null, successes: null };
