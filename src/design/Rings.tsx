import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from './theme';

const Arc = Animated.createAnimatedComponent(Circle);
const Curve = Animated.createAnimatedComponent(Path);

/** Grows from the last value to the new one, so an entry is seen to count. */
function useGrow(value: number) {
  const still = useReducedMotion();
  const part = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const shown = useSharedValue(still ? part : 0);
  useEffect(() => { shown.set(still ? part : withTiming(part, { duration: 900, easing: Easing.out(Easing.cubic) })); }, [part, still, shown]);
  return shown;
}

function Ring({ value, color, r, width, size }: { value: number; color: string; r: number; width: number; size: number }) {
  const length = 2 * Math.PI * r;
  const shown = useGrow(value);
  // A round end would show a dot at zero, so nothing is drawn there.
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - shown.get()), strokeOpacity: shown.get() > 0.001 ? 1 : 0 }));
  return (
    <>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeOpacity={0.18} strokeWidth={width} fill="none" />
      <Arc cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={width} strokeLinecap="round" fill="none" strokeDasharray={[length, length]} transform={`rotate(-90 ${size / 2} ${size / 2})`} animatedProps={props} />
    </>
  );
}

export type RingValue = { key: string; value: number; color: string };

export function Rings({ rings, size, width = 13, gap = 4, children, label }: { rings: readonly RingValue[]; size: number; width?: number; gap?: number; children?: ReactNode; label: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {rings.map((ring, i) => <Ring key={ring.key} value={ring.value} color={ring.color} width={width} size={size} r={size / 2 - width / 2 - i * (width + gap)} />)}
      </Svg>
      {children ? <View style={styles.middle}>{children}</View> : null}
    </View>
  );
}

/** A ring that moves with the clock, from one part to another in so many milliseconds. It shows time, so it also moves for people who want less motion. */
export function ClockRing({ from, to, ms, size, width = 14, color, children }: { from: number; to: number; ms: number; size: number; width?: number; color?: string; children?: ReactNode }) {
  const theme = useTheme();
  const r = size / 2 - width / 2;
  const length = 2 * Math.PI * r;
  const shown = useSharedValue(from);
  useEffect(() => {
    shown.set(from);
    if (from !== to) shown.set(withTiming(to, { duration: ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
  }, [from, to, ms, shown]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - shown.get()), strokeOpacity: shown.get() > 0.001 ? 1 : 0 }));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} aria-hidden>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.track} strokeWidth={width} fill="none" />
        <Arc cx={size / 2} cy={size / 2} r={r} stroke={color ?? theme.accent} strokeWidth={width} strokeLinecap="round" fill="none" strokeDasharray={[length, length]} transform={`rotate(-90 ${size / 2} ${size / 2})`} animatedProps={props} />
      </Svg>
      <View style={styles.middle}>{children}</View>
    </View>
  );
}

/** Half a circle that fills from left to right: today's energy. */
export function Arch({ value, width, color, thick = 22, children, label }: { value: number; width: number; color: string; thick?: number; children?: ReactNode; label: string }) {
  const theme = useTheme();
  const r = width / 2 - thick / 2;
  const length = Math.PI * r;
  const shown = useGrow(value);
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - shown.get()), strokeOpacity: shown.get() > 0.001 ? 1 : 0 }));
  const d = `M${thick / 2} ${width / 2}A${r} ${r} 0 01${width - thick / 2} ${width / 2}`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width, height: width / 2 + thick / 2 }}>
      <Svg width={width} height={width / 2 + thick / 2}>
        <Path d={d} stroke={theme.track} strokeWidth={thick} strokeLinecap="round" fill="none" />
        <Curve d={d} stroke={color} strokeWidth={thick} strokeLinecap="round" fill="none" strokeDasharray={[length, length]} animatedProps={props} />
      </Svg>
      <View style={styles.foot}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
});
