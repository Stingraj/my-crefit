import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Waiting } from '@/components/State';
import { Facts, focusTint, PlanList, planText, startPlan } from '@/components/workout';
import { findExercise } from '@/content/exercises';
import { findWorkout } from '@/content/workouts';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { latestWeight } from '@/domain/food';
import { decide } from '@/domain/today';
import { buildWorkout, planKcal } from '@/domain/workouts';
import { useHistory } from '@/lib/history';
import { Mo } from '@/mo/Mo';

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { data: history, error, retry } = useHistory();
  const [chosen, setChosen] = useState<string | null>(null);
  if (!history) return <Waiting error={error} retry={retry} />;

  const def = findWorkout(id);
  const advice = id === 'today' ? decide(history) : null;
  if (!def && !advice) return <Screen onBack={goBack} title="Not found"><Text>There is no workout at this address.</Text></Screen>;
  const built = def ? buildWorkout(def, history) : { plan: advice!.plan, minutes: advice!.minutes, intensity: advice!.intensity, left: [] };
  const { plan, minutes, left } = built;
  const title = def?.title ?? advice!.title;
  const kcal = planKcal(plan, latestWeight(history.weights));
  const shown = chosen ?? plan[0]?.step_id ?? null;
  const step = shown ? findExercise(shown)!.step : null;
  const item = plan.find((p) => p.step_id === shown);
  const lighter = built.intensity === 'light' && def?.effort !== 'Easy' && plan.length > 0;

  return (
    <Screen onBack={goBack}
      footer={plan.length ? <Button title="Start workout" icon="play" onPress={() => void startPlan(title, plan)} /> : undefined}
      top={
        <View style={[styles.hero, { backgroundColor: def ? focusTint(theme, def.focus) : theme.sun, paddingTop: insets.top + space.l }]}>
          <View style={[styles.ground, { backgroundColor: theme.background, opacity: theme.dark ? 0.35 : 0.55 }]} />
          <Mo move={step?.move ?? def?.move ?? 'idle'} mood="focus" width={Math.min(width, 380)} height={250} label={step ? `Mo showing: ${step.title}` : 'Mo'} />
          {step && item ? <View style={[styles.now, { backgroundColor: theme.card }]}><Text kind="label" numberOfLines={1}>{step.title}, {planText(step, item)}</Text></View> : null}
        </View>
      }>
      <Text kind="title" style={{ marginTop: space.xl }}>{title}</Text>
      <Text tone="soft" style={{ marginTop: space.xs, marginBottom: space.l }}>{def?.about ?? advice!.message}</Text>
      {plan.length ? (
        <>
          <Facts items={[{ label: 'Time', value: String(minutes), unit: 'min' }, { label: 'Exercises', value: String(plan.length) }, kcal ? { label: 'Energy', value: `~${kcal}`, unit: 'kcal' } : { label: 'Effort', value: def?.effort ?? (advice!.kind === 'rest' ? 'Easy' : 'Yours') }]} />
          {lighter ? <Card tint={theme.hue.sleep.tint} style={{ marginTop: space.m }}><Text kind="strong" style={{ color: theme.hue.sleep.text }}>Lighter today</Text><Text style={{ color: theme.hue.sleep.text }}>You slept badly, so each exercise has one set less.</Text></Card> : null}
          {built.intensity === 'strong' && plan.length ? <Card tint={theme.hue.food.tint} style={{ marginTop: space.m }}><Text kind="strong" style={{ color: theme.hue.food.text }}>Good night, good day</Text><Text style={{ color: theme.hue.food.text }}>You slept well. If it feels right, go for a record.</Text></Card> : null}
          <Section title="Exercises"><PlanList plan={plan} history={history} chosen={shown} onChoose={setChosen} /></Section>
          <Text kind="small" tone="soft" style={{ marginTop: space.m }}>Tap an exercise and Mo shows it. Targets grow with your records.</Text>
        </>
      ) : <Card><Text>{advice ? 'There is nothing to train right now.' : 'Everything in this workout needs equipment you don’t have, or loads something that hurts.'}</Text></Card>}
      {left.length ? <Section title="Left out for you" card>{left.map((l, i) => <Row key={l.title} title={l.title} detail={`It ${l.why}`} last={i === left.length - 1} />)}</Section> : null}
      {left.length ? <Button kind="text" title="Change equipment or pain areas" onPress={() => router.push('/profile')} /> : null}
      {advice ? <Button kind="text" style={{ marginTop: space.m }} title="Why this plan?" onPress={() => router.push('/why')} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden', paddingBottom: space.xl },
  ground: { position: 'absolute', bottom: -150, width: 460, height: 230, borderRadius: 230 },
  now: { position: 'absolute', bottom: space.m, maxWidth: '86%', paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: radius.pill },
});
