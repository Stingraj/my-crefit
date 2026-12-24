import { router, Stack } from 'expo-router';

import { CardForm } from '@/components/friends/CardForm';
import { Loading, Nothing } from '@/components/friends/parts';
import { Waiting } from '@/components/State';
import { useRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { Button, goBack, Screen, Text } from '@/design/ui';
import type { Social } from '@/social/api';
import { FriendsContext, useServer, useSocial } from '@/social/useSocial';
import { useAccount } from '@/sync/account';

/** Everything under Friends needs an account with a username. This asks for whatever is missing. */
export default function FriendsLayout() {
  const { available, ready, email, conflict } = useAccount();
  const social = useSocial();
  if (!available) return <Screen onBack={goBack} title="Friends"><Text>Friends aren’t connected in this build.</Text></Screen>;
  if (!ready) return <Waiting />;
  if (social) return <SignedIn key={social.me} social={social} />;
  return (
    <Screen onBack={goBack} title="Friends" footer={<Button title={email ? 'Open my account' : 'Create an account or sign in'} onPress={() => router.push('/account')} />}>
      {conflict ? <Nothing mood="worried" text="The training on this phone belongs to a different account. Sort that out first." />
        : <Nothing mood="joy" title="Train with friends" text="Follow friends, share a session when you want to, and see who trained most this week. You need an account for this. Your training stays private until you share a session yourself." />}
    </Screen>
  );
}

function SignedIn({ social }: { social: Social }) {
  const theme = useTheme();
  const { data: profile } = useRepo((repo) => repo.profile());
  const { data: me, error, reload } = useServer(() => social.card());
  if (me === undefined || profile === undefined) return <Screen onBack={goBack} title="Friends"><Loading error={error} retry={() => void reload()} /></Screen>;
  if (!me) return <CardForm social={social} start={{ username: '', name: profile?.name ?? '' }} title="Choose a username" action="Save and continue" onBack={goBack} onSaved={reload} />;
  return (
    <FriendsContext value={{ social, me, reloadMe: reload }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }} />
    </FriendsContext>
  );
}
