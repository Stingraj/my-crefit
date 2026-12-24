import { newId, openDb } from './client';
import { notifyChange, useLive } from './live';
import { createRepo, type Repo } from './repo';

/** The repository on the phone's own database. */
export async function getRepo(): Promise<Repo> {
  return createRepo(await openDb(), { newId, changed: notifyChange });
}

export function useRepo<T>(read: (repo: Repo) => Promise<T>, key?: string) {
  return useLive(async () => read(await getRepo()), key);
}

export type { BodyCheck, Diet, Experience, Goal, Note, PlanItem, Profile, Repo, Run, Session, SessionDraft, TrainingSet, Video, Workout } from './repo';
export { RUN_TITLE_LENGTH } from './repo';
