import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { getRepo } from '@/db';
import { sayKilometres } from '@/lib/voice';

/** Receives positions while something is recorded, also with the screen locked or without any screen at all. */
export const TRACK = 'motion-track';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TRACK, async ({ data, error }) => {
  if (error || !data) return;
  const repo = await getRepo();
  await repo.addFixes(data.locations.map(({ timestamp, coords }) => ({
    at: timestamp, latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy,
    altitude: coords.altitude, altitude_accuracy: coords.altitudeAccuracy, speed: coords.speed,
  })));
  // Nothing is being recorded any more, so the phone must not keep measuring.
  if (await repo.track()) await sayKilometres();
  else await Location.stopLocationUpdatesAsync(TRACK).catch(() => undefined);
});
