import { router } from 'expo-router';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { Thumb } from '@/components/Hero';
import { planText } from '@/components/workout';
import { space } from '@/design/tokens';
import { Button, goBack, Row, Screen, Section, Speech, Text } from '@/design/ui';
import { decide, neglected } from '@/domain/today';
import { useHistory } from '@/lib/history';
import { Mo } from '@/mo/Mo';

/** Why today's plan is what it is, with the records behind it. */
export default function Why() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const advice = decide(history);
  const waiting = neglected(history).slice(0, 3);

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
            const step = history.library.find(item.step_id)!;
            return <Row key={step.id} title={step.title} detail={planText(step, item)} last={i === advice.plan.length - 1} onPress={() => router.push(`/exercise/${step.id}`)} left={<Thumb move={step.move} />} />;
          })}
        </Section>
      ) : null}

      {waiting.length ? (
        <Section title="Waiting for you" card>
          {waiting.map((w, i) => <Row key={w.id} title={w.title} detail={`Last trained ${w.days} days ago`} last={i === waiting.length - 1} onPress={() => router.push(w.ladder ? `/ladder/${w.ladder}` : `/exercise/${w.id}`)} />)}
        </Section>
      ) : null}

      <Button kind="quiet" style={{ marginTop: space.xl }} title={`Ask ${history.profile.coach_name}`} onPress={() => router.dismissTo('/coach')} />
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>The plan comes from fixed rules and your own saved records. I’m not a doctor.</Text>
    </Screen>
  );
}
