import { useCallback, useEffect, useRef, useState } from 'react';

import { openDb } from './client';
import type { Db } from './types';

const listeners = new Set<() => void>();
let scheduled = false;

/** Tell open screens that saved data changed. Several changes in a row refresh once. */
export function notifyChange() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    for (const listener of [...listeners]) listener();
  }, 0);
}

export function onChange(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Reads from the database and stays up to date. `data` is undefined while loading. */
export function useLive<T>(read: (db: Db) => Promise<T>, key = ''): { data: T | undefined; error: Error | null; retry: () => void } {
  const [state, setState] = useState<{ data: T | undefined; error: Error | null; key: string }>({ data: undefined, error: null, key });
  const reader = useRef(read);
  useEffect(() => { reader.current = read; });
  const run = useRef(0);

  const load = useCallback(() => {
    const mine = ++run.current;
    openDb().then((db) => reader.current(db)).then(
      (data) => { if (mine === run.current) setState({ data, error: null, key }); },
      (error: unknown) => { if (mine === run.current) setState((s) => ({ ...s, error: error instanceof Error ? error : new Error(String(error)), key })); },
    );
  }, [key]);

  useEffect(() => {
    load();
    const stop = onChange(load);
    return () => { stop(); run.current++; };
  }, [load]);

  return { data: state.key === key ? state.data : undefined, error: state.error, retry: load };
}
