import * as Crypto from 'expo-crypto';
import { openDatabaseAsync } from 'expo-sqlite';

import { createDb } from './queue';
import { migrate } from './schema';
import type { Db } from './types';

let opening: Promise<Db> | null = null;

/** Opens the database once and brings it up to date. A failed open can be retried. */
export function openDb(): Promise<Db> {
  opening ??= (async () => {
    const sqlite = await openDatabaseAsync('motion.db');
    await sqlite.execAsync('PRAGMA journal_mode = WAL');
    const db = createDb({
      exec: (sql) => sqlite.execAsync(sql),
      run: (sql, params) => sqlite.runAsync(sql, params),
      all: (sql, params) => sqlite.getAllAsync(sql, params),
    });
    await migrate(db);
    return db;
  })().catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}

export const newId = () => Crypto.randomUUID();
