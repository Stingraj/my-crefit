import type { Library } from '@/content/library';
import type { TrainingSet } from '@/db/repo';

import type { Day } from './dates';

/** Stands in for the missing half when a run was saved with only a distance or only a time. */
const SECONDS_PER_KM = 480;

/** One run: everything recorded as running in one session. */
export type Run = {
  session_id: string; day: Day; metres: number; seconds: number;
  /** The longest part done in one go, in metres. */
  longest: number;
  /** Distance and time with the missing one estimated. Only for comparing with a plan, never shown. */
  like: { metres: number; seconds: number };
};

export function runsOf(sets: readonly TrainingSet[], library: Library): Run[] {
  const runs = new Map<string, Run>();
  for (const set of sets) {
    if (library.find(set.step_id)?.category !== 'running') continue;
    const metres = set.metres ?? 0;
    const seconds = set.seconds ?? 0;
    if (metres <= 0 && seconds <= 0) continue;
    const run = runs.get(set.session_id) ?? { session_id: set.session_id, day: set.day, metres: 0, seconds: 0, longest: 0, like: { metres: 0, seconds: 0 } };
    run.metres += metres;
    run.seconds += seconds;
    run.longest = Math.max(run.longest, metres);
    run.like.metres += metres || (seconds / SECONDS_PER_KM) * 1000;
    run.like.seconds += seconds || (metres / 1000) * SECONDS_PER_KM;
    runs.set(set.session_id, run);
  }
  return [...runs.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}
