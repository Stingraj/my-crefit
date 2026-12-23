import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EQUIPMENT, labelOf } from '@/components/questions';
import { Waiting } from '@/components/State';
import { planText, startPlan } from '@/components/workout';
import { findExercise, KIND_NAMES } from '@/content/exercises';
import { LEVELS } from '@/content/path';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { describeRule, formatAmount, qualifyingDays, recordOf, stageOf } from '@/domain/evidence';
import { planItem } from '@/domain/today';
import { targetFor } from '@/domain/workouts';
import { useHistory } from '@/lib/history';
import { Mo } from '@/mo/Mo';

export default function StepScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const found = findExercise(id);
  if (!found) return <Screen onBack={goBack} title="Not found"><Text>There is no exercise at this address.</Text></Screen>;
  const { step, ladder, extra } = found;
  const days = qualifyingDays(step, history.sets);
  const best = recordOf(step, history.sets);
  const missing = step.needs && !history.profile.equipment.includes(step.needs);
  const sore = step.loads.filter((part) => history.profile.pain_areas.includes(part));
  const item = { ...planItem(step), amount: targetFor(step, history) };
  const place = ladder ? `${history.profile.skill_names[ladder.id] ?? ladder.title}, ${LEVELS[ladder.steps.indexOf(step)]!.toLowerCase()} level` : KIND_NAMES[extra!.kind];

  return (
    <Screen onBack={goBack} footer={<Button title={`Practise ${step.title.toLowerCase()}`} onPress={() => void startPlan(step.title, [item])} />}
      top={
        <View style={[styles.hero, { backgroundColor: theme.sun, paddingTop: insets.top + space.l }]}>
          <Mo move={step.move} mood="focus" width={Math.min(width, 380)} height={250} label={`Mo showing: ${step.title}. Drag to turn him`} />
        </View>
      }>
      <Text kind="title" style={{ marginTop: space.xl }}>{step.title}</Text>
      <Text tone="soft">{place}</Text>

      {sore.length ? <Card tint={theme.errorTint} style={styles.note}><Text>This loads your {sore.join(' and ')}, which you marked as painful. Leave it out for now.</Text></Card> : null}
      {missing ? <Card style={styles.note}><Text>You need: {labelOf(EQUIPMENT, step.needs!).toLowerCase()}. Add it in your profile once you have one.</Text></Card> : null}
      {step.caution ? <Card tint={theme.errorTint} style={styles.note}><Text>{step.caution}</Text></Card> : null}

      <Section title="Your numbers" card>
        <Row title="Recommended" value={planText(step, item)} />
        <Row title="Record to beat" value={best ? `${formatAmount(step, best.amount)}${best.kg ? ` with ${best.kg} kg` : ''}, ${describeDay(best.day, history.today)}` : 'No record yet'} last />
      </Section>
      <Section title="Set up"><Text>{step.setup}</Text></Section>
      <Section title="Think about"><Card style={{ gap: space.s }}>{step.cues.map((cue) => <Text key={cue} kind="strong">{cue}</Text>)}</Card></Section>
      <Section title="Most common mistake"><Text>{step.mistake}</Text></Section>
      <Section title="Make it fit" card>
        <Row title="Easier" detail={step.easier} />
        <Row title="Harder" detail={step.harder} last />
      </Section>

      {ladder ? (
        <Section title="How you move up">
          <Card>
            <Text style={{ marginBottom: space.m }}>{describeRule(step)}.</Text>
            <Stroke value={days.length / step.rule.days} label={`${days.length} of ${step.rule.days} days done`} />
            <Row title="Good days so far" value={`${days.length} of ${step.rule.days}`} last={ladder.kind !== 'skill'} />
            {ladder.kind === 'skill' ? <Row title="Stage" value={stageOf(step, history.sets)} last /> : null}
            {ladder.kind === 'skill' ? <Text kind="small" tone="soft">A skill is Learning after your first entry, Practicing after one good day, Consistent after {step.rule.days}, and Mastered after {step.rule.days * 2}.</Text> : null}
          </Card>
        </Section>
      ) : <Text kind="small" tone="soft" style={{ marginTop: space.xl }}>The target follows your records: about 80% of your best set.</Text>}
      {ladder ? <Button kind="text" style={{ marginTop: space.m }} title={`See all of ${(history.profile.skill_names[ladder.id] ?? ladder.title).toLowerCase()}`} onPress={() => router.push(`/ladder/${ladder.id}`)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden', paddingBottom: space.l },
  note: { marginTop: space.l },
});
