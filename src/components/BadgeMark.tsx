import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { line } from '@/design/tokens';
import { Text } from '@/design/ui';

/** A badge: filled once it is earned, an empty ring before. */
export function BadgeMark({ mark, earned }: { mark: string; earned: boolean }) {
  const theme = useTheme();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden
      style={{ width: 52, height: 52, borderRadius: 26, marginRight: 14, alignItems: 'center', justifyContent: 'center', borderWidth: line.thin, borderColor: earned ? theme.accent : theme.track, backgroundColor: earned ? theme.accent : 'transparent' }}>
      <Text kind="strong" style={{ color: earned ? theme.onAccent : theme.soft, fontSize: mark.length > 2 ? 15 : 18 }}>{mark}</Text>
    </View>
  );
}
