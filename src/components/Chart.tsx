import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { font, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Row, Text } from '@/design/ui';
import type { Point } from '@/domain/charts';

const HEIGHT = 170, LEFT = 34, FOOT = 22, TOP = 10;

/** Clean numbers for the axis: 0, 20, 40 and not 0, 17, 34. */
function ticks(low: number, high: number): number[] {
  const span = Math.max(high - low, 0.5);
  const power = 10 ** Math.floor(Math.log10(span / 2));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => span / n <= 3.2) ?? 10 * power;
  const list = [];
  for (let n = Math.floor(low / step) * step; n < high + step * 0.999; n += step) list.push(Math.round(n * 100) / 100);
  return list;
}

/** Bars for amounts, a line for weight. Slide a finger along it to read each value. */
export function Chart({ points, kind, color, unit, summary, summaryLabel, goal, format = (n) => n.toLocaleString('en-IN') }: {
  points: Point[]; kind: 'bar' | 'line'; color: string; unit: string; summary: number | null; summaryLabel: string; goal?: number | null; format?: (n: number) => string;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const has = values.some((v) => v > 0);

  const scale = useMemo(() => {
    const all = goal && has ? [...values, goal] : values;
    const high = Math.max(...all, kind === 'bar' ? 1 : -Infinity), low = kind === 'bar' ? 0 : Math.min(...all);
    return has ? ticks(kind === 'line' ? low - 0.5 : 0, kind === 'line' ? high + 0.5 : high) : [0, 1];
  }, [values, goal, has, kind]);
  const min = scale[0]!, max = scale.at(-1)!;
  const band = (width - LEFT) / points.length;
  const x = (i: number) => LEFT + band * (i + 0.5);
  const y = (v: number) => TOP + (1 - (v - min) / (max - min)) * (HEIGHT - TOP - FOOT);
  const base = y(min);
  const bar = Math.min(24, Math.max(3, band * 0.62));

  const pick = (px: number) => {
    const next = Math.min(points.length - 1, Math.max(0, Math.floor((px - LEFT) / band)));
    if (next !== at) { bump('tick'); setAt(next); }
  };
  const slide = Gesture.Pan().runOnJS(true).activeOffsetX([-6, 6]).failOffsetY([-14, 14]).onBegin((e) => pick(e.x)).onUpdate((e) => pick(e.x)).onFinalize(() => setAt(null));
  const tap = Gesture.Tap().runOnJS(true).onEnd((e) => pick(e.x));

  const chosen = at === null ? null : points[at]!;
  const known = points.flatMap((p, i) => (p.value === null ? [] : [{ x: x(i), y: y(p.value), i }]));
  const read = chosen ? (chosen.value === null ? 'Nothing saved' : `${format(chosen.value)} ${unit}`) : summary === null ? 'Nothing saved yet' : `${format(summary)} ${unit}`;

  return (
    <View>
      <View accessible accessibilityLiveRegion={chosen ? 'polite' : 'none'}>
        <Text kind="figure">{read}</Text>
        <Text kind="small" tone="soft">{chosen ? chosen.name : summaryLabel}</Text>
      </View>
      {table ? (
        <View style={{ marginTop: space.s }}>
          {[...points].reverse().filter((p) => p.value !== null).map((p, i, all) => <Row key={p.from} title={p.name} value={`${format(p.value!)} ${unit}`} last={i === all.length - 1} />)}
        </View>
      ) : (
        <GestureDetector gesture={Gesture.Race(slide, tap)}>
          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT, marginTop: space.m }} accessible accessibilityRole="image" accessibilityLabel={`Chart. ${summaryLabel}: ${read}. ${values.length} of ${points.length} have a value.`}>
            {width ? (
              <Svg width={width} height={HEIGHT}>
                {scale.map((t) => (
                  <Line key={t} x1={LEFT} x2={width} y1={y(t)} y2={y(t)} stroke={theme.track} strokeWidth={1} />
                ))}
                {has ? scale.map((t) => <SvgText key={t} x={LEFT - 8} y={y(t) + 4} fontSize={11} fontFamily={font.medium} fill={theme.soft} textAnchor="end">{t >= 10000 ? `${t / 1000}K` : t.toLocaleString('en-IN')}</SvgText>) : null}
                {kind === 'bar' ? points.map((p, i) => {
                  if (!p.value) return null;
                  const top = Math.min(y(p.value), base - 3), r = Math.min(4, bar / 2, base - top);
                  return <Path key={p.from} d={`M${x(i) - bar / 2} ${base}V${top + r}q0 ${-r} ${r} ${-r}h${bar - r * 2}q${r} 0 ${r} ${r}V${base}z`} fill={color} opacity={at === null || at === i ? 1 : 0.35} />;
                }) : (
                  <>
                    <Path d={known.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('')} stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
                    {known.map((p, i) => (known.length <= 8 || i === known.length - 1 || p.i === at ? <Circle key={p.i} cx={p.x} cy={p.y} r={p.i === at ? 6 : 4} fill={color} stroke={theme.card} strokeWidth={2} /> : null))}
                    {at !== null ? <Line x1={x(at)} x2={x(at)} y1={TOP} y2={base} stroke={theme.soft} strokeWidth={1} /> : null}
                  </>
                )}
                {goal && has ? (
                  <>
                    <Line x1={LEFT} x2={width} y1={y(goal)} y2={y(goal)} stroke={theme.soft} strokeWidth={1.5} strokeDasharray={[6, 4]} />
                    <SvgText x={width - 2} y={y(goal) - 5} fontSize={11} fontFamily={font.semibold} fill={theme.ink} stroke={theme.card} strokeWidth={3} textAnchor="end">{`Goal ${format(goal)}`}</SvgText>
                    <SvgText x={width - 2} y={y(goal) - 5} fontSize={11} fontFamily={font.semibold} fill={theme.ink} textAnchor="end">{`Goal ${format(goal)}`}</SvgText>
                  </>
                ) : null}
                {points.map((p, i) => (p.label ? <SvgText key={p.from} x={Math.min(x(i), width - p.label.length * 3.4)} y={HEIGHT - 5} fontSize={11} fontFamily={at === i ? font.semibold : font.medium} fill={at === i ? theme.ink : theme.soft} textAnchor="middle">{p.label}</SvgText> : null))}
              </Svg>
            ) : null}
          </View>
        </GestureDetector>
      )}
      {has ? <Button kind="text" title={table ? 'Show as a chart' : 'Show as a list'} onPress={() => setTable(!table)} /> : null}
    </View>
  );
}
