import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';

import { useTheme } from '@/design/theme';

const COUNT = 26;
/** Looks random and is the same every time. */
const noise = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

/** Falls once, and not at all when the phone asks for less motion. */
export function Confetti({ width, height, delay = 150 }: { width: number; height: number; delay?: number }) {
  const still = useReducedMotion();
  const theme = useTheme();
  const fall = useSharedValue(0);
  useEffect(() => { if (!still) fall.set(withDelay(delay, withTiming(1, { duration: 2600, easing: Easing.linear }))); }, [still, fall, delay]);
  if (still) return null;
  const colors = [theme.accent, theme.hue.sleep.main, theme.hue.water.main, theme.hue.food.main, theme.amber];
  return (
    <View pointerEvents="none" aria-hidden accessible={false} importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      {Array.from({ length: COUNT }, (_, i) => <Piece key={i} n={i + 1} fall={fall} width={width} height={height} color={colors[i % colors.length]!} />)}
    </View>
  );
}

function Piece({ n, fall, width, height, color }: { n: number; fall: SharedValue<number>; width: number; height: number; color: string }) {
  const x = noise(n) * width, start = noise(n + 50) * 0.35, sway = 10 + noise(n + 90) * 26, turns = 1 + noise(n + 130) * 3, size = 7 + noise(n + 170) * 6;
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, Math.min(1, (fall.get() - start) / (1 - start)));
    return {
      opacity: t <= 0 || t >= 1 ? 0 : t > 0.8 ? (1 - t) * 5 : 1,
      transform: [{ translateX: x + Math.sin(t * 9 + n) * sway }, { translateY: -20 + t * t * (height + 40) * 0.6 + t * (height + 40) * 0.4 }, { rotate: `${t * turns * 360}deg` }, { scaleX: Math.cos(t * turns * 8) }],
    };
  });
  return <Animated.View style={[{ position: 'absolute', width: size, height: size * 1.5, borderRadius: 2, backgroundColor: color }, style]} />;
}
