import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Press, Text } from '@/design/ui';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The week in one line, Monday first. Several days can be chosen, or one of the days in `among`. */
export function WeekdayPicker({ selected, onToggle, among }: { selected: readonly number[]; onToggle: (day: number) => void; among?: readonly number[] }) {
  const theme = useTheme();
  return (
    <View accessibilityRole={among ? 'radiogroup' : undefined} style={{ flexDirection: 'row', gap: space.xs }}>
      {DAYS.map((label, day) => {
        const on = selected.includes(day);
        return (
          <Press key={label} role={among ? 'radio' : 'checkbox'} checked={on} label={label} disabled={!!among && !among.includes(day)} onPress={() => onToggle(day)} round={radius.s}
            face={on ? theme.hue.train.tint : theme.card} edge={on ? theme.accent : theme.edge} border={on ? theme.accent : theme.edge} style={{ flex: 1 }} inner={{ minHeight: 50, alignItems: 'center', justifyContent: 'center' }}>
            <Text kind="label" center maxFontSizeMultiplier={1.2} style={{ color: on ? theme.hue.train.text : theme.ink }}>{label}</Text>
          </Press>
        );
      })}
    </View>
  );
}
