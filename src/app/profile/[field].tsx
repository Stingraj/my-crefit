import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { QUESTIONS, type Answers } from '@/components/questions';
import { Waiting } from '@/components/State';
import { getRepo, useRepo, type Profile } from '@/db';
import { space } from '@/design/tokens';
import { Button, Field, goBack, Screen, Stepper, Text } from '@/design/ui';
import { useLeaveForm } from '@/lib/leave';

export default function ProfileField() {
  const { field } = useLocalSearchParams<{ field: string }>();
  const { data, error, retry } = useRepo(async (repo) => ({ profile: await repo.profile(), kg: (await repo.weights()).at(-1)?.kg ?? null }));
  if (!data?.profile) return <Waiting error={error} retry={retry} />;
  return <Editor field={field} profile={data.profile} kg={data.kg} />;
}

const START_KG = 65;
type Values = Profile & { kg: number | null };
/** Settings that onboarding doesn't ask for. */
const OTHER: Record<string, { title: string; help: string }> = {
  water: { title: 'How much water do you want to drink?', help: '2,500 ml a day is a common starting point. You need more in hot weather and on training days. If a doctor limits how much you drink, follow that.' },
  weight: { title: 'What do you weigh today?', help: 'One number a day is kept. It goes up and down by a kilo from water alone, so watch the trend.' },
  coach: { title: 'What is your coach called?', help: 'Mo is short for motion. Call him what you like.' },
};

function Editor({ field, profile, kg }: { field: string; profile: Profile; kg: number | null }) {
  const [change, setChange] = useState<Partial<Values>>({});
  const [state, setState] = useState<'editing' | 'saving' | 'failed'>('editing');
  const question = QUESTIONS.find((q) => q.id === field);
  const values: Values = { ...profile, kg, ...change };
  const other = OTHER[field];
  const set = (next: Partial<Answers>) => setChange((c) => ({ ...c, ...next }));

  const known: Values = { ...profile, kg };
  const changed = (Object.keys(change) as (keyof Values)[]).filter((key) => JSON.stringify(change[key]) !== JSON.stringify(known[key]));
  const back = useLeaveForm(changed.map((key) => [key, change[key]]));

  const save = async () => {
    setState('saving');
    try {
      const { id: _id, updated_at: _at, kg: weight, ...rest } = change;
      const repo = await getRepo();
      const weighed = field === 'weight' ? weight ?? kg ?? START_KG : weight;
      if (weighed && (field === 'weight' || weighed !== kg)) await repo.saveWeight(weighed);
      if (Object.keys(rest).length) await repo.saveProfile({ ...rest, ...(rest.name !== undefined && { name: rest.name.trim() }), ...(rest.coach_name !== undefined && { coach_name: rest.coach_name.trim() }) });
      goBack();
    } catch { setState('failed'); }
  };

  if (!question && !other) return <Screen onBack={goBack} title="Not found"><Text>There is no setting at this address.</Text></Screen>;
  return (
    <Screen onBack={back} title={question?.title ?? other!.title}
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">Your change wasn’t saved. Try again.</Text> : null}
          <Button title="Save" busy={state === 'saving'} disabled={question?.ready ? !question.ready(values) : field === 'coach' ? !values.coach_name.trim() : false} onPress={() => void save()} />
        </>
      }>
      <Text tone="soft" style={{ marginBottom: space.xl }}>{question?.help ?? other!.help}</Text>
      {question ? question.view(values, set)
        : field === 'water' ? <Stepper big label="millilitres a day" unit="ml a day" value={values.water_target_ml} step={250} min={500} max={6000} onChange={(ml) => setChange({ water_target_ml: Math.round(ml) })} />
          : field === 'weight' ? <Stepper big label="kilograms" unit="kg" value={values.kg ?? START_KG} step={0.1} min={25} max={300} onChange={(n) => setChange({ kg: n })} />
            : <Field label="Name" value={values.coach_name} onChangeText={(coach_name) => setChange({ coach_name })} maxLength={20} autoCapitalize="words" returnKeyType="done" />}
    </Screen>
  );
}
