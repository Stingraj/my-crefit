import { useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { font } from '@/design/tokens';
import { bump } from '@/design/touch';
import { toMinutes, toTime } from '@/domain/sleep';

const THICK = 38, STEP = 15, DAY = 1440;
const MOON = 'M5 1.5A6 6 0 11-3-5 5 5 0 005 1.5z';

/** A 24-hour clock with midnight at the top. Drag the moon to your bedtime and the sun to when you woke up. */
export function Dial({ bed, wake, size, onChange, children }: { bed: string; wake: string; size: number; onChange: (next: { bed: string; wake: string }) => void; children?: ReactNode }) {
  const theme = useTheme();
  const c = size / 2, r = c - THICK / 2 - 2;
  const held = useRef<'bed' | 'wake' | null>(null);
  const at = (time: string, radius = r) => { const a = (toMinutes(time) / DAY) * Math.PI * 2; return { x: c + Math.sin(a) * radius, y: c - Math.cos(a) * radius }; };
  const a = at(bed), b = at(wake);
  const long = (toMinutes(wake) - toMinutes(bed) + DAY) % DAY > DAY / 2;

  const read = (x: number, y: number) => { const angle = Math.atan2(x - c, c - y); return toTime(Math.round((((angle / (Math.PI * 2)) * DAY + DAY) % DAY) / STEP) * STEP); };
  const move = (x: number, y: number) => {
    const time = read(x, y);
    if (!held.current || time === (held.current === 'bed' ? bed : wake) || time === (held.current === 'bed' ? wake : bed)) return;
    bump('tick');
    onChange(held.current === 'bed' ? { bed: time, wake } : { bed, wake: time });
  };
  const drag = Gesture.Pan().runOnJS(true).minDistance(0)
    .onBegin((e) => {
      const far = Math.hypot(e.x - c, e.y - c);
      const toBed = Math.hypot(e.x - a.x, e.y - a.y), toWake = Math.hypot(e.x - b.x, e.y - b.y);
      held.current = far < r - THICK ? null : toBed <= toWake ? 'bed' : 'wake';
    })
    .onUpdate((e) => move(e.x, e.y)).onFinalize(() => { held.current = null; });

  return (
    <GestureDetector gesture={drag}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} aria-hidden>
          <Circle cx={c} cy={c} r={r} stroke={theme.hue.sleep.tint} strokeWidth={THICK} fill="none" />
          <Path d={`M${a.x} ${a.y}A${r} ${r} 0 ${long ? 1 : 0} 1 ${b.x} ${b.y}`} stroke={theme.hue.sleep.main} strokeWidth={THICK} strokeLinecap="round" fill="none" />
          {Array.from({ length: 24 }, (_, i) => { const p = at(toTime(i * 60), r - THICK / 2 - 6), q = at(toTime(i * 60), r - THICK / 2 - (i % 6 ? 10 : 13)); return <Line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={theme.soft} strokeOpacity={i % 6 ? 0.4 : 1} strokeWidth={1.5} strokeLinecap="round" />; })}
          {[['12 am', '00:00'], ['6 am', '06:00'], ['12 pm', '12:00'], ['6 pm', '18:00']].map(([label, time]) => { const p = at(time!, r - THICK / 2 - (label!.startsWith('6') ? 33 : 27)); return <SvgText key={time} x={p.x} y={p.y + 4} fontSize={11} fontFamily={font.medium} fill={theme.soft} textAnchor="middle">{label}</SvgText>; })}
          <Circle cx={a.x} cy={a.y} r={THICK / 2 - 4} fill={theme.card} />
          <Circle cx={b.x} cy={b.y} r={THICK / 2 - 4} fill={theme.card} />
          <G transform={`translate(${a.x} ${a.y})`}><Path d={MOON} fill={theme.hue.sleep.main} /></G>
          <G transform={`translate(${b.x} ${b.y})`}><Circle r={3.6} fill={theme.amber} />{Array.from({ length: 8 }, (_, i) => { const t = (i * Math.PI) / 4; return <Line key={i} x1={Math.cos(t) * 5.8} y1={Math.sin(t) * 5.8} x2={Math.cos(t) * 8} y2={Math.sin(t) * 8} stroke={theme.amber} strokeWidth={1.8} strokeLinecap="round" />; })}</G>
        </Svg>
        <View style={styles.middle} pointerEvents="none">{children}</View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' } });
