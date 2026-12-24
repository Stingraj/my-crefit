import { router } from 'expo-router';

import { CardForm } from '@/components/friends/CardForm';
import { getRepo } from '@/db';
import { goBack } from '@/design/ui';
import { confirm } from '@/lib/confirm';
import { useFriends } from '@/social/useSocial';

export default function Me() {
  const { social, me, reloadMe } = useFriends();
  const leave = async () => {
    await social.leave();
    await (await getRepo()).stopSharingAll();
    router.dismissTo('/');
  };
  return (
    <CardForm social={social} start={me} title="How friends see you" action="Save" onBack={goBack}
      onSaved={async () => { await reloadMe(); router.dismissTo('/friends?view=people'); }}
      leave={{ ask: () => confirm('Leave Friends?', 'This deletes your username, your followers, everything you shared with them, and your kudos and comments. Your account and your training stay.', 'Leave Friends'), go: leave }} />
  );
}
