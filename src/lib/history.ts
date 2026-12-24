import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { STANDARD } from '@/content/library';
import { useRepo, type Repo } from '@/db';
import { shareRead } from '@/db/changes';
import { toDay } from '@/domain/dates';
import type { History, Running } from '@/domain/today';

 claude/confident-lovelace-ep6xih
import { loadLibrary } from './library';

/** Today's date, updated when the app comes back after midnight. */
export function useToday(): string {
  const [day, setDay] = useState(() => toDay(new Date()));

/** Something read from the clock. It is read again every minute and when the app comes back, so a screen left open never shows an old time. */
function useClock<T extends string | number>(read: () => T): T {
  const [value, setValue] = useState(read);
claude/relaxed-gauss-vybf06
  useEffect(() => {
    const update = () => setValue(read());
    const app = AppState.addEventListener('change', update);
    const timer = setInterval(update, 60_000);
    return () => { app.remove(); clearInterval(timer); };
  }, [read]);
  return value;
}
const readDay = () => toDay(new Date());
const readHour = () => new Date().getHours();

export const useToday = (): string => useClock(readDay);
export const useHour = (): number => useClock(readHour);

/** Built-in exercises together with the user's own exercises and targets. */
export const readLibrary = shareRead(loadLibrary);

const readRecords = shareRead(async (repo: Repo): Promise<Omit<History, 'today'> | null> => {
  const profile = await repo.profile();
  if (!profile) return null;
  const [checks, sessions, sets, library, nights, meals, weights, water, running, kitchen] = await Promise.all([
    repo.bodyChecks(), repo.sessions(), repo.sets(), readLibrary(repo), repo.nights(), repo.meals(), repo.weights(), repo.waterDays(), repo.running(), repo.kitchen(),
  ]);
  return { profile, checks, sessions, sets, library, nights, meals, weights, water, running, kitchen };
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
