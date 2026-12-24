import { buildLibrary } from '@/content/library';
import type { Repo } from '@/db/repo';

/** Built-in exercises together with the user's own exercises and targets. Screens use `readLibrary`, which reads once for all of them. */
export async function loadLibrary(repo: Repo) {
  const [own, goals] = await Promise.all([repo.ownExercises(), repo.skillGoals()]);
  return buildLibrary(own, goals);
}
