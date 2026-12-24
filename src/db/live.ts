import { useCallback, useEffect, useRef, useState } from 'react';

import { onChange } from './changes';
import { openDb } from './client';
import type { Db } from './types';

/** Reads from the database and stays up to date. `data` is undefined while loading. */
export function useLive<T>(read: (db: Db) => Promise<T>, key = ''): { data: T | undefined; error: Error | null; retry: () => void } {
  const [state, setState] = useState<{ data: T | undefined; error: Error | null; key: string }>({ data: undefined, error: null, key });
  const reader = useRef(read);
  useEffect(() => { reader.current = read; });
  const run = useRef(0);
  /** The newest read on the screen. While someone keeps saving, every finished read shows, not only the last one. */
  const shown = useRef(0);

  const load = useCallback(() => {
    const mine = ++run.current;
    const newer = () => mine > shown.current && !!(shown.current = mine);
    openDb().then((db) => reader.current(db)).then(
      (data) => { if (newer()) setState({ data, error: null, key }); },
      (error: unknown) => { if (newer()) setState((s) => ({ ...s, error: error instanceof Error ? error : new Error(String(error)), key })); },
    );
  }, [key]);

  useEffect(() => {
    load();
    const stop = onChange(load);
    return () => { stop(); shown.current = run.current; };
  }, [load]);

  return { data: state.key === key ? state.data : undefined, error: state.error, retry: load };
}
