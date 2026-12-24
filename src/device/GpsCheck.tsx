import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import { openDb } from '@/db/client';
import { notifyChange } from '@/db/changes';
import { useLive } from '@/db/live';
import { space } from '@/design/tokens';
import { Button, Row, Text } from '@/design/ui';

import { GPS_CHECK } from './gpsTask';

type Point = { recorded_at: number; accuracy: number | null; in_background: number };
type State = 'ready' | 'running' | 'denied' | 'off' | 'failed';

/** Records real positions, so you can see whether tracking survives a locked screen. */
export function GpsCheck() {
  const [state, setState] = useState<State>('ready');
  const [reason, setReason] = useState('');
  const { data: points = [] } = useLive<Point[]>((db) => db.all('SELECT recorded_at, accuracy, in_background FROM gps_check_points ORDER BY recorded_at'));

  useEffect(() => { void Location.hasStartedLocationUpdatesAsync(GPS_CHECK).then((on) => { if (on) setState('running'); }, () => undefined); }, []);

  const clear = useCallback(async () => { await (await openDb()).run('DELETE FROM gps_check_points'); notifyChange(); }, []);
  const start = async () => {
    try {
      if (!(await Location.hasServicesEnabledAsync())) { setState('off'); return; }
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) { setState('denied'); return; }
      await clear();
      await Location.startLocationUpdatesAsync(GPS_CHECK, {
        accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0,
        activityType: Location.ActivityType.Fitness, pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
        foregroundService: { notificationTitle: 'MOTION is checking GPS', notificationBody: 'Open the app to stop.', killServiceOnDestroy: true },
      });
      setState('running');
    } catch (error) {
      setReason(error instanceof Error ? error.message : String(error));
      setState('failed');
    }
  };
  const stop = async () => {
    try { await Location.stopLocationUpdatesAsync(GPS_CHECK); } catch { /* It had already stopped. */ }
    setState('ready');
  };

  const hidden = points.filter((p) => p.in_background).length;
  const gap = points.slice(1).reduce((most, p, i) => Math.max(most, p.recorded_at - points[i]!.recorded_at), 0) / 1000;
  const last = points.at(-1);

  return (
    <View style={{ gap: space.m }}>
      <Text tone="soft">Start it, lock your phone, walk for two minutes, then come back. Positions stay on this phone. You can delete them here.</Text>
      {state === 'denied' ? <Notice text="MOTION may not use your location. Allow it in your phone’s settings, then try again." /> : null}
      {state === 'off' ? <Text tone="error">Location is turned off on this phone. Turn it on, then try again.</Text> : null}
      {state === 'failed' ? <Text tone="error">GPS didn’t start. {reason}</Text> : null}
      {points.length ? (
        <View>
          <Row title="Positions recorded" value={String(points.length)} />
          <Row title="Recorded with the app hidden" value={String(hidden)} />
          <Row title="Longest gap" value={`${Math.round(gap)} seconds`} />
          <Row title="Latest accuracy" value={last?.accuracy == null ? 'Unknown' : `${Math.round(last.accuracy)} metres`} last />
        </View>
      ) : state === 'running' ? <Text>Waiting for the first position. This works best outside.</Text> : null}
      {state === 'running' ? <Button title="Stop GPS check" onPress={() => void stop()} /> : <Button kind="quiet" title="Start GPS check" onPress={() => void start()} />}
      {points.length && state !== 'running' ? <Button kind="danger" title="Delete these positions" onPress={() => void clear()} /> : null}
    </View>
  );
}

export function Notice({ text }: { text: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text tone="error">{text}</Text>
      <Button kind="text" title="Open settings" onPress={() => void Linking.openSettings()} />
    </View>
  );
}
