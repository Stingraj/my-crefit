import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { QUESTIONS, type Answers } from '@/components/questions';
import { Waiting } from '@/components/State';
import { getRepo, useRepo, type Profile } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Screen, Stepper, Text } from '@/design/ui';

export default function ProfileField() {
  const { field } = useLocalSearchParams<{ field: string }>();
  const { data: profile, error, retry } = useRepo((repo) => repo.profile());
  if (!profile) return <Waiting error={error} retry={retry} />;
  return <Editor field={field} profile={profile} />;
}

function Editor({ field, profile }: { field: string; profile: Profile }) {
  const [change, setChange] = useState<Partial<Profile>>({});
  const [failed, setFailed] = useState(false);
  const question = QUESTIONS.find((q) => q.id === field);
  const values: Profile = { ...profile, ...change };
  const set = (next: Partial<Answers>) => setChange((c) => ({ ...c, ...next }));

  const save = async () => {
    try {
      const { id: _id, updated_at: _at, ...rest } = change;
      if (Object.keys(rest).length) await (await getRepo()).saveProfile({ ...rest, ...(rest.name !== undefined && { name: rest.name.trim() }) });
      goBack();
    } catch { setFailed(true); }
  };

  if (!question && field !== 'water') return <Screen onBack={goBack} title="Not found"><Text>There is no setting at this address.</Text></Screen>;
  return (
    <Screen onBack={goBack} title={question?.title ?? 'How much water do you want to drink?'}
      footer={
        <>
          {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">Your change wasn’t saved. Try again.</Text> : null}
          <Button title="Save" disabled={question?.ready ? !question.ready(values) : false} onPress={() => void save()} />
        </>
      }>
      {question?.help ? <Text tone="soft" style={{ marginBottom: space.xl }}>{question.help}</Text> : null}
      {question ? question.view(values, set) : (
        <View style={{ gap: space.xl }}>
          <Text tone="soft">2,500 ml a day is a common starting point. You need more in hot weather and on training days. If a doctor limits how much you drink, follow that.</Text>
          <Stepper big label="millilitres a day" unit="ml a day" value={values.water_target_ml} step={250} min={500} max={6000} onChange={(ml) => setChange({ water_target_ml: Math.round(ml) })} />
        </View>
      )}
    </Screen>
  );
}
