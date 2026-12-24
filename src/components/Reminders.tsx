import { useEffect, useRef } from 'react';

import { useSetting } from '@/db/settings';
import { anyOn, planReminders, type ReminderSettings } from '@/domain/reminders';
import { useHistory } from '@/lib/history';
import { canRemind, planOnPhone, useReminderTap } from '@/lib/reminders';

/** Keeps the planned reminders right whenever something is saved. Shows nothing. */
export function Reminders() {
  useReminderTap();
  const { data: history } = useHistory();
  const [settings] = useSetting<ReminderSettings | null>('reminders', null);
  const last = useRef('');
  useEffect(() => {
    if (!canRemind || history === undefined) return undefined;
    // Several changes in a row, like the sets of a session, are planned once.
    const timer = setTimeout(() => {
      // Without a profile, for example after deleting everything, nothing may be left behind.
      const list = history && settings && anyOn(settings) ? planReminders(settings, history, new Date()) : [];
      const key = JSON.stringify(list);
      if (key === last.current) return;
      last.current = key;
      planOnPhone(list).catch(() => { last.current = ''; });
    }, 1500);
    return () => clearTimeout(timer);
  }, [history, settings]);
  return null;
}
