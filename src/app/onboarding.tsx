import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { EMPTY_ANSWERS, QUESTIONS, type Answers } from '@/components/questions';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Screen, Stroke, Text } from '@/design/ui';
import { useAccount } from '@/sync/account';

export default function Onboarding() {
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
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.xl }}>
          <Athlete move="ollie" height={300} label="A figure drawn in one line, jumping with a skateboard" />
          <View style={{ gap: space.s }}>
            <Text kind="title" center>MOTION</Text>
            <Text center>Train your body. Master your skills.</Text>
          </View>
        </View>
      </Screen>
    );
  }

  const question = QUESTIONS[step]!;
  const last = step === QUESTIONS.length - 1;
  const next = async () => {
    if (!last) { setStep(step + 1); return; }
    setSaving(true);
    setFailed(false);
    try {
      await (await getRepo()).saveProfile({ ...answers, name: answers.name.trim(), onboarded_at: new Date().toISOString() });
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
      <View style={{ marginBottom: space.xl, gap: space.m }}>
        {question.help ? <Text tone="soft">{question.help}</Text> : null}
        <Stroke value={(step + 1) / QUESTIONS.length} label={`Question ${step + 1} of ${QUESTIONS.length}`} />
      </View>
      {question.view(answers, (change) => setAnswers((a) => ({ ...a, ...change })))}
    </Screen>
  );
}
