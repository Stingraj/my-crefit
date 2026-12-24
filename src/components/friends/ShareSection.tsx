import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { getRepo, useRepo, type ShareState } from '@/db';
import { space } from '@/design/tokens';
import { Button, Card, Section, Text } from '@/design/ui';
import { confirm } from '@/lib/confirm';
import { useAccount } from '@/sync/account';

const SAYS: Record<ShareState, string> = {
  private: 'Only you can see this session.',
  sharing: 'Not shared yet. Your followers see it as soon as this phone has synced.',
  shared: 'Your followers can see the title, day, minutes and results of this session.',
  stopping: 'Your followers may still see this session until this phone has synced.',
};

/** Whether followers can see a finished session, and the way to change it. */
export function ShareSection({ id }: { id: string }) {
  const { available, sync, syncNow } = useAccount();
  const { data, retry: read } = useRepo((repo) => repo.shareState(id), id);
  const [failed, setFailed] = useState(false);
  // The end of a sync decides whether the server knows.
  useEffect(() => { if (sync.status !== 'syncing') read(); }, [sync.status, read]);
  if (!available) return null;
  // While it reads, the place is already taken, so nothing below moves.
  const state = data ?? 'private';

  const stop = async () => {
    if (!await confirm('Stop sharing this session?', 'Your followers can’t see it any more. Its kudos and comments are deleted.', 'Stop sharing')) return;
    try { await (await getRepo()).stopSharing(id); setFailed(false); void syncNow(); } catch { setFailed(true); }
  };
  return (
    <Section title="Friends">
      <Card>
        <Text tone="soft" accessibilityLiveRegion="polite">{data ? SAYS[data] : ' '}</Text>
        {failed ? <Text kind="small" tone="error" accessibilityLiveRegion="assertive">Sharing didn’t stop. Try again.</Text> : null}
        {state === 'shared' ? <Button kind="quiet" style={{ marginTop: space.m }} title="See kudos and comments" onPress={() => router.push(`/friends/activity/${id}`)} /> : null}
        {state === 'shared' || state === 'sharing' ? <Button kind="text" title="Stop sharing" onPress={() => void stop()} />
          : <Button kind="quiet" style={{ marginTop: space.m }} icon="friends" title="Share with followers" disabled={!data} onPress={() => router.push(`/friends/share/${id}`)} />}
      </Card>
    </Section>
  );
}
