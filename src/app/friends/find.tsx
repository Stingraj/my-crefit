import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Failed } from '@/components/friends/parts';
import { space } from '@/design/tokens';
import { Button, Field, goBack, Screen, Text } from '@/design/ui';
import { useAction, useFriends } from '@/social/useSocial';

export default function Find() {
  const { social, me } = useFriends();
  const [username, setUsername] = useState('');
  const [missing, setMissing] = useState(false);
  const { busy, failed, act } = useAction();
  const find = () => act(async () => {
    const person = await social.find(username);
    setMissing(!person);
    if (person) router.replace(`/friends/person/${person.username}`);
  });
  return (
    <Screen onBack={goBack} title="Find a friend" footer={<><Failed text={failed} /><Button title="Find" busy={busy} disabled={!username.trim()} onPress={() => void find()} /></>}>
      <Text tone="soft">Ask your friend for their username. Yours is @{me.username}.</Text>
      <View style={{ marginTop: space.xl }}>
        <Field label="Username" value={username} onChangeText={(text) => { setUsername(text); setMissing(false); }} autoCapitalize="none" autoCorrect={false} autoComplete="off" autoFocus returnKeyType="search" onSubmitEditing={() => { if (username.trim()) void find(); }}
          error={missing ? 'Nobody has this username. Check the spelling.' : undefined} />
      </View>
    </Screen>
  );
}
