import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';

import { openDb } from '@/db/client';
import { notifyChange } from '@/db/changes';

/**
 * Receives positions while the phone check runs, also with the screen off. The
 * system may start this file without any screen, so it only writes to the database.
 */
export const GPS_CHECK = 'motion-gps-check';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(GPS_CHECK, async ({ data, error }) => {
  if (error || !data) return;
  const db = await openDb();
  const hidden = AppState.currentState === 'active' ? 0 : 1;
  for (const { timestamp, coords } of data.locations) {
    await db.run('INSERT INTO gps_check_points (recorded_at, latitude, longitude, accuracy, in_background) VALUES (?, ?, ?, ?, ?)',
      [Math.round(timestamp), coords.latitude, coords.longitude, coords.accuracy, hidden]);
  }
  notifyChange();
});
