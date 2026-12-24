import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Card, Icon, Row, Section, Text } from '@/design/ui';
import { clock } from '@/domain/dates';
import { km } from '@/domain/evidence';
import { comparison, kmh, topOf, WORDS, type OutdoorRecord, type Trip } from '@/domain/outings';
import { usesSpeed, type Kind } from '@/domain/track';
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

/** The finished routes of one session across the top of a page. */
export function RouteTop({ ids, label }: { ids: string[]; label: string }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { data: route } = useRepo(async (repo) => (await Promise.all(ids.map((id) => repo.route(id)))).flatMap((legs) => legs ?? []), ids.join());
  return <View style={[styles.top, { height: Math.min(width * 0.92, 400), backgroundColor: theme.fill }]}>{route?.length ? <RouteMap legs={route} label={label} /> : null}</View>;
}

/** Numbers, comparison and kilometres of one finished run, walk, ride or skate. */
export function OutdoorReview({ kind, trip, trips, records }: { kind: Kind; trip: Trip; trips: readonly Trip[]; records: readonly OutdoorRecord[] }) {
  const today = useToday();
  const theme = useTheme();
  const { outings, pace: speed } = trip;
  const compared = comparison(kind, trip, trips, today);
  const missing = outings.reduce((n, o) => n + o.lost_seconds, 0);
  const lost = missing >= 30 ? missing : 0;
  const top = usesSpeed(kind) ? topOf(trip) : null;
  const climb = outings.reduce((n, o) => n + (o.climb ?? 0), 0);
  const split = kind !== 'skate' ? outings.filter((o) => o.splits.length > 1) : [];
  return (
    <View>
      <Facts items={[
        ...(trip.metres ? [{ label: 'Distance', value: km(trip.metres).toFixed(2), unit: 'km' }] : []),
        ...(trip.seconds ? [{ label: 'Time', value: clock(trip.seconds) }] : []),
        ...(speed ? [!usesSpeed(kind) ? { label: 'Pace', value: clock(speed), unit: '/km' } : { label: 'Average', value: kmh(1000 / speed).replace(' km/h', ''), unit: 'km/h' }] : []),
      ]} />
      {compared ? <Text kind="strong" style={{ marginTop: space.l }}>{compared}</Text> : null}
      {lost ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>For {clock(lost)}, GPS had no signal or you moved faster than anyone {WORDS[kind].does}. What wasn’t measured is a straight line. What was too fast isn’t counted.</Text> : null}
      {trip.recordings.length > outings.length ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>You corrected a recording by hand, so its kilometre times no longer count.</Text> : null}
      {records.length ? (
        <Section title={records.length === 1 ? 'New record' : 'New records'} card>
          {records.map((r, i) => <Row key={r.title} left={<Icon name="trophy" color={theme.hue.train.text} />} title={r.title} value={r.value} last={i === records.length - 1} />)}
        </Section>
      ) : null}
      {split.map((o, i) => <Splits key={o.id} title={split.length > 1 ? `Each kilometre, ${WORDS[kind].one} ${i + 1}` : 'Each kilometre'} splits={o.splits} />)}
      {top || climb ? (
        <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
          {top ? <Row title="Top speed" detail="Held for at least four seconds" value={kmh(top)} last={!climb} /> : null}
          {climb ? <Row title="Climbed" detail="Rough, because phones measure height poorly" value={`about ${climb} m`} last /> : null}
        </Card>
      ) : null}
    </View>
  );
}

const FIRST = 10;

/** Time for each full kilometre. A longer line is a faster kilometre. */
function Splits({ title, splits }: { title: string; splits: readonly number[] }) {
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const best = Math.min(...splits);
  const quickest = splits.indexOf(best);
  return (
    <Section title={title}><Card>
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
