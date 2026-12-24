import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Position } from '@/domain/track';

import type { Access, Gps } from './recorder';

/**
 * GPS on a phone. Positions arrive through a background task, so they keep coming
 * with the screen off. The phone may even start the app just to hand them over,
 * without a screen. That is why index.ts loads this file, and not a screen.
 */
const RECORDING = 'motion-recording';
let deliver: (points: Position[]) => Promise<void> = async () => undefined;
export function onPositions(take: (points: Position[]) => Promise<void>) { deliver = take; }

const toPosition = ({ timestamp, coords }: Location.LocationObject): Position => ({ at: Math.round(timestamp), latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, altitude: coords.altitude });

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(RECORDING, async ({ data, error }) => {
  if (!error && data) await deliver(data.locations.map(toPosition));
});

const OPTIONS = { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 };
const NAMES = { run: 'run', walk: 'walk', ride: 'ride', skate: 'skate session' };

export const gps: Gps = {
  async access(ask): Promise<Access> {
    if (!(await Location.hasServicesEnabledAsync())) return 'off';
    let permission = await Location.getForegroundPermissionsAsync();
    // Android can allow an approximate place only. That is off by a kilometre or more.
    const rough = () => permission.android?.accuracy === 'coarse';
    if (ask && (!permission.granted || rough())) permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return permission.status === Location.PermissionStatus.UNDETERMINED ? 'ask' : 'denied';
    if (rough()) return 'rough';
    // Android 13 and newer hide the “recording” notification unless you allow it. Recording works either way.
    if (ask && Platform.OS === 'android' && Platform.Version >= 33) await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => undefined);
    return 'ok';
  },
  start: (sport) => Location.startLocationUpdatesAsync(RECORDING, {
    ...OPTIONS, activityType: Location.ActivityType.Fitness, pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
    // Without `killServiceOnDestroy` the recording goes on when the app is swiped away.
    foregroundService: { notificationTitle: `MOTION is recording your ${NAMES[sport]}`, notificationBody: 'Tap to see your time and distance.', killServiceOnDestroy: false },
  }),
  async stop() {
    if (await Location.hasStartedLocationUpdatesAsync(RECORDING)) await Location.stopLocationUpdatesAsync(RECORDING);
  },
};

/** Positions while a screen is open, to show how good GPS is before the start. Returns how to stop. */
export function watch(listener: (point: Position) => void): () => void {
  const watching = Location.watchPositionAsync(OPTIONS, (location) => listener(toPosition(location))).catch(() => null);
  return () => { void watching.then((w) => w?.remove()); };
}
