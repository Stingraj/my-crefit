import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Row, Section, Text } from '@/design/ui';
import { clock } from '@/domain/dates';
import { comparison, distanceText, kmh, pace, type OutdoorRecord, type Trip } from '@/domain/outings';
import type { Kind } from '@/domain/track';
import { useToday } from '@/lib/history';
import { RouteMap } from '@/map/RouteMap';

/** A number with its unit underneath. */
export function Figure({ value, label }: { value: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.figure}>
      <Text kind="figure" adjustsFontSizeToFit numberOfLines={1}>{value}</Text>
      <Text kind="small" tone="soft">{label}</Text>
    </View>
  );
}

/** The route as a small drawing for lists. It shows the shape, not the place. */
export function RouteShape({ shape, size = 44 }: { shape?: string; size?: number }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size }}>
      {shape ? <Svg width={size} height={size} viewBox="0 0 100 100"><Path d={shape} stroke={theme.ink} strokeWidth={(line.thin + 0.5) * (100 / size)} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg> : null}
    </View>
  );
}

/** Map, numbers, comparison and kilometres of one finished run or skate. */
export function OutdoorReview({ kind, trip, trips, records }: { kind: Kind; trip: Trip; trips: readonly Trip[]; records: readonly OutdoorRecord[] }) {
  const today = useToday();
  const { data: route } = useRepo((repo) => (trip.recording ? repo.route(trip.recording) : Promise.resolve(null)), trip.recording ?? '');
  const { outing } = trip;
  const speed = pace(trip.metres, trip.seconds);
  const compared = comparison(kind, trip, trips, today);
  const lost = outing && outing.lost_seconds >= 30 ? outing.lost_seconds : 0;
  const top = kind === 'skate' ? outing?.top_speed : null;
  return (
    <View>
      {route?.length ? <View style={styles.map}><RouteMap legs={route} label={`Map of your ${kind}, ${distanceText(trip.metres)}`} /></View> : null}
      <View style={styles.figures}>
        {trip.metres ? <Figure value={(trip.metres / 1000).toFixed(2)} label="kilometres" /> : null}
        {trip.seconds ? <Figure value={clock(trip.seconds)} label="time" /> : null}
        {kind === 'run' && speed ? <Figure value={clock(speed)} label="per kilometre" /> : null}
        {kind === 'skate' && speed ? <Figure value={kmh(1000 / speed).replace(' km/h', '')} label="km/h on average" /> : null}
      </View>
      {compared ? <Text style={{ marginTop: space.m }}>{compared}</Text> : null}
      {lost ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>GPS had no signal for {clock(lost)}. The route is a straight line there, so the distance is less exact.</Text> : null}
      {trip.recording && !outing ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>You corrected these numbers by hand, so the kilometre times of the recording no longer count.</Text> : null}
      {records.length ? (
        <Section title={records.length === 1 ? 'New record' : 'New records'}>
          {records.map((r, i) => <Row key={r.title} title={r.title} value={r.value} last={i === records.length - 1} />)}
        </Section>
      ) : null}
      {kind === 'run' && outing && outing.splits.length > 1 ? <Splits splits={outing.splits} /> : null}
      {top || outing?.climb ? (
        <View style={{ marginTop: space.l }}>
          {top ? <Row title="Top speed" detail="Held for at least four seconds" value={kmh(top)} last={!outing?.climb} /> : null}
          {outing?.climb ? <Row title="Climbed" detail="Rough, because phones measure height poorly" value={`about ${outing.climb} m`} last /> : null}
        </View>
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
    <Section title="Each kilometre">
      <Text kind="small" tone="soft" style={{ marginBottom: space.s }}>The longer the line, the faster you were. Kilometre {quickest + 1} was the fastest.</Text>
      {(all ? splits : splits.slice(0, FIRST)).map((seconds, i) => (
        <View key={i} accessible accessibilityLabel={`Kilometre ${i + 1}: ${clock(seconds)}${i === quickest ? ', the fastest' : ''}`} style={styles.split}>
          <Text kind="label" tone="soft" style={styles.number}>{i + 1}</Text>
          <View style={styles.lane}><View style={{ width: `${(best / seconds) * 100}%`, height: line.thick, borderRadius: line.thick, backgroundColor: i === quickest ? theme.accent : theme.ink }} /></View>
          <Text kind="strong" style={styles.time}>{clock(seconds)}</Text>
        </View>
      ))}
      {!all && splits.length > FIRST ? <Button kind="text" title={`Show all ${splits.length} kilometres`} onPress={() => setAll(true)} /> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  map: { height: 300, borderRadius: 16, overflow: 'hidden' },
  figures: { flexDirection: 'row', gap: space.l, marginTop: space.xl },
  figure: { flex: 1 },
  split: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 36 },
  number: { width: 24, fontVariant: ['tabular-nums'] },
  lane: { flex: 1 },
  time: { minWidth: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
