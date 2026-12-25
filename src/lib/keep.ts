import { getRepo, type Repo } from '@/db';

import { notSaved } from './confirm';

/** Longer than the two taps of a double tap, shorter than someone needs to choose the next thing. */
const AGAIN = 600;
const busy = new Set<string>();

/**
 * Saves something after a single tap, for buttons without a place for an error. Nothing may look saved when it isn't,
 * so it speaks up when that failed. With `once`, a second tap right after the first does nothing.
 * Resolves to whether it was saved.
 */
export async function keep(work: (repo: Repo) => Promise<unknown>, once?: string): Promise<boolean> {
  if (once && busy.has(once)) return false;
  if (once) busy.add(once);
  try {
    await work(await getRepo());
    return true;
  } catch {
    notSaved();
    return false;
  } finally {
    if (once) setTimeout(() => busy.delete(once), AGAIN);
  }
}
