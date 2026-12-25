import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { AiChoice } from '@/components/AiChoice';
import { Waiting } from '@/components/State';
import { DEFAULT_VOICE, voiceOf } from '@/content/voices';
import { useRepo } from '@/db';
import { useSetting } from '@/db/settings';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Text, Toggle } from '@/design/ui';
import { usualPace, type Pace } from '@/domain/talk';
import { confirm } from '@/lib/confirm';
import { keep as save } from '@/lib/keep';
import { canHear, onPhoneLanguage } from '@/lib/talk/ears';

const NONE: Pace[] = [];
const seconds = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(1)} s`);

export default function TalkSettingsScreen() {
  const { data, error, retry } = useRepo(async (repo) => ({ profile: await repo.profile(), chat: (await repo.chat()).length }));
  const [voice] = useSetting<string>('talk_voice', DEFAULT_VOICE);
  const [interrupt, setInterrupt] = useSetting('talk_interrupt', true);
  const [phoneVoice, setPhoneVoice] = useSetting('talk_phone_voice', false);
  const [keep, setKeep] = useSetting('talk_keep', true);
  const [paces, setPaces] = useSetting<Pace[]>('talk_paces', NONE);
  const [local, setLocal] = useState<boolean | null>(null);
  useEffect(() => { void onPhoneLanguage().then((l) => setLocal(!!l)); }, []);
  if (!data?.profile) return <Waiting error={error} retry={retry} />;
  const name = data.profile.coach_name, pace = usualPace(paces);
  const clear = async () => { if (await confirm('Delete the whole chat?', 'Everything you and your coach said, typed and spoken. Your training, food and sleep stay as they are.', 'Delete')) await save((repo) => repo.clearChat()); };

  return (
    <Screen onBack={goBack} title={`Talking to ${name}`}>
      <Section title="Voice" card>
        <Row title="His voice" value={voiceOf(voice).name} onPress={() => router.push('/talk/voices')} />
        <Toggle title="Use my phone’s own voice" detail="Works offline and needs no data, but sounds plainer." value={phoneVoice} onChange={setPhoneVoice} last />
      </Section>
      <Section title="Microphone" card>
        <Row title="Turning speech into text" detail={!canHear() ? 'This device can’t do it.' : local ? 'Happens on your phone. The sound isn’t sent anywhere.' : 'Done by your phone’s speech service. Apple, Google or your browser may receive the sound.'} />
        <Toggle title="Interrupt him by talking" detail={`${interrupt ? 'The microphone also listens while he speaks.' : 'He listens only when he has finished.'} A tap always stops him.`} value={interrupt} onChange={setInterrupt} last />
      </Section>
      <Section title="Answers"><AiChoice name={name} /></Section>
      <Section title="Conversations" card>
        <Toggle title="Keep conversations in the chat" detail="As text. Your voice is never saved." value={keep} onChange={setKeep} />
        <Row title="Conversation history" value={data.chat === 1 ? '1 message' : `${data.chat} messages`} onPress={() => router.navigate('/coach')} last />
      </Section>
      {data.chat ? <Button kind="danger" title="Delete the whole chat" onPress={() => void clear()} style={{ marginTop: space.s }} /> : null}
      <Section title="How fast he is">
        {pace.answers ? (
          <>
            <Card style={{ paddingVertical: space.xs }}>
              <Row title="Noticing that you finished" value={seconds(pace.heard)} />
              <Row title="Until his first sentence is written" value={seconds(pace.written)} />
              <Row title="Until he speaks" value={seconds(pace.spoken)} />
              <Row title="Speech loaded for an answer" value={pace.bytes === null ? 'None' : `${Math.round(pace.bytes / 1000)} KB`} />
              <Row title="Answers that failed" value={`${pace.failed} of ${pace.answers}`} last />
            </Card>
            <Text kind="small" tone="soft" style={{ marginTop: space.s }}>From your last {pace.answers === 1 ? 'answer' : `${pace.answers} answers`}, counted from your last word. Half were faster. Measured on this phone and not sent anywhere.</Text>
            <Button kind="text" title="Start measuring again" onPress={() => setPaces([])} />
          </>
        ) : <Text tone="soft">After your first conversation, you see here how long his answers take.</Text>}
      </Section>
    </Screen>
  );
}
