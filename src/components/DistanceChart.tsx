import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { tap, Text } from '@/design/ui';
import { axis, type Sample } from '@/domain/route';

const HEIGHT = 140;
const PAD = 8;

/** Where the finger is, from the left edge. Browsers have another name for it. */
const across = (event: { locationX: number } | { offsetX: number }) => ('offsetX' in event ? event.offsetX : event.locationX);

/**
 * A value along the route. The headline is the whole run until a point is tapped. Tapping it again goes back.
 * Values beyond `limit` stay at the edge, so one stop doesn't flatten the rest.
 */
export function DistanceChart({ id, series, sizes, format, tick, limit = Infinity, invert, headline, detail, summary }: {
  id: string; series: readonly Sample[]; sizes: readonly number[]; format: (value: number) => string; tick: (value: number) => string;
  limit?: number; invert?: boolean; headline: string; detail: string; summary: string;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const total = series.at(-1)?.metres ?? 0;
  const ticks = axis(series.map((s) => Math.min(s.value, limit)), sizes);
  const low = ticks[0]!, high = ticks.at(-1)!;
  const x = (metres: number) => PAD + (metres / total) * (width - PAD * 2);
  const y = (value: number) => {
    const part = (Math.min(value, high) - low) / (high - low);
    return PAD + (invert ? part : 1 - part) * (HEIGHT - PAD * 2);
  };
  const chosen = picked === null ? undefined : series[picked];
  const pick = (at: number) => {
    const nearest = series.reduce((best, s, i) => (Math.abs(x(s.metres) - at) < Math.abs(x(series[best]!.metres) - at) ? i : best), 0);
    setPicked(nearest === picked ? null : nearest);
  };
  return (
    <View>
      <View accessibilityLiveRegion="polite" style={styles.read} testID={`${id}-reading`}>
        <Text kind="figure">{chosen ? format(chosen.value) : headline}</Text>
        <Text kind="small" tone="soft">{chosen ? `After ${(chosen.metres / 1000).toFixed(1)} km` : detail}</Text>
      </View>
      <View style={styles.plot}>
        <Pressable accessibilityRole="button" accessibilityLabel={summary} accessibilityHint="Tap a point to read its value" testID={`${id}-chart`} style={styles.area}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)} onPress={(e) => { tap(); pick(across(e.nativeEvent)); }}>
          {width ? (
            <Svg width={width} height={HEIGHT} pointerEvents="none">
              {ticks.map((value) => <Line key={value} x1={0} x2={width} y1={y(value)} y2={y(value)} stroke={theme.track} strokeWidth={line.hair} />)}
              {chosen ? <Line x1={x(chosen.metres)} x2={x(chosen.metres)} y1={0} y2={HEIGHT} stroke={theme.soft} strokeWidth={line.hair} /> : null}
              <Path d={series.map((s, i) => `${i ? 'L' : 'M'}${x(s.metres).toFixed(1)} ${y(s.value).toFixed(1)}`).join('')} stroke={theme.ink} strokeWidth={line.thin} strokeLinejoin="round" strokeLinecap="round" fill="none" />
              {chosen ? <Circle cx={x(chosen.metres)} cy={y(chosen.value)} r={7} fill={theme.accent} stroke={theme.background} strokeWidth={2} /> : null}
            </Svg>
          ) : null}
        </Pressable>
        <View style={styles.scale} aria-hidden>
          {ticks.map((value) => <Text key={value} kind="small" tone="soft" numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.tick, { top: y(value) - 10 }]}>{tick(value)}</Text>)}
        </View>
      </View>
      <View style={styles.ends} aria-hidden>
        <Text kind="small" tone="soft">0 km</Text>
        <Text kind="small" tone="soft">{(total / 1000).toFixed(1)} km</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  read: { marginBottom: space.m },
  plot: { flexDirection: 'row', gap: space.s },
  area: { flex: 1, height: HEIGHT },
  scale: { width: 44, height: HEIGHT },
  tick: { position: 'absolute', left: 0, right: 0 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginRight: 52, marginTop: space.xs },
});
