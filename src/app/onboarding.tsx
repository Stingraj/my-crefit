import { router } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { EMPTY_ANSWERS, QUESTIONS, type Answers } from '@/components/questions';
import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { gutter, space } from '@/design/tokens';
import { Button, Screen, Speech, Stroke, Text } from '@/design/ui';
import { Mo, type Mood, type MoveName } from '@/mo/Mo';
import { useAccount } from '@/sync/account';

/** What Mo does next to each question. */
const ACTS: Record<string, { move: MoveName; mood: Mood }> = {
  name: { move: 'wave', mood: 'joy' }, goals: { move: 'point', mood: 'happy' }, experience: { move: 'think', mood: 'happy' }, time: { move: 'idle', mood: 'happy' },
  equipment: { move: 'curl', mood: 'focus' }, food: { move: 'eat', mood: 'joy' }, body: { move: 'flex', mood: 'proud' }, safety: { move: 'idle', mood: 'worried' },
};

export default function Onboarding() {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  // Leaves room for the words below him on a short phone.
  const tall = Math.min(350, Math.max(180, height - 450));
  const account = useAccount();
  const [step, setStep] = useState(-1);
  const [answers, setAnswers] = useState<Answers>(EMPTY_ANSWERS);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  if (step < 0) {
    return (
      <Screen footer={
        <>
          <Button title="Set up my training" onPress={() => setStep(0)} />
          {account.available ? <Button kind="text" title={account.email ? `Signed in as ${account.email}` : 'I already have an account'} onPress={() => router.push('/account')} /> : null}
        </>
      }>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <Speech><Text kind="heading" center>Hi, I’m Mo. Let’s move.</Text></Speech>
          <View style={{ alignItems: 'center', justifyContent: 'flex-end', marginHorizontal: -gutter, alignSelf: 'stretch', height: tall + 10, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', bottom: -150, width: Math.min(width, 460), aspectRatio: 1, borderRadius: 400, backgroundColor: theme.sun }} />
            <Mo move="wave" mood="joy" width={Math.min(width, 380)} height={tall} label="Mo, an orange 3D character, waving. Tap to play" />
          </View>
          <View style={{ gap: space.s, marginTop: space.xl }}>
            <Text kind="title" center>Your coach for training, food and sleep</Text>
            <Text tone="soft" center>MOTION plans your day from what you really do. It works offline, and your records stay yours.</Text>
          </View>
        </View>
      </Screen>
    );
  }

  const question = QUESTIONS[step]!;
  const last = step === QUESTIONS.length - 1;
  const act = ACTS[question.id]!;
  const next = async () => {
    if (!last) { setStep(step + 1); return; }
    setSaving(true);
    setFailed(false);
    try {
      const { kg, ...profile } = answers;
      const repo = await getRepo();
      if (kg) await repo.saveWeight(kg);
      await repo.saveProfile({ ...profile, name: answers.name.trim(), onboarded_at: new Date().toISOString() });
    } catch {
      setSaving(false);
      setFailed(true);
    }
  };

  return (
    <Screen key={question.id} onBack={() => setStep(step - 1)} title={question.title}
      footer={
        <>
          {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">Your answers weren’t saved. Check that your phone has free space, then try again.</Text> : null}
          <Button title={last ? 'Finish setup' : 'Continue'} busy={saving} disabled={question.ready ? !question.ready(answers) : false} onPress={() => void next()} />
        </>
      }>
      <View style={{ marginBottom: space.l, gap: space.m }}>
        <Stroke value={(step + 1) / QUESTIONS.length} label={`Question ${step + 1} of ${QUESTIONS.length}`} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Mo move={act.move} mood={act.mood} width={104} height={120} />
          {question.help ? <Speech tail="left" style={{ flex: 1 }}><Text>{question.help}</Text></Speech> : null}
        </View>
      </View>
      {question.view(answers, (change) => setAnswers((a) => ({ ...a, ...change })))}
    </Screen>
  );
}
