import * as Location from 'expo-location';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Kind } from '@/domain/track';

import { GPS_CHECK } from './gpsTask';
import { TRACK } from './trackTask';

/** Whether MOTION may use precise GPS right now. `off` means location is switched off for the whole phone. */
export type Access = 'ok' | 'ask' | 'denied' | 'approximate' | 'off';

const judge = (p: Location.LocationPermissionResponse, asked: boolean): Access => {
  if (!p.granted) return asked || !p.canAskAgain ? 'denied' : 'ask';
  return p.android?.accuracy === 'coarse' || p.ios?.accuracy === 'reduced' ? 'approximate' : 'ok';
};

export async function access(): Promise<Access> {
  if (!(await Location.hasServicesEnabledAsync())) return 'off';
  return judge(await Location.getForegroundPermissionsAsync(), false);
}

/** Shows the phone's own question. Only call this after the app has said what it records. */
export async function ask(): Promise<Access> {
  const result = judge(await Location.requestForegroundPermissionsAsync(), true);
  // Without this, Android records but hides the notification that says so.
  if (result === 'ok' && Platform.OS === 'android' && Number(Platform.Version) >= 33) await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => undefined);
  return result;
}

const has = (task: string) => Location.hasStartedLocationUpdatesAsync(task).catch(() => false);
export const isMeasuring = () => has(TRACK);

/** Starts measuring, or puts Android's tracking notification back when it already runs. Fails when the phone wouldn't give any position. */
export async function begin(kind: Kind) {
  const now = await access();
  if (now !== 'ok') throw new Error(`No location: ${now}`);
  if (await has(GPS_CHECK)) await Location.stopLocationUpdatesAsync(GPS_CHECK).catch(() => undefined);
  await Location.startLocationUpdatesAsync(TRACK, {
    accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0,
    // Android hands positions over as background jobs and limits how many an app may run. With the screen
    // off, ten seconds go into one job. One job for every second could be held back, and positions lost.
    ...(Platform.OS === 'android' && { deferredUpdatesInterval: 10_000 }),
    activityType: kind === 'skate' ? Location.ActivityType.OtherNavigation : Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: `MOTION is recording your ${kind}`, notificationBody: 'Open the app to pause or finish.', notificationColor: '#FF5A1F', killServiceOnDestroy: false },
  });
}

export async function end() {
  if (await isMeasuring()) await Location.stopLocationUpdatesAsync(TRACK);
}

export type Spot = { latitude: number; longitude: number; accuracy: number | null };

/** Follows the position before anything is recorded, to show whether GPS is ready. Nothing is saved. */
export function watch(onSpot: (spot: Spot) => void): () => void {
  let over = false;
  let stop: (() => void) | undefined;
  Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 }, ({ coords }) => { if (!over) onSpot(coords); })
    .then((subscription) => { if (over) subscription.remove(); else stop = () => subscription.remove(); }, () => undefined);
  return () => { over = true; stop?.(); };
}
