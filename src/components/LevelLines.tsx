import { StyleSheet, View } from 'react-native';

import { LEVELS } from '@/content/path';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Text } from '@/design/ui';
import { AREA_NAMES, type Area, type Placement } from '@/domain/bodyCheck';

/** One stroke per area. Five parts, one for each level from Foundation to Elite. */
export function LevelLines({ placements, weak = [], detailed }: { placements: readonly Placement[]; weak?: readonly Area[]; detailed?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ gap: detailed ? space.l : space.m }}>
      {placements.map((p) => {
        const level = p.level === null ? (p.pain ? 'Paused' : 'Not tested') : LEVELS[p.level];
        return (
          <View key={p.area} accessible accessibilityLabel={`${AREA_NAMES[p.area]}: ${level}. ${p.why}${weak.includes(p.area) ? '. Weak link' : ''}`}>
            <View style={styles.names}>
              <Text kind="strong">{AREA_NAMES[p.area]}</Text>
              <Text kind="label" tone="soft">{level}</Text>
            </View>
            <View style={styles.line}>
              {LEVELS.map((name, i) => <View key={name} style={[styles.part, { backgroundColor: p.level !== null && i <= p.level ? (weak.includes(p.area) ? theme.accent : theme.ink) : theme.track }]} />)}
            </View>
            {detailed && (p.level !== null || p.pain) ? <Text kind="small" tone="soft" style={{ marginTop: space.xs }}>{p.why}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  names: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 },
  line: { flexDirection: 'row', gap: 3 },
  part: { flex: 1, height: line.thick, borderRadius: line.thick },
});
