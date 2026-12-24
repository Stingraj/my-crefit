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

export type { Activity, BodyCheck, ChatMessage, Diet, Experience, FoodGoal, Goal, Meal, MealSlot, PlanItem, Profile, Repo, Session, Sex, TrainingSet, WaterDay, Weight } from './repo';
