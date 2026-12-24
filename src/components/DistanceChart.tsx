import { useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { font, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Text } from '@/design/ui';
import { axis, type Sample } from '@/domain/route';

const HEIGHT = 170, LEFT = 46, RIGHT = 8, FOOT = 22, TOP = 10;

/**
 * A value along the way. Slide a finger along it, or tap it, to read one place.
 * Values beyond `limit` stay at the edge, so one stop doesn't flatten the rest.
 */
export function DistanceChart({ id, series, sizes, format, tick, limit = Infinity, invert, headline, detail, at: place, summary }: {
  id: string; series: readonly Sample[]; sizes: readonly number[]; format: (value: number) => string; tick: (value: number) => string; limit?: number; invert?: boolean;
  /** What is shown until a place is picked, and what is shown below its value. */
  headline: string; detail: string; at: (km: string) => string; summary: string;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const total = series.at(-1)!.metres;
  const ticks = axis(series.map((s) => Math.min(s.value, limit)), sizes);
  const low = ticks[0]!, high = ticks.at(-1)!;
  const x = (metres: number) => LEFT + (metres / total) * (width - LEFT - RIGHT);
  const y = (value: number) => {
    const part = (Math.min(value, high) - low) / (high - low);
    return TOP + (invert ? part : 1 - part) * (HEIGHT - TOP - FOOT);
  };
  const chosen = picked === null ? undefined : series[picked];
  const pick = (px: number) => {
    const next = series.reduce((best, s, i) => (Math.abs(x(s.metres) - px) < Math.abs(x(series[best]!.metres) - px) ? i : best), 0);
    if (next !== picked) { bump('tick'); setPicked(next); }
  };
  const slide = Gesture.Pan().runOnJS(true).activeOffsetX([-6, 6]).failOffsetY([-14, 14]).onStart((e) => pick(e.x)).onUpdate((e) => pick(e.x));
  const tap = Gesture.Tap().runOnJS(true).onEnd((e) => pick(e.x));
  const km = (metres: number) => `${(metres / 1000).toFixed(1)} km`;
  const words = { fontSize: 11, fontFamily: font.medium, fill: theme.soft };
  return (
    <View>
      <View accessible accessibilityLiveRegion={chosen ? 'polite' : 'none'} testID={`${id}-reading`}>
        <Text kind="figure">{chosen ? format(chosen.value) : headline}</Text>
        <Text kind="small" tone="soft">{chosen ? place(km(chosen.metres)) : detail}</Text>
      </View>
      <GestureDetector gesture={Gesture.Race(slide, tap)} touchAction="pan-y">
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT, marginTop: space.m }} accessible accessibilityRole="image" accessibilityLabel={summary} testID={`${id}-chart`}>
          {width ? (
            <Svg width={width} height={HEIGHT}>
              {ticks.map((value) => <Line key={value} x1={LEFT} x2={width} y1={y(value)} y2={y(value)} stroke={theme.track} strokeWidth={1} />)}
              {ticks.map((value) => <SvgText key={value} x={LEFT - 8} y={y(value) + 4} textAnchor="end" {...words}>{tick(value)}</SvgText>)}
              <SvgText x={LEFT} y={HEIGHT - 5} {...words}>0 km</SvgText>
              <SvgText x={width - 2} y={HEIGHT - 5} textAnchor="end" {...words}>{km(total)}</SvgText>
              {chosen ? <Line x1={x(chosen.metres)} x2={x(chosen.metres)} y1={TOP} y2={HEIGHT - FOOT} stroke={theme.soft} strokeWidth={1} /> : null}
              <Path d={series.map((s, i) => `${i ? 'L' : 'M'}${x(s.metres).toFixed(1)} ${y(s.value).toFixed(1)}`).join('')} stroke={theme.accent} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
              {chosen ? <Circle cx={x(chosen.metres)} cy={y(chosen.value)} r={6} fill={theme.accent} stroke={theme.card} strokeWidth={2} /> : null}
            </Svg>
          ) : null}
        </View>
      </GestureDetector>
    </View>
  );
}
