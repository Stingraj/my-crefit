import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Failed } from '@/components/friends/parts';
import { space } from '@/design/tokens';
import { Button, Choice, Field, goBack, Screen, Text } from '@/design/ui';
import type { ReportKind, ReportReason } from '@/social/api';
import { useAction, useFriends } from '@/social/useSocial';

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'harassment', label: 'Harassment or bullying' }, { value: 'inappropriate', label: 'Hateful or sexual content' }, { value: 'spam', label: 'Spam' },
  { value: 'impersonation', label: 'Pretends to be someone else' }, { value: 'other', label: 'Something else' },
];

export default function Report() {
  const { kind, id, person, name } = useLocalSearchParams<{ kind: ReportKind; id: string; person: string; name: string }>();
  const { social } = useFriends();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState<'saved' | 'gone' | null>(null);
  const { busy, failed, act } = useAction();
  const what = kind === 'comment' ? `${name}’s comment` : kind === 'activity' ? `${name}’s session` : name;

  if (sent) {
    return (
      <Screen onBack={goBack} title={sent === 'saved' ? 'Report saved' : 'Already gone'}
        footer={
          <>
            <Failed text={failed} />
            <Button title="Done" onPress={goBack} />
            <Button kind="danger" title={`Block ${name}`} busy={busy} onPress={() => void act(async () => { await social.block(person); router.dismissTo('/friends?view=people'); })} />
          </>
        }>
        <Text>{sent === 'saved' ? `The people who run MOTION can read it, with a copy of what you reported. ${name} isn’t told.` : 'What you wanted to report isn’t there any more, so nothing was sent.'}</Text>
        <Text tone="soft" style={{ marginTop: space.m }}>If you block {name}, you can’t see each other anywhere in Friends.</Text>
      </Screen>
    );
  }
  return (
    <Screen onBack={goBack} title={`Report ${what}`}
      footer={<><Failed text={failed} /><Button title="Send report" busy={busy} disabled={!reason} onPress={() => void act(async () => setSent(await social.report(kind, id, reason!, note) ? 'saved' : 'gone'))} /></>}>
      <Text tone="soft" style={{ marginBottom: space.l }}>What is wrong? {name} isn’t told about your report.</Text>
      <Choice options={REASONS} selected={reason ? [reason] : []} onToggle={setReason} />
      <View style={{ marginTop: space.l }}><Field label="Anything to add?" hint="You can leave this empty." value={note} onChangeText={setNote} multiline maxLength={1000} /></View>
    </Screen>
  );
}
