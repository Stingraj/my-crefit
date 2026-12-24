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

let newest = 0;
let queue: Promise<unknown> = Promise.resolve();
/**
 * Replaces every reminder that is planned, one plan after the other. Of several waiting plans only the newest counts.
 * Resolves to false when the phone doesn't allow reminders, so it can be tried again.
 */
export function planOnPhone(list: readonly Reminder[]): Promise<boolean> {
  const mine = ++newest;
  const write = async () => {
    if (mine !== newest) return true;
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!list.length) return true;
    if (!(await mayRemind())) return false;
    await channel();
    for (const r of list) {
      if (mine !== newest) return true;
      await Notifications.scheduleNotificationAsync({
        identifier: r.id, content: { title: r.title, body: r.body, data: { url: r.url } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
      });
    }
    return true;
  };
  const done = queue.then(write);
  queue = done.catch(() => undefined);
  return done;
}

/** Opens the screen a reminder is about. When tapping it started the app, that waits until there are screens to open. */
export function useReminderTap(ready: boolean) {
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const request = response?.notification.request;
    const url = request?.content.data?.url;
    if (!ready || !request || typeof url !== 'string' || !url.startsWith('/')) return;
    const key = `${request.identifier}-${response.notification.date}`;
    if (handled.current === key) return;
    handled.current = key;
    Notifications.clearLastNotificationResponse();
    router.navigate(url as Href);
  }, [ready, response]);
}
