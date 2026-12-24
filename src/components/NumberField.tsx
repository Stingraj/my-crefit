import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { font, radius, space, type } from '@/design/tokens';
import { Text } from '@/design/ui';

/** A small number with its unit, for lines with several numbers in them. */
export function NumberField({ label, unit, value, onChange, max = 9999, whole }: { label: string; unit: string; value: number; onChange: (value: number) => void; max?: number; whole?: boolean }) {
  const theme = useTheme();
  // Holds half-typed text such as "2." until it is a number again.
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.pair}>
      <TextInput accessibilityLabel={label} value={draft ?? String(value)} keyboardType={whole ? 'number-pad' : 'decimal-pad'} selectTextOnFocus maxLength={6}
        onChangeText={(text) => {
          const clean = text.replace(',', '.').replace(whole ? /[^0-9]/g : /[^0-9.]/g, '');
          setDraft(clean);
          const n = Number(clean);
          if (Number.isFinite(n)) onChange(Math.min(max, whole ? Math.round(n) : Math.round(n * 100) / 100));
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => { setDraft(null); setFocused(false); }}
        style={[styles.input, noOutline, { backgroundColor: theme.card, borderColor: focused ? theme.accent : theme.field, color: theme.ink }]} />
      <Text kind="label" tone="soft">{unit}</Text>
    </View>
  );
}

/** The border already shows the field, so browsers don't need their own frame. */
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  input: { ...type.strong, fontFamily: font.semibold, width: 76, minHeight: 48, borderRadius: radius.s, borderWidth: 2, paddingHorizontal: space.s, paddingVertical: space.s, textAlign: 'center' },
});
