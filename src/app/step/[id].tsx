import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { EQUIPMENT, labelOf } from '@/components/questions';
import { Waiting } from '@/components/State';
import { findStep, LEVELS } from '@/content/path';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { bestOf, describeRule, formatAmount, qualifyingDays, stageOf } from '@/domain/evidence';
import { planItem } from '@/domain/today';
import { useHistory } from '@/lib/history';

export default function StepScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const found = findStep(id);
  if (!found) return <Screen onBack={goBack} title="Not found"><Text>There is no exercise at this address.</Text></Screen>;
  const { step, ladder, index } = found;
  const days = qualifyingDays(step, history.sets);
  const best = bestOf(step, history.sets);
  const missing = step.needs && !history.profile.equipment.includes(step.needs);
  const sore = step.loads.filter((part) => history.profile.pain_areas.includes(part));

  const start = async () => {
    const session = await (await getRepo()).startSession(step.title, [planItem(step)]);
    router.push(`/session/${session}`);
  };

  return (
    <Screen onBack={goBack} footer={<Button title={`Practise ${step.title.toLowerCase()}`} onPress={() => void start()} />}>
      <View style={{ alignItems: 'center' }}><Athlete move={step.move} height={220} label={`The athlete showing: ${step.title}`} /></View>
      <Text kind="title" style={{ marginTop: space.l }}>{step.title}</Text>
      <Text tone="soft">{history.profile.skill_names[ladder.id] ?? ladder.title}, {LEVELS[index].toLowerCase()} level</Text>

      {sore.length ? <Text tone="error" style={{ marginTop: space.l }}>This loads your {sore.join(' and ')}, which you marked as painful. Leave it out for now.</Text> : null}
      {missing ? <Text style={{ marginTop: space.l }}>You need: {labelOf(EQUIPMENT, step.needs!).toLowerCase()}. Add it in your profile once you have one.</Text> : null}
      {step.caution ? <Text tone="error" style={{ marginTop: space.l }}>{step.caution}</Text> : null}

      <Section title="Set up"><Text>{step.setup}</Text></Section>
      <Section title="Think about"><View style={{ gap: space.s }}>{step.cues.map((cue) => <Text key={cue} kind="strong">{cue}</Text>)}</View></Section>
      <Section title="Most common mistake"><Text>{step.mistake}</Text></Section>
      <Section title="Make it fit">
        <Row title="Easier" detail={step.easier} />
        <Row title="Harder" detail={step.harder} last />
      </Section>

      <Section title="How you move up">
        <Text style={{ marginBottom: space.m }}>{describeRule(step)}.</Text>
        <Stroke value={days.length / step.rule.days} label={`${days.length} of ${step.rule.days} days done`} />
        <View style={{ marginTop: space.s }}>
          <Row title="Good days so far" value={`${days.length} of ${step.rule.days}`} />
          <Row title="Your best" value={best ? `${formatAmount(step, best.amount)}, ${describeDay(best.day, history.today)}` : 'Nothing recorded yet'} last={ladder.kind !== 'skill'} />
          {ladder.kind === 'skill' ? <Row title="Stage" value={stageOf(step, history.sets)} last /> : null}
        </View>
        {ladder.kind === 'skill' ? (
          <Text kind="small" tone="soft">A skill is Learning after your first entry, Practicing after one good day, Consistent after {step.rule.days}, and Mastered after {step.rule.days * 2}.</Text>
        ) : null}
      </Section>
    </Screen>
  );
}
