import { router } from 'expo-router';

import { Button, Screen, Text } from '@/design/ui';

/** Shown for a link that leads nowhere, for example an old one. */
export default function NotFound() {
  return (
    <Screen title="This page doesn’t exist" footer={<Button title="Go to Today" onPress={() => router.replace('/')} />}>
      <Text>The link may be old or mistyped. Your training is safe.</Text>
    </Screen>
  );
}
