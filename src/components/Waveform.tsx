import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

const BARS = 25, HIGH = 34, LOW = 4;

/** The sound of a voice as a row of bars, highest in the middle. `level` gives the loudness from 0 to 1. */
export function Waveform({ level, active, color }: { level: () => number; active: boolean; color: string }) {
  const still = useReducedMotion();
  const loud = useSharedValue(0), time = useSharedValue(0);
  useEffect(() => {
    if (!active || still) { loud.set(withTiming(0, { duration: 200 })); return; }
    time.set(0);
    time.set(withRepeat(withTiming(Math.PI * 2, { duration: 1500, easing: Easing.linear }), -1));
    const timer = setInterval(() => { loud.set(withTiming(level(), { duration: 90 })); }, 80);
    return () => { clearInterval(timer); time.set(0); };
  }, [active, still, level, loud, time]);
  return <View aria-hidden style={styles.row}>{Array.from({ length: BARS }, (_, i) => <Bar key={i} at={i} loud={loud} time={time} color={color} />)}</View>;
}

function Bar({ at, loud, time, color }: { at: number; loud: SharedValue<number>; time: SharedValue<number>; color: string }) {
  const middle = (BARS - 1) / 2, envelope = Math.cos(((at - middle) / middle) * 1.35);
  const style = useAnimatedStyle(() => {
    const wave = 0.55 + 0.45 * Math.sin(time.get() * 3 + at * 0.9) * Math.cos(time.get() * 2 - at * 1.7);
    return { height: LOW + (HIGH - LOW) * envelope * wave * loud.get() };
  });
  return <Animated.View style={[styles.bar, { backgroundColor: color, opacity: 0.45 + 0.55 * envelope }, style]} />;
}

const styles = StyleSheet.create({
  row: { height: HIGH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  bar: { width: 4, borderRadius: 2 },
});
