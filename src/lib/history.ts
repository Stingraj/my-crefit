import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useRepo } from '@/db';
import { toDay } from '@/domain/dates';
import type { History } from '@/domain/today';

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

/** Everything the coach and the progress screens calculate from. */
export function useHistory() {
  const today = useToday();
  return useRepo(async (repo): Promise<History | null> => {
    const profile = await repo.profile();
    if (!profile) return null;
    const [checks, sessions, sets, nights, meals, weights, water] = await Promise.all([
      repo.bodyChecks(), repo.sessions(), repo.sets(), repo.nights(), repo.meals(), repo.weights(), repo.waterDays(),
    ]);
    return { profile, checks, sessions, sets, nights, meals, weights, water, today };
  }, today);
}
