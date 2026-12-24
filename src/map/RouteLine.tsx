import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';
import { line } from '@/design/tokens';
import { boxOf, flatten, simplify } from '@/domain/track';

import type { RouteMapProps } from './types';

/** The route as one line with a head, like the athlete. Used on its own when there is no map background. */
export function RouteLine({ legs, here, label, covered = 0, children }: RouteMapProps) {
  const theme = useTheme();
  const { top } = useSafeAreaInsets();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const head = here ? [here.latitude, here.longitude] as const : legs.at(-1)?.at(-1);
  const flat = flatten(head ? [...legs, [head]] : legs);
  const box = boxOf(flat);
  const height = size.height - top - covered;
  const room = Math.min(size.width, height) - 56;
  // A few metres of drift must not fill the whole frame.
  const scale = room > 0 ? room / Math.max(box.size, 60) : 0;
  const place = ([x, y]: readonly [number, number]) => [(x - box.x) * scale + size.width / 2, (y - box.y) * scale + top + height / 2] as const;
  const d = flat.slice(0, legs.length).map((leg) => simplify(leg, 1 / (scale || 1)).map((p, i) => `${i ? 'L' : 'M'}${place(p).map((n) => n.toFixed(1)).join(' ')}`).join('')).join('');
  const dot = head ? place(flat.at(-1)![0]!) : null;
  const start = legs[0]?.length ? place(flat[0]![0]!) : null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.frame, { backgroundColor: theme.fill }]}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}>
      {size.width && scale ? (
        <Svg width={size.width} height={size.height}>
          <Path d={d} stroke={theme.accent} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {start ? <Circle cx={start[0]} cy={start[1]} r={6} fill={theme.fill} stroke={theme.accent} strokeWidth={line.thin + 1} /> : null}
          {dot ? <Circle cx={dot[0]} cy={dot[1]} r={9} fill={theme.ink} stroke={theme.card} strokeWidth={line.thin + 1} /> : null}
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ frame: { ...StyleSheet.absoluteFill, overflow: 'hidden' } });
