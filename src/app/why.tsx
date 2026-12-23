import { router } from 'expo-router';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { planText } from '@/components/workout';
import { findExercise } from '@/content/exercises';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, goBack, Row, Screen, Section, Speech, Text } from '@/design/ui';
import { decide } from '@/domain/today';
import { useHistory } from '@/lib/history';
import { Mo, MoPicture } from '@/mo/Mo';

/** Why today's plan is what it is, with the records behind it. */
export default function Why() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const advice = decide(history);

  return (
    <Screen onBack={goBack} title="Why this plan?">
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: space.s }}>
        <Mo move="point" width={120} height={150} label={`${history.profile.coach_name}, your coach`} />
        <Speech tail="left" style={{ flex: 1, marginBottom: space.xl }}><Text kind="strong">{advice.message}</Text></Speech>
      </View>
      <View style={{ gap: space.m, marginTop: space.l }}>{advice.reasons.map((reason) => <Text key={reason}>{reason}</Text>)}</View>

      {advice.facts.length ? (
        <Section title="What I looked at" card>
          {advice.facts.map((fact, i) => <Row key={fact.text} title={fact.text} detail={fact.from} last={i === advice.facts.length - 1} />)}
        </Section>
      ) : null}

      {advice.plan.length ? (
        <Section title="Learn today’s exercises" card>
          {advice.plan.map((item, i) => {
            const { step } = findExercise(item.step_id)!;
            return <Row key={step.id} title={step.title} detail={planText(step, item)} last={i === advice.plan.length - 1} onPress={() => router.push(`/step/${step.id}`)}
              left={<View style={{ width: 48, height: 48, borderRadius: radius.s, overflow: 'hidden', alignItems: 'center', backgroundColor: theme.sun }}><MoPicture move={step.move} size={46} /></View>} />;
          })}
        </Section>
      ) : null}

      <Button kind="quiet" style={{ marginTop: space.xl }} title={`Ask ${history.profile.coach_name}`} onPress={() => router.dismissTo('/coach')} />
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>The plan comes from fixed rules and your own saved records. I’m not a doctor.</Text>
    </Screen>
  );
}
