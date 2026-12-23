import { router } from 'expo-router';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { space } from '@/design/tokens';
import { goBack, Row, Screen, Section, Text } from '@/design/ui';
import { decide, ladderName, neglected } from '@/domain/today';
import { useHistory } from '@/lib/history';

export default function Coach() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const advice = decide(history);
  const first = advice.plan[0] && history.library.find(advice.plan[0].step_id);
  const waiting = neglected(history).slice(0, 3);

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
            const step = history.library.find(item.step_id)!;
            return <Row key={step.id} title={step.title} detail={ladderName(history, step.ladder!)} last={i === advice.plan.length - 1} onPress={() => router.push(`/exercise/${step.id}`)} />;
          })}
        </Section>
      ) : null}

      {waiting.length ? (
        <Section title="Waiting for you">
          {waiting.map((w, i) => <Row key={w.id} title={w.title} detail={`Last trained ${w.days} days ago`} last={i === waiting.length - 1} onPress={() => router.push(w.ladder ? `/ladder/${w.ladder}` : `/exercise/${w.id}`)} />)}
        </Section>
      ) : null}

      <Text kind="small" tone="soft" style={{ marginTop: space.xxl }}>
        I work from fixed rules and your own saved training. I can’t chat in this version, and I’m not a doctor.
      </Text>
    </Screen>
  );
}
