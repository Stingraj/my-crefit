const listeners = new Set<() => void>();
let scheduled = false;
/** Counts every change, so a shared read knows when it is out of date. */
let version = 0;

/** Tell open screens that saved data changed. Several changes in a row refresh once. */
export function notifyChange() {
  version++;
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

/**
 * Lets all callers use one read until something is saved. Screens that lie under the
 * top one stay open, and without this each of them would read everything again.
 */
export function shareRead<A, T>(read: (source: A) => Promise<T>): (source: A) => Promise<T> {
  let known: { version: number; result: Promise<T> } | null = null;
  return (source) => {
    if (known?.version === version) return known.result;
    const mine = { version, result: read(source) };
    known = mine;
    mine.result.catch(() => { if (known === mine) known = null; }); // The next caller tries again.
    return mine.result;
  };
}
