import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { tap, Text } from '@/design/ui';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The week in one line, Monday first. Several days can be chosen, or one of the days in `among`. */
export function WeekdayPicker({ selected, onToggle, among }: { selected: readonly number[]; onToggle: (day: number) => void; among?: readonly number[] }) {
  const theme = useTheme();
  return (
    <View accessibilityRole={among ? 'radiogroup' : undefined} style={styles.row}>
      {DAYS.map((label, day) => {
        const on = selected.includes(day);
        const off = !!among && !among.includes(day);
        return (
          <Pressable key={label} accessibilityRole={among ? 'radio' : 'checkbox'} accessibilityState={{ checked: on, disabled: off }} aria-checked={on} accessibilityLabel={label} disabled={off}
            onPress={() => { tap(); onToggle(day); }}
            style={({ pressed }) => [styles.day, { backgroundColor: on ? theme.ink : off ? 'transparent' : theme.fill, opacity: pressed ? 0.8 : off ? 0.45 : 1 }]}>
            <Text kind="label" center style={{ color: on ? theme.background : theme.ink }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  day: { flex: 1, minHeight: 52, borderRadius: 12, justifyContent: 'center' },
});
