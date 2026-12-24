import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { buildLibrary, STANDARD } from '@/content/library';
import { useRepo, type Repo } from '@/db';
import { shareRead } from '@/db/changes';
import { toDay } from '@/domain/dates';
import type { History, Running } from '@/domain/today';

/** Today's date, updated when the app comes back after midnight. */
export function useToday(): string {
  const [day, setDay] = useState(() => toDay(new Date()));
  useEffect(() => {
    const update = () => setDay(toDay(new Date()));
    const app = AppState.addEventListener('change', update);
    const timer = setInterval(update, 60_000);
    return () => { app.remove(); clearInterval(timer); };
  }, []);
  return day;
}

/** Built-in exercises together with the user's own exercises and targets. */
export const readLibrary = shareRead(async (repo: Repo) => {
  const [own, goals] = await Promise.all([repo.ownExercises(), repo.skillGoals()]);
  return buildLibrary(own, goals);
});

const readRecords = shareRead(async (repo: Repo): Promise<Omit<History, 'today'> | null> => {
  const profile = await repo.profile();
  if (!profile) return null;
  const [checks, sessions, sets, library, nights, meals, weights, water, running] = await Promise.all([
    repo.bodyChecks(), repo.sessions(), repo.sets(), readLibrary(repo), repo.nights(), repo.meals(), repo.weights(), repo.waterDays(), repo.running(),
  ]);
  return { profile, checks, sessions, sets, library, nights, meals, weights, water, running };
});

/** Everything the coach and the progress screens calculate from. */
export function useHistory() {
  const today = useToday();
  return useRepo(async (repo): Promise<History | null> => {
    const records = await readRecords(repo);
    return records && { ...records, today };
  }, today);
}

const NOTHING: Running = { plans: [], goals: [], challenges: [], shoes: [] };

/** One session with everything that was recorded, for training and for its review. */
export function useSession(id: string) {
  return useRepo(async (repo) => {
    const [session, records, outings] = await Promise.all([repo.session(id), readRecords(repo), repo.outings()]);
    return { session, outings, sessions: records?.sessions ?? [], sets: records?.sets ?? [], library: records?.library ?? STANDARD, running: records?.running ?? NOTHING };
  }, id);
}
