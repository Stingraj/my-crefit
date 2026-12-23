import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Athlete } from '@/athlete/Athlete';
import type { MoveName } from '@/athlete/moves';
import { useTheme } from '@/design/theme';
import { gutter, line, space } from '@/design/tokens';
import { Text } from '@/design/ui';
import { weekdayIndex, weekOf, type Day } from '@/domain/dates';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const FIGURE = 210;

/**
 * The ground the athlete stands on is this week. They walk along it from Monday
 * to Sunday, and every trained day stays marked behind them.
 */
export function WeekLine({ today, trained, move }: { today: Day; trained: readonly Day[]; move: MoveName }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const days = weekOf(today);
  const index = weekdayIndex(today);
  const first = gutter + 6;
  const gap = (width - first * 2) / 6;
  const x = (i: number) => first + gap * i;
  const figureWidth = (FIGURE * 130) / 128;
  const left = Math.min(width - figureWidth + 26, Math.max(-26, x(index) - figureWidth / 2));
  const count = days.filter((d) => trained.includes(d)).length;

  return (
    <View style={styles.bleed} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <>
          <View style={{ height: FIGURE, marginLeft: left }}><Athlete move={move} height={FIGURE} full /></View>
          <View accessible accessibilityRole="image" accessibilityLabel={`This week: trained on ${count} of 7 days`}>
            <Svg width={width} height={22} style={styles.ground}>
              <Path d={`M0 8H${width}`} stroke={theme.track} strokeWidth={line.thick} />
              <Path d={`M0 8H${x(index)}`} stroke={theme.ink} strokeWidth={line.thick} strokeLinecap="round" />
              {days.map((d, i) => (trained.includes(d) ? <Circle key={d} cx={x(i)} cy={8} r={7} fill={theme.accent} stroke={theme.background} strokeWidth={2} /> : i > index ? <Circle key={d} cx={x(i)} cy={8} r={1.5} fill={theme.soft} /> : null))}
            </Svg>
            <View style={styles.letters}>
              {days.map((d, i) => (
                <Text key={d} kind={i === index ? 'strong' : 'small'} tone={i === index ? 'ink' : 'soft'} center style={[styles.letter, { left: x(i) - 14 }]}>{LETTERS[i]}</Text>
              ))}
            </View>
          </View>
        </>
      ) : <View style={{ height: FIGURE + 54 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -gutter, overflow: 'hidden' },
  ground: { marginTop: -8 },
  letters: { height: 28, marginTop: space.xs },
  letter: { position: 'absolute', width: 28 },
});
