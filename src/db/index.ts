import { removeCopies } from '@/lib/copies';

import { notifyChange } from './changes';
import { newId, openDb } from './client';
import { useLive } from './live';
import { createRepo, type Repo } from './repo';

/** The repository on the phone's own database. */
export async function getRepo(): Promise<Repo> {
  return createRepo(await openDb(), { newId, changed: notifyChange, removed: removeCopies });
}

export function useRepo<T>(read: (repo: Repo) => Promise<T>, key?: string) {
  return useLive(async () => read(await getRepo()), key);
}

export type {
  BodyCheck, ChatMessage, Diet, Experience, FoodGoal, Goal, Meal, MealSlot, Note, Outing, PlanItem, Profile, Repo, Session, SessionDraft, Sex, ShareState, Track, TrainingSet, Video, WaterDay, Weight, Workout,
} from './repo';
