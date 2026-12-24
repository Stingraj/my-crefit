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
 claude/food-and-shopping
  BodyCheck, ChatMessage, Diet, Experience, FoodGoal, FoodPrice, Goal, Kitchen, Meal, MealSlot, Note, Outing, OwnFood, PlanItem, PlannedMeal, Profile, Repo, Session, SessionDraft, Sex, ShoppingMark, Track, TrainingSet, Video, WaterDay, Weight, Workout,

  BodyCheck, ChatMessage, Diet, Experience, FoodGoal, Goal, Meal, MealSlot, Note, Outing, PlanItem, Profile, Repo, Session, SessionDraft, Sex, ShareState, Track, TrainingSet, Video, WaterDay, Weight, Workout,
 claude/relaxed-gauss-vybf06
} from './repo';
