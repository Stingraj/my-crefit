import { ActivityIndicator, Linking, Platform, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Text } from '@/design/ui';
import { MoFace } from '@/mo/Mo';

/** What a screen shows while its data loads, or when reading it failed. */
export function Waiting({ error, retry }: { error?: Error | null; retry?: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.l }}>
      {error ? (
        <>
          <MoFace mood="worried" size={96} background={theme.sun} />
          <Text kind="heading" center>Your training couldn’t be read</Text>
          <Text tone="soft" center>Nothing was deleted. Try again, and restart the app if it keeps happening.</Text>
          <Text kind="small" tone="soft" center>{error.message}</Text>
          {retry ? <Button title="Try again" onPress={retry} /> : null}
        </>
      ) : <ActivityIndicator color={theme.ink} accessibilityLabel="Loading" />}
    </View>
  );
}

/** Something only the phone's settings can change. */
export function Notice({ text }: { text: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text tone="error" accessibilityLiveRegion="polite">{text}</Text>
      {Platform.OS === 'web' ? null : <Button kind="text" title="Open settings" onPress={() => void Linking.openSettings()} />}
    </View>
  );
}
