import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Hero } from '@/components/Hero';
import { Waiting } from '@/components/State';
import { Facts, focusTint, PlanList, planText, startPlan } from '@/components/workout';
import { findWorkout } from '@/content/workouts';
import { useRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { latestWeight } from '@/domain/food';
import { readiness } from '@/domain/sleep';
import { sorePlaces } from '@/domain/sore';
import { bodyPlan } from '@/domain/body';
import { decide } from '@/domain/today';
import { buildWorkout, planKcal, planMinutes, tooHard } from '@/domain/workouts';
import { useHistory } from '@/lib/history';

/** Four kinds share this screen: today's plan, what your body is missing this week, a ready workout that is fitted to you, and one you built yourself. */
export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const { data: mine, error: mineError, retry: again } = useRepo((repo) => repo.workouts());
  const [chosen, setChosen] = useState<string | null>(null);
  if (!history || !mine) return <Waiting error={error ?? mineError} retry={error ? retry : again} />;

  const { library, profile } = history;
  const def = findWorkout(id);
  const advice = id === 'today' ? decide(history) : null;
  const body = id === 'body' ? bodyPlan(history) : null;
  const own = mine.find((w) => w.id === id);
  if (!def && !advice && !body && !own) return <Screen onBack={goBack} title="Not found"><Text>This workout was deleted, or there never was one at this address.</Text></Screen>;

  const ownPlan = own?.plan.filter((p) => library.find(p.step_id)) ?? [];
  const built = def ? buildWorkout(def, history) : body ? body : advice ? { plan: advice.plan, minutes: advice.minutes, intensity: advice.intensity, left: [] }
    : { plan: ownPlan, minutes: planMinutes(ownPlan, library), intensity: readiness(history.nights.find((n) => n.day === history.today)), left: [] };
  const { plan, minutes, left, intensity } = built;
  const title = def?.title ?? advice?.title ?? (body ? 'What your body is missing' : null) ?? own!.title;
  const kcal = planKcal(plan, latestWeight(history.weights), library);
  const shown = chosen ?? plan[0]?.step_id ?? null;
  const step = shown ? library.find(shown) : null;
  const item = plan.find((p) => p.step_id === shown);
  // Your own workout stays exactly as you built it, so what hurts or is too hard is only pointed out.
  const steps = own ? plan.map((p) => library.find(p.step_id)!) : [];
  const places = sorePlaces(history);
  const sore = steps.flatMap((e) => { const why = places.why(e); return why ? [`${e.title} ${why}.`] : []; });
  const hard = steps.some((e) => tooHard(e, profile));
  const rest = advice?.kind === 'rest';

  return (
    <Screen onBack={goBack}
      footer={plan.length ? <Button title="Start workout" icon="play" onPress={() => void startPlan(title, plan)} /> : undefined}
      top={
        <Hero move={step?.move ?? def?.move ?? 'idle'} tint={def ? focusTint(theme, def.focus) : undefined} label={step ? `Mo showing: ${step.title}` : 'Mo'}>
          {step && item ? <View style={[styles.now, { backgroundColor: theme.card }]}><Text kind="label" numberOfLines={1}>{step.title}, {planText(step, item)}</Text></View> : null}
        </Hero>
      }>
      <Text kind="title" style={{ marginTop: space.xl }}>{title}</Text>
      <Text tone="soft" style={{ marginTop: space.xs, marginBottom: space.l }}>{def?.about ?? advice?.message ?? (body ? 'One session for the areas that had too little in the last seven days.' : null) ?? 'Built by you. The numbers stay as you set them.'}</Text>
      {plan.length ? (
        <>
          <Facts items={[{ label: 'Time', value: String(minutes), unit: 'min' }, { label: 'Exercises', value: String(plan.length) }, kcal ? { label: 'Energy', value: `~${kcal}`, unit: 'kcal' } : { label: 'Effort', value: def?.effort ?? (advice?.kind === 'rest' ? 'Easy' : 'Yours') }]} />
          {sore.length ? <Card tint={theme.errorTint} style={{ marginTop: space.m }}><Text>{sore.join(' ')} Leave that out for now.</Text></Card> : null}
          {hard ? <Card tint={theme.errorTint} style={{ marginTop: space.m }}><Text>You told me a health condition limits your training. Not everything here is right for that, so ask your doctor first.</Text></Card> : null}
          {intensity === 'light' && def?.effort !== 'Easy' && !rest ? <Card tint={theme.hue.sleep.tint} style={{ marginTop: space.m }}><Text kind="strong" style={{ color: theme.hue.sleep.text }}>{own ? 'Take it easier today' : 'Lighter today'}</Text><Text style={{ color: theme.hue.sleep.text }}>{own ? 'You slept badly. Leave out the last set of each exercise.' : 'You slept badly, so I made this a little shorter.'}</Text></Card> : null}
          {intensity === 'strong' && !rest && !profile.medical_flag ? <Card tint={theme.hue.food.tint} style={{ marginTop: space.m }}><Text kind="strong" style={{ color: theme.hue.food.text }}>Good night, good day</Text><Text style={{ color: theme.hue.food.text }}>You slept well. If it feels right, go for a record.</Text></Card> : null}
          <Section title="Exercises"><PlanList plan={plan} history={history} chosen={shown} onChoose={setChosen} /></Section>
          <Text kind="small" tone="soft" style={{ marginTop: space.m }}>Tap an exercise and Mo shows it.{own || def?.focus === 'Yoga' ? '' : ' Targets grow with your records.'}</Text>
        </>
      ) : <Card><Text>{body ? 'Nothing is missing that you should train today.' : advice ? 'There is nothing to train right now.' : own ? 'The exercises of this workout aren’t on this phone. Edit it to choose others.' : 'Everything in this workout needs equipment you don’t have, or loads something that hurts.'}</Text></Card>}
      {left.length ? <Section title="Left out for you" card>{left.map((l, i) => <Row key={l.title} title={l.title} detail={`It ${l.why}`} last={i === left.length - 1} />)}</Section> : null}
      {left.length ? <Button kind="text" title="Change equipment or pain areas" onPress={() => router.push('/profile')} /> : null}
      {advice ? <Button kind="text" style={{ marginTop: space.m }} title="Why this plan?" onPress={() => router.push('/why')} /> : null}
      {own ? <Button kind="quiet" icon="edit" style={{ marginTop: space.xl }} title="Edit workout" onPress={() => router.push(`/workout/edit?id=${own.id}`)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  now: { position: 'absolute', bottom: space.m, maxWidth: '86%', paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: radius.pill },
});
