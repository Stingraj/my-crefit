import { useRootNavigationState } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useRepo } from '@/db';
import { useSetting } from '@/db/settings';
import { anyOn, planReminders, type ReminderSettings } from '@/domain/reminders';
import { useHistory } from '@/lib/history';
import { canRemind, planOnPhone, useReminderTap } from '@/lib/reminders';

/** Keeps the planned reminders right whenever something is saved. Shows nothing. */
export function Reminders() {
  const { data: history } = useHistory();
  // Nobody wants to hear “Shall we move?” in the middle of a run.
  const { data: busy = false } = useRepo(async (repo) => !!(await repo.track()) || !!(await repo.openSession()));
  const screens = useRootNavigationState();
  useReminderTap(!!history?.profile.onboarded_at && !!screens?.key);
  const [settings] = useSetting<ReminderSettings | null>('reminders', null);
  // What is planned on the phone now. Empty means it has to be planned again.
  const last = useRef('');
  // Someone may have just allowed reminders in the phone's settings.
  const [visits, setVisits] = useState(0);
  useEffect(() => {
    if (!canRemind) return undefined;
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') setVisits((n) => n + 1); });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!canRemind || history === undefined) return undefined;
    // Several changes in a row, like the sets of a session, are planned once.
    const timer = setTimeout(() => {
      // Without a profile, for example after deleting everything, nothing may be left behind.
      const list = history && settings && anyOn(settings) ? planReminders(settings, history, new Date(), busy) : [];
      const key = JSON.stringify(list);
      if (key === last.current) return;
      last.current = key;
      const again = () => { if (last.current === key) last.current = ''; };
      planOnPhone(list).then((planned) => { if (!planned) again(); }, again);
    }, 1500);
    return () => clearTimeout(timer);
  }, [history, settings, visits, busy]);
  return null;
}
