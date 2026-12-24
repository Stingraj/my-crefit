import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Text } from '@/design/ui';
import { clock } from '@/domain/dates';
import type { Split } from '@/domain/route';

const signed = (metres: number) => `${metres > 0 ? '+' : metres < 0 ? '−' : ''}${Math.abs(metres)} m`;

/** Pace and height change of every kilometre. A bar shows the speed, so a longer bar is a faster kilometre. */
export function Splits({ splits }: { splits: readonly Split[] }) {
  const theme = useTheme();
  const scale = Math.min(1.6, useWindowDimensions().fontScale);
  const quickest = Math.min(...splits.map((s) => s.pace));
  const best = splits.findIndex((s) => s.fastest);
  const heights = splits.some((s) => s.climb !== null);
  const column = (width: number) => ({ width: width * scale });
  return (
    <View>
      <Text kind="small" tone="soft">{best >= 0 ? `A longer bar is faster. Kilometre ${best + 1} was your fastest.` : 'A longer bar is faster.'}</Text>
      <View style={styles.row} aria-hidden>
        <View style={styles.flex} />
        <Text kind="small" tone="soft" style={[styles.right, column(48)]}>Pace</Text>
        {heights ? <Text kind="small" tone="soft" style={[styles.right, column(56)]}>Height</Text> : null}
      </View>
      {splits.map((split, i) => {
        const name = split.metres > 999 ? `${i + 1} km` : `${(split.metres / 1000).toFixed(1)} km`;
        return (
          <View key={i} testID="split" accessible style={styles.row}
            accessibilityLabel={`${split.metres > 999 ? `Kilometre ${i + 1}` : `Last ${name}`}: ${clock(split.pace)} per km${split.climb === null ? '' : `, ${signed(split.climb)}`}${split.fastest ? ', your fastest' : ''}`}>
            <Text kind="label" style={column(48)}>{name}</Text>
            <View style={styles.flex}>
              <View style={[styles.bar, { width: `${(quickest / split.pace) * 100}%`, backgroundColor: split.fastest ? theme.accent : theme.ink }]} />
            </View>
            <Text kind="strong" style={[styles.right, column(48)]}>{clock(split.pace)}</Text>
            {split.climb === null ? null : <Text kind="label" tone="soft" style={[styles.right, column(56)]}>{signed(split.climb)}</Text>}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 32 },
  bar: { height: line.thick * 2, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  right: { textAlign: 'right', fontVariant: ['tabular-nums'] },
});
