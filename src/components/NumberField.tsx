import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { font, space, type } from '@/design/tokens';
import { Text } from '@/design/ui';

/** A small number with its unit, for lines with several numbers in them. */
export function NumberField({ label, unit, value, onChange, max = 9999, whole }: { label: string; unit: string; value: number; onChange: (value: number) => void; max?: number; whole?: boolean }) {
  const theme = useTheme();
  // Holds half-typed text such as "2." until it is a number again.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <View style={styles.pair}>
      <TextInput accessibilityLabel={label} value={draft ?? String(value)} keyboardType={whole ? 'number-pad' : 'decimal-pad'} selectTextOnFocus maxLength={6}
        onChangeText={(text) => {
          const clean = text.replace(',', '.').replace(whole ? /[^0-9]/g : /[^0-9.]/g, '');
          setDraft(clean);
          const n = Number(clean);
          if (Number.isFinite(n)) onChange(Math.min(max, whole ? Math.round(n) : Math.round(n * 100) / 100));
        }}
        onBlur={() => setDraft(null)}
        style={[styles.input, { backgroundColor: theme.fill, color: theme.ink }]} />
      <Text kind="label" tone="soft">{unit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  input: { ...type.strong, fontFamily: font.semibold, width: 76, minHeight: 48, borderRadius: 12, paddingHorizontal: space.s, paddingVertical: space.s, textAlign: 'center' },
});
