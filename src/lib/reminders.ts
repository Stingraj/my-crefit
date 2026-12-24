import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import type { Reminder } from '@/domain/reminders';

/** Reminders are planned on this phone and come from this phone. No server knows about them. */
export const canRemind = true;
const CHANNEL = 'reminders';

// Whoever is in the app already doesn't need to be told.
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false }) });

/** Android shows its question only when there is a channel. */
async function channel() {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Reminders', importance: Notifications.AndroidImportance.DEFAULT });
}

export const mayRemind = async () => (await Notifications.getPermissionsAsync()).granted;
/** Asks once. After a no, only the phone's settings can change it. */
export async function askToRemind(): Promise<boolean> {
  await channel();
  return (await mayRemind()) || (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } })).granted;
}

let waiting: readonly Reminder[] | null = null;
let working = false;
/** Replaces every reminder that is planned. While one plan is being written, only the newest of the next ones counts. */
export async function planOnPhone(list: readonly Reminder[]) {
  waiting = list;
  if (working) return;
  working = true;
  try {
    while (waiting) {
      const next: readonly Reminder[] = waiting;
      waiting = null;
      await Notifications.cancelAllScheduledNotificationsAsync();
      if (!next.length || !(await mayRemind())) continue;
      await channel();
      for (const r of next) {
        if (waiting) break;
        await Notifications.scheduleNotificationAsync({
          identifier: r.id, content: { title: r.title, body: r.body, data: { url: r.url } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
        });
      }
    }
  } finally { working = false; }
}

/** Opens the screen a reminder is about, also when tapping it started the app. */
export function useReminderTap() {
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const request = response?.notification.request;
    const url = request?.content.data?.url;
    if (!request || typeof url !== 'string' || !url.startsWith('/')) return;
    const key = `${request.identifier}-${response.notification.date}`;
    if (handled.current === key) return;
    handled.current = key;
    Notifications.clearLastNotificationResponse();
    router.navigate(url as Href);
  }, [response]);
}
