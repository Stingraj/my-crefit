import { router } from 'expo-router';

import { CardForm } from '@/components/friends/CardForm';
import { goBack } from '@/design/ui';
import { useFriends } from '@/social/useSocial';

export default function Me() {
  const { social, me, reloadMe } = useFriends();
  return <CardForm social={social} start={me} title="How friends see you" action="Save" onBack={goBack} onSaved={async () => { await reloadMe(); router.dismissTo('/friends?view=people'); }} />;
}
