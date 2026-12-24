import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { useTheme } from '@/design/theme';

const PIECES = 26;
const MS = 1900;
/** The same burst every time, but it looks like chance. */
const spread = (i: number, salt: number) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

/** One short burst from `top`, when something is done or earned. It lies above everything, takes no touches, and stays away when someone wants less motion. */
export function Confetti({ top = 210 }: { top?: number }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const time = useSharedValue(0);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (still) return;
    time.set(withTiming(1, { duration: MS, easing: Easing.linear }));
    const end = setTimeout(() => setOver(true), MS + 200);
    return () => clearTimeout(end);
  }, [still, time]);
  if (still || over) return null;
  const colors = [theme.accent, theme.hue.water.main, theme.amber, theme.hue.sleep.main, theme.hue.food.main];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} aria-hidden>
      {Array.from({ length: PIECES }, (_, i) => <Piece key={i} i={i} time={time} color={colors[i % colors.length]!} width={Math.min(width, 560)} top={top} />)}
    </View>
  );
}

function Piece({ i, time, color, width, top }: { i: number; time: SharedValue<number>; color: string; width: number; top: number }) {
  const side = (spread(i, 1) - 0.5) * width * 1.1;
  const up = 130 + spread(i, 2) * 150;
  const turn = (spread(i, 3) - 0.5) * 900;
  const size = 7 + spread(i, 4) * 6;
  const style = useAnimatedStyle(() => {
    const t = time.get();
    // Thrown up from behind Mo, then falling, and gone before it is in the way.
    return {
      opacity: t <= 0 || t >= 1 ? 0 : Math.min(1, (1 - t) * 4),
      transform: [{ translateX: side * (1 - (1 - t) * (1 - t)) }, { translateY: -up * 4 * t * (1 - t * 1.35) }, { rotate: `${turn * t}deg` }],
    };
  });
  return <Animated.View style={[styles.piece, { top, left: width / 2 - size / 2, width: size, height: size * 0.6, backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({ piece: { position: 'absolute', borderRadius: 2 } });
