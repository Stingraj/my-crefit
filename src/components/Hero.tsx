import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Mo, MoPicture, type Mood, type MoveName } from '@/mo/Mo';
import { moodOf } from '@/mo/moves';

/** Mo on his band of colour, at the top of a screen. */
export function Hero({ move, mood = moodOf(move), height = 250, label, tint, children }: { move: MoveName; mood?: Mood; height?: number; label?: string; tint?: string; children?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.hero, { backgroundColor: tint ?? theme.sun, paddingTop: insets.top + space.l }]}>
      <View style={[styles.ground, { backgroundColor: theme.background, opacity: theme.dark ? 0.35 : 0.55 }]} />
      <Mo move={move} mood={mood} width={Math.min(width, 560)} height={height} label={label} />
      {children}
    </View>
  );
}

/** Mo doing a move, small enough for a list. */
export function Thumb({ move, size = 48, tint }: { move: MoveName; size?: number; tint?: string }) {
  const theme = useTheme();
  return <View style={[styles.thumb, { width: size, height: size, borderRadius: size * 0.28, backgroundColor: tint ?? theme.sun }]}><MoPicture move={move} size={size * 0.95} /></View>;
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden', paddingBottom: space.l },
  ground: { position: 'absolute', bottom: -150, width: 460, height: 230, borderRadius: 230 },
  thumb: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
