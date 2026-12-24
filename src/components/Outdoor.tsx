import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Card, Icon, Row, Section, Text } from '@/design/ui';
import { clock } from '@/domain/dates';
import { comparison, distanceText, kmh, newRecords, pace, type Trip } from '@/domain/outings';
import type { Kind } from '@/domain/track';
import { useToday } from '@/lib/history';
import { RouteMap } from '@/map/RouteMap';

import { Thumb } from './Hero';
import { Facts } from './workout';

/** A number with its unit underneath. */
export function Figure({ value, label }: { value: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.figure}>
      <Text kind="figure" adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
      <Text kind="small" tone="soft">{label}</Text>
    </View>
  );
}

/** The route as a small drawing for lists. It shows the shape, not the place. Without a route, Mo stands in. */
export function RouteShape({ kind, shape, size = 48 }: { kind: Kind; shape?: string; size?: number }) {
  const theme = useTheme();
  if (!shape) return <Thumb move={kind} size={size} />;
  const inside = size * 0.74;
  return (
    <View style={[styles.shape, { width: size, height: size, borderRadius: size * 0.28, backgroundColor: theme.sun }]}>
      <Svg width={inside} height={inside} viewBox="0 0 100 100"><Path d={shape} stroke={theme.hue.train.text} strokeWidth={(line.thin + 0.5) * (100 / inside)} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
    </View>
  );
}

/** The finished route across the top of a page. */
export function RouteTop({ id, label }: { id: string; label: string }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { data: route } = useRepo((repo) => repo.route(id), id);
  return <View style={[styles.top, { height: Math.min(width * 0.92, 400), backgroundColor: theme.fill }]}>{route?.length ? <RouteMap legs={route} label={label} /> : null}</View>;
}

/** Numbers, comparison and kilometres of one finished run or skate. */
export function OutdoorReview({ kind, trip, trips }: { kind: Kind; trip: Trip; trips: readonly Trip[] }) {
  const today = useToday();
  const theme = useTheme();
  const { outing } = trip;
  const speed = pace(trip.metres, trip.seconds);
  const compared = comparison(kind, trip, trips, today);
  const records = newRecords(kind, trip, trips);
  const lost = outing && outing.lost_seconds >= 30 ? outing.lost_seconds : 0;
  const top = kind === 'skate' ? outing?.top_speed : null;
  return (
    <View>
      <Facts items={[
        ...(trip.metres ? [{ label: 'Distance', value: (trip.metres / 1000).toFixed(2), unit: 'km' }] : []),
        ...(trip.seconds ? [{ label: 'Time', value: clock(trip.seconds) }] : []),
        ...(speed ? [kind === 'run' ? { label: 'Pace', value: clock(speed), unit: '/km' } : { label: 'Average', value: kmh(1000 / speed).replace(' km/h', ''), unit: 'km/h' }] : []),
      ]} />
      {compared ? <Text kind="strong" style={{ marginTop: space.l }}>{compared}</Text> : null}
      {lost ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>GPS had no signal for {clock(lost)}. The route is a straight line there, so the distance is less exact.</Text> : null}
      {trip.recording && !outing ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>You corrected these numbers by hand, so the kilometre times of the recording no longer count.</Text> : null}
      {records.length ? (
        <Section title={records.length === 1 ? 'New record' : 'New records'} card>
          {records.map((r, i) => <Row key={r.title} left={<Icon name="trophy" color={theme.hue.train.text} />} title={r.title} value={r.value} last={i === records.length - 1} />)}
        </Section>
      ) : null}
      {kind === 'run' && outing && outing.splits.length > 1 ? <Splits splits={outing.splits} /> : null}
      {top || outing?.climb ? (
        <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
          {top ? <Row title="Top speed" detail="Held for at least four seconds" value={kmh(top)} last={!outing?.climb} /> : null}
          {outing?.climb ? <Row title="Climbed" detail="Rough, because phones measure height poorly" value={`about ${outing.climb} m`} last /> : null}
        </Card>
      ) : null}
    </View>
  );
}

const FIRST = 10;

/** Time for each full kilometre. A longer line is a faster kilometre. */
function Splits({ splits }: { splits: readonly number[] }) {
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const best = Math.min(...splits);
  const quickest = splits.indexOf(best);
  return (
    <Section title="Each kilometre"><Card>
      <Text kind="small" tone="soft" style={{ marginBottom: space.s }}>The longer the line, the faster you were. Kilometre {quickest + 1} was the fastest.</Text>
      {(all ? splits : splits.slice(0, FIRST)).map((seconds, i) => (
        <View key={i} accessible accessibilityLabel={`Kilometre ${i + 1}: ${clock(seconds)}${i === quickest ? ', the fastest' : ''}`} style={styles.split}>
          <Text kind="label" tone="soft" style={styles.number}>{i + 1}</Text>
          <View style={styles.lane}><View style={{ width: `${(best / seconds) * 100}%`, height: line.thick, borderRadius: line.thick, backgroundColor: i === quickest ? theme.accent : theme.sun }} /></View>
          <Text kind="strong" style={styles.time}>{clock(seconds)}</Text>
        </View>
      ))}
      {!all && splits.length > FIRST ? <Button kind="text" title={`Show all ${splits.length} kilometres`} onPress={() => setAll(true)} /> : null}
    </Card></Section>
  );
}

const styles = StyleSheet.create({
  shape: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  top: { overflow: 'hidden', borderBottomLeftRadius: 40, borderBottomRightRadius: 40 },
  figure: { flex: 1 },
  split: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 36 },
  number: { width: 24, fontVariant: ['tabular-nums'] },
  lane: { flex: 1 },
  time: { minWidth: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
