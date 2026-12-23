import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { tap, Text } from '@/design/ui';
import { dayLabel, daysBetween, type Day } from '@/domain/dates';
import type { Bucket, Point } from '@/domain/stats';

const HEIGHT = 132;

/** Rounds up to a number that is easy to read on an axis. */
export function niceMax(value: number): number {
  if (value <= 5) return 5;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((n) => n * size).find((n) => n >= value)!;
}

/** Bars over time. The headline is the whole period until a bar is tapped. Tapping it again goes back. */
export function Bars({ buckets, values, format, today, headline, detail }: { buckets: readonly Bucket[]; values: readonly number[]; format: (value: number) => string; today: Day; headline: string; detail: string }) {
  const theme = useTheme();
  const now = buckets.findIndex((b) => b.from <= today && today <= b.to);
  const [picked, setPicked] = useState<string | null>(null);
  const found = buckets.findIndex((b) => b.from === picked);
  const chosen = found >= 0 ? found : Math.max(0, now);
  const max = niceMax(Math.max(...values, 1));
  return (
    <View>
      <View accessibilityLiveRegion="polite" style={styles.read}>
        <Text kind="figure">{found >= 0 ? format(values[found]!) : headline}</Text>
        <Text kind="small" tone="soft">{found >= 0 ? buckets[found]!.name : detail}</Text>
      </View>
      <View style={styles.plot}>
        <View style={styles.bars}>
          {[1, 0.5].map((part) => <View key={part} style={[styles.grid, { bottom: HEIGHT * part, backgroundColor: theme.track }]} />)}
          {buckets.map((bucket, i) => (
            <Pressable key={bucket.from} accessibilityRole="button" accessibilityLabel={`${bucket.name}: ${format(values[i]!)}`} accessibilityState={{ selected: i === found }}
              onPress={() => { tap(); setPicked(picked === bucket.from ? null : bucket.from); }} style={styles.slot}>
              <View style={[styles.bar, buckets.length > 14 ? { marginHorizontal: 1 } : { marginHorizontal: 4 }, { height: values[i] ? Math.max(3, (values[i]! / max) * HEIGHT) : 0, backgroundColor: i === chosen ? theme.accent : theme.ink }]} />
            </Pressable>
          ))}
        </View>
        <View style={styles.scale} aria-hidden>
          <Text kind="small" tone="soft">{max}</Text>
          <Text kind="small" tone="soft">{max / 2}</Text>
          <Text kind="small" tone="soft">0</Text>
        </View>
      </View>
      <View style={[styles.base, { backgroundColor: theme.ink }]} />
      <View style={styles.labels} aria-hidden>
        {buckets.map((bucket, i) => (
          <View key={bucket.from} style={styles.label}>
            {/* Month labels are wider than their slot. */}
            {bucket.label ? <Text kind="small" tone={i === chosen && buckets.length <= 14 ? 'ink' : 'soft'} style={styles.labelText}>{bucket.label}</Text> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const PAD = 7;

/** How one exercise developed, one point for each day it was practised. */
export function Trend({ points, target, format, today, summary }: { points: readonly Point[]; target?: { value: number; label: string }; format: (value: number) => string; today: Day; summary: string }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<Day | null>(null);
  const last = points.at(-1);
  if (!last) return null;
  const chosen = points.find((p) => p.day === picked) ?? last;
  const max = niceMax(Math.max(...points.map((p) => p.value), target?.value ?? 0));
  const first = points[0]!;
  const span = Math.max(1, daysBetween(first.day, last.day));
  const x = (day: Day) => (points.length === 1 ? width / 2 : PAD + (daysBetween(first.day, day) / span) * (width - PAD * 2));
  const y = (value: number) => PAD + (1 - value / max) * (HEIGHT - PAD * 2);
  const nearest = (at: number) => points.reduce((best, p) => (Math.abs(x(p.day) - at) < Math.abs(x(best.day) - at) ? p : best), first);
  return (
    <View>
      <View accessibilityLiveRegion="polite" style={styles.read}>
        <Text kind="figure">{format(chosen.value)}</Text>
        <Text kind="small" tone="soft">{[dayLabel(chosen.day, today), chosen.text].filter(Boolean).join(', ')}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={summary} accessibilityHint="Tap a point to read its value" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={(e) => { tap(); setPicked(nearest(e.nativeEvent.locationX ?? width).day); }} style={{ height: HEIGHT }}>
        {width ? (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            <Line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke={theme.ink} strokeWidth={line.thin} />
            <Line x1={0} x2={width} y1={y(max)} y2={y(max)} stroke={theme.track} strokeWidth={1} />
            {target ? <Line x1={0} x2={width} y1={y(target.value)} y2={y(target.value)} stroke={theme.soft} strokeWidth={1.5} strokeDasharray="6 4" /> : null}
            {points.length > 1 ? <Path d={points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day)} ${y(p.value)}`).join('')} stroke={theme.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" /> : null}
            {points.length <= 20 ? points.map((p) => <Circle key={p.day} cx={x(p.day)} cy={y(p.value)} r={4} fill={theme.ink} stroke={theme.background} strokeWidth={2} />) : null}
            <Circle cx={x(chosen.day)} cy={y(chosen.value)} r={7} fill={theme.accent} stroke={theme.background} strokeWidth={2} />
          </Svg>
        ) : null}
      </Pressable>
      <View style={styles.ends} aria-hidden>
        <Text kind="small" tone="soft">{points.length > 1 ? dayLabel(first.day, today) : ''}</Text>
        <Text kind="small" tone="soft">{points.length > 1 ? dayLabel(last.day, today) : ''}</Text>
      </View>
      {target ? <Text kind="small" tone="soft">The dashed line is your target: {target.label}.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  read: { marginBottom: space.m },
  plot: { flexDirection: 'row', gap: space.s },
  bars: { flex: 1, height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end' },
  grid: { position: 'absolute', left: 0, right: 0, height: 1 },
  // The whole column can be tapped, not only the bar.
  slot: { flex: 1, height: HEIGHT, justifyContent: 'flex-end', alignItems: 'stretch' },
  bar: { maxWidth: 24, width: 'auto', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  scale: { width: 30, height: HEIGHT + 20, marginVertical: -10, justifyContent: 'space-between' },
  base: { height: line.thin, marginRight: 38 },
  labels: { flexDirection: 'row', marginRight: 38, marginTop: space.xs },
  label: { flex: 1, alignItems: 'center', height: 20, overflow: 'visible' },
  labelText: { width: 36, textAlign: 'center' },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
});
