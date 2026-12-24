import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { cleanRule, RuleFields } from '@/components/RuleFields';
import { Waiting } from '@/components/State';
import { STANDARD, type Exercise } from '@/content/library';
import type { Rule } from '@/content/path';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Screen, Text } from '@/design/ui';
import { describeRule } from '@/domain/evidence';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

export default function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const exercise = history.library.find(id);
  if (!exercise?.skill || exercise.own) return <Screen onBack={goBack} title="Not found"><Text>There is no skill at this address.</Text></Screen>;
  return <Editor exercise={exercise} standard={STANDARD.find(id)!.rule} />;
}

function Editor({ exercise, standard }: { exercise: Exercise; standard: Rule }) {
  const [rule, setRule] = useState(exercise.rule);
  const [failed, setFailed] = useState(false);
  const back = useLeaveForm(rule);
  const save = async (next: Rule | null) => {
    try { await (await getRepo()).saveSkillGoal(exercise.id, next); goBack(); } catch { setFailed(true); }
  };
  const changed = JSON.stringify(cleanRule(rule, exercise.measure)) !== JSON.stringify(cleanRule(standard, exercise.measure));
  return (
    <Screen onBack={back} title={`What counts for ${exercise.title.toLowerCase()}?`}
      footer={
        <>
          {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">Your change wasn’t saved. Try again.</Text> : null}
          <Button title="Save" onPress={() => void save(changed ? cleanRule(rule, exercise.measure) : null)} />
          {changed ? <Button kind="text" title="Use MOTION’s target" onPress={() => void save(null)} /> : null}
        </>
      }>
      <Text tone="soft">Your stage is worked out again from everything you have recorded, with the numbers you set here.</Text>
      <View style={{ marginVertical: space.xl }}><RuleFields measure={exercise.measure} rule={rule} onChange={setRule} stages /></View>
      <Text kind="small" tone="soft">MOTION’s target is {describeRule(exercise, standard)}.</Text>
    </Screen>
  );
}
