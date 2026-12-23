import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { space } from '@/design/tokens';
import { Button, Field, Screen, Text } from '@/design/ui';
import { useAccount } from '@/sync/account';

/** Where the links in our emails arrive: confirming an address, or choosing a new password. */
export default function AuthCallback() {
  const { code, next, error_description: refused } = useLocalSearchParams<{ code?: string; next?: string; error_description?: string }>();
  const { openLink, setPassword } = useAccount();
  const [state, setState] = useState<'working' | 'password' | 'failed'>('working');
  const [error, setError] = useState<string | null>(null);
  const [password, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const used = useRef(false);

  useEffect(() => {
    if (used.current) return; // A code works once.
    used.current = true;
    const problem = refused || !code ? Promise.resolve('This link has expired or was already used. Ask for a new one.') : openLink(code);
    void problem.then((message) => {
      if (message) { setError(message); setState('failed'); } else if (next === 'password') setState('password');
      else router.replace('/account');
    });
  }, [code, next, refused, openLink]);

  const save = async () => {
    setBusy(true);
    const message = await setPassword(password);
    setBusy(false);
    if (message) setError(message);
    else router.replace('/account');
  };

  if (state === 'working') return <Screen title="Opening your link…"><Text tone="soft">This takes a moment.</Text></Screen>;
  if (state === 'failed') return <Screen title="This link didn’t work" footer={<Button title="Go to sign in" onPress={() => router.replace('/account')} />}><Text>{error}</Text></Screen>;
  return (
    <Screen title="Choose a new password" footer={<Button title="Save password" busy={busy} disabled={password.length < 8} onPress={() => void save()} />}>
      <View style={{ gap: space.m }}>
        <Field label="New password" value={password} onChangeText={setValue} secureTextEntry autoCapitalize="none" autoComplete="new-password" hint="At least 8 characters" error={error ?? undefined} />
      </View>
    </Screen>
  );
}
