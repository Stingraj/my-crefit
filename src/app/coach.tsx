import { router } from 'expo-router';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { findStep } from '@/content/path';
import { space } from '@/design/tokens';
import { goBack, Row, Screen, Section, Text } from '@/design/ui';
import { decide } from '@/domain/today';
import { useHistory } from '@/lib/history';

export default function Coach() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const advice = decide(history);
  const first = advice.plan[0] && findStep(advice.plan[0].step_id)!.step;

  return (
    <Screen onBack={goBack}>
      <View style={{ alignItems: 'center' }}><Athlete move={first?.move ?? (advice.kind === 'done' ? 'celebrate' : 'stand')} height={150} /></View>
      <Text kind="title" style={{ marginTop: space.l }}>{advice.message}</Text>

      <Section title="Why">
        <View style={{ gap: space.m }}>{advice.reasons.map((reason) => <Text key={reason}>{reason}</Text>)}</View>
      </Section>

      {advice.facts.length ? (
        <Section title="What I looked at">
          {advice.facts.map((fact, i) => <Row key={fact.text} title={fact.text} detail={fact.from} last={i === advice.facts.length - 1} />)}
        </Section>
      ) : null}

      {advice.plan.length ? (
        <Section title="Learn today’s exercises">
          {advice.plan.map((item, i) => {
            const { step, ladder } = findStep(item.step_id)!;
            return <Row key={step.id} title={step.title} detail={history.profile.skill_names[ladder.id] ?? ladder.title} last={i === advice.plan.length - 1} onPress={() => router.push(`/step/${step.id}`)} />;
          })}
        </Section>
      ) : null}

      <Text kind="small" tone="soft" style={{ marginTop: space.xxl }}>
        I work from fixed rules and your own saved training. I can’t chat in this version, and I’m not a doctor.
      </Text>
    </Screen>
  );
}
