import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { tap, Text } from '@/design/ui';

/** Switches between a few views of the same thing. The chosen one stands on the thick line. */
export function Segments<T extends string>({ options, value, onChange }: { options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  const theme = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={styles.row}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={option.label}
            onPress={() => { tap(); onChange(option.value); }}
            style={({ pressed }) => [styles.item, options.length > 3 && styles.fit, { borderBottomColor: on ? theme.ink : theme.track }, pressed && { opacity: 0.6 }]}>
            <Text kind="strong" center tone={on ? 'ink' : 'soft'}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 3 },
  // Four words don't fit in equal parts on a small phone.
  fit: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' },
  item: { flex: 1, minHeight: 48, justifyContent: 'center', borderBottomWidth: line.thick / 2, paddingHorizontal: space.xs },
});
