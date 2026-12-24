import { router } from 'expo-router';
import { View } from 'react-native';

import { Row } from '@/design/ui';
import { dayLabel, type Day } from '@/domain/dates';
import { tripText, type Trip } from '@/domain/outings';
import type { Kind } from '@/domain/track';

import { RouteShape } from './Outdoor';

/** Runs, walks, rides or skates as a list, with the shape of each route. */
export function Trips({ kind, trips, shapes, today }: { kind: Kind; trips: readonly Trip[]; shapes: Record<string, string>; today: Day }) {
  return (
    <View>
      {trips.map((trip, i) => (
        <Row key={trip.session.id} left={<RouteShape kind={kind} shape={trip.recordings.map((id) => shapes[id]).find(Boolean)} />} title={dayLabel(trip.session.day, today)} detail={tripText(kind, trip) || trip.session.title}
          last={i === trips.length - 1} onPress={() => router.push(`/session/${trip.session.id}`)} />
      ))}
    </View>
  );
}
