import { useSyncExternalStore } from 'react';

import { notSaved } from '@/lib/confirm';

import { openDb } from './client';
import type { Db } from './types';

/** Preferences that stay on this phone. Loaded once at start, then read from memory. */
let cache: Record<string, unknown> = {};
const listeners = new Set<() => void>();
const changed = () => { for (const listener of [...listeners]) listener(); };

export async function loadSettings(db: Db) {
  const rows = await db.all<{ key: string; value: string }>('SELECT key, value FROM settings');
  cache = Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value) as unknown]));
  changed();
}

export function getSetting<T>(key: string, fallback: T): T {
  return (cache[key] as T | undefined) ?? fallback;
}

/** Reads a preference from the database. For work without a screen, where nothing has been loaded into memory. */
export async function readSetting<T>(key: string, fallback: T): Promise<T> {
  const [row] = await (await openDb()).all<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? (JSON.parse(row.value) as T) : fallback;
}

/** Saves first and shows second, so the screen never shows a choice that would be lost on closing the app. */
export async function setSetting(key: string, value: unknown, db?: Db) {
  const target = db ?? (await openDb());
  if (value === null || value === undefined) await target.run('DELETE FROM settings WHERE key = ?', [key]);
  else await target.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, JSON.stringify(value)]);
  cache = { ...cache, [key]: value };
  changed();
}

export function useSetting<T>(key: string, fallback: T): [T, (value: T) => void] {
  const value = useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => (cache[key] as T | undefined) ?? fallback,
    () => fallback,
  );
  return [value, (next) => void setSetting(key, next).catch(notSaved)];
}
