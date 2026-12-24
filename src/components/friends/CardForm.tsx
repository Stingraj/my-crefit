import { useState } from 'react';
import { View } from 'react-native';

import { space } from '@/design/tokens';
import { Button, Field, Screen, Text } from '@/design/ui';
import type { Social } from '@/social/api';
import { useAction } from '@/social/useSocial';

import { Failed } from './parts';

/** Choose or change the username and name that friends see. */
export function CardForm({ social, start, title, action, onBack, onSaved, leave }: {
  social: Social; start: { username: string; name: string }; title: string; action: string; onBack: () => void; onSaved: () => Promise<void> | void;
  leave?: { ask: () => Promise<boolean>; go: () => Promise<void> };
}) {
  const [username, setUsername] = useState(start.username);
  const [name, setName] = useState(start.name);
  const [wrong, setWrong] = useState<string | null>(null);
  const { busy, failed, act } = useAction();
  const save = () => act(async () => {
    const problem = await social.saveCard({ username, name });
    setWrong(problem);
    if (!problem) await onSaved();
  });
  return (
    <Screen onBack={onBack} title={title} footer={<><Failed text={failed} /><Button title={action} busy={busy} disabled={!username.trim() || !name.trim()} onPress={() => void save()} /></>}>
      <Text tone="soft">People can only find you by your exact username. They see your username and name, never your training. You approve each follower.</Text>
      <View style={{ gap: space.l, marginTop: space.xl }}>
        <Field label="Username" value={username} onChangeText={(text) => { setUsername(text); setWrong(null); }} autoCapitalize="none" autoCorrect={false} autoComplete="off" maxLength={21} hint="3 to 20 letters, numbers or underscores" error={wrong ?? undefined} />
        <Field label="Name" value={name} onChangeText={setName} maxLength={40} autoComplete="off" />
      </View>
      {leave ? <Button kind="danger" style={{ marginTop: space.xxl }} title="Leave Friends" disabled={busy} onPress={() => void leave.ask().then((yes) => { if (yes) void act(leave.go); })} /> : null}
    </Screen>
  );
}
