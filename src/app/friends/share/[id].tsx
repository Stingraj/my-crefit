import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ActivityBody } from '@/components/friends/parts';
import { Waiting } from '@/components/State';
import { getRepo, useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Screen, Section, Text } from '@/design/ui';
import { useToday } from '@/lib/history';
import { previewShare, shareSession } from '@/lib/share';
import { useFriends, useServer } from '@/social/useSocial';
import { useAccount } from '@/sync/account';

/** Shows exactly what followers will see, before anything is sent. */
export default function ShareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday();
  const { syncNow } = useAccount();
  const { social } = useFriends();
  const { data: preview, error, retry } = useRepo((repo) => previewShare(repo, id), id);
  const { data: people } = useServer(() => social.people());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  if (preview === undefined) return <Waiting error={error} retry={retry} />;
  if (!preview) return <Screen onBack={goBack} title="Share a session"><Text>Finish the session first. Then you can share it.</Text></Screen>;

  const share = async () => {
    setSaving(true);
    try { await shareSession(await getRepo(), id); void syncNow(); goBack(); } catch { setFailed(true); setSaving(false); }
  };
  const count = people?.followers.length;
  return (
    <Screen onBack={goBack} title="Share this session?"
      footer={<>{failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">It wasn’t shared. Try again.</Text> : null}<Button title="Share with followers" busy={saving} onPress={() => void share()} /></>}>
      <Text tone="soft">
        {count === undefined ? '' : count === 0 ? 'You have no followers yet. ' : `You have ${count} ${count === 1 ? 'follower' : 'followers'}. `}
        Everyone you have approved, or approve later, can see it until you stop sharing.
      </Text>
      <Section title="They see this"><Card><ActivityBody activity={preview} today={today} /></Card></Section>
      <Section title="They never see this"><Text tone="soft" style={{ marginBottom: space.l }}>Your route or where you were, the time of day, your notes, pain and how it felt.</Text></Section>
    </Screen>
  );
}
