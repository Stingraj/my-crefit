import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { tap, Text } from '@/design/ui';
import { dayLabel, daysBetween, type Day } from '@/domain/dates';
import type { Point } from '@/domain/stats';

const HEIGHT = 150;

/** Rounds up to a number that is easy to read on an axis. */
function niceMax(value: number): number {
  if (value <= 5) return 5;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((n) => n * size).find((n) => n >= value)!;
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
            <Line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke={theme.track} strokeWidth={1.5} />
            <Line x1={0} x2={width} y1={y(max)} y2={y(max)} stroke={theme.track} strokeWidth={1} />
            {target ? <Line x1={0} x2={width} y1={y(target.value)} y2={y(target.value)} stroke={theme.soft} strokeWidth={1.5} strokeDasharray="6 4" /> : null}
            {points.length > 1 ? <Path d={points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day)} ${y(p.value)}`).join('')} stroke={theme.accent} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" /> : null}
            {points.length <= 20 ? points.map((p) => <Circle key={p.day} cx={x(p.day)} cy={y(p.value)} r={4} fill={theme.accent} stroke={theme.card} strokeWidth={2} />) : null}
            <Circle cx={x(chosen.day)} cy={y(chosen.value)} r={7} fill={theme.accent} stroke={theme.card} strokeWidth={3} />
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
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xs },
});
