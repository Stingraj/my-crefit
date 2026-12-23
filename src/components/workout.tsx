import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { findExercise } from '@/content/exercises';
import type { Step } from '@/content/path';
import type { Focus, WorkoutDef } from '@/content/workouts';
import { getRepo, type PlanItem } from '@/db';
import { useTheme } from '@/design/theme';
import { radius, space, type Theme } from '@/design/tokens';
import { Icon, IconButton, Press, Text } from '@/design/ui';
import { formatAmount } from '@/domain/evidence';
import type { History } from '@/domain/today';
import { buildWorkout, planKcal, recordOf } from '@/domain/workouts';
import { latestWeight } from '@/domain/food';
import { MoPicture } from '@/mo/Mo';

export async function startPlan(title: string, plan: PlanItem[]) {
  const id = await (await getRepo()).startSession(title, plan);
  router.push(`/session/${id}`);
}

/** Every kind of workout has its own background behind Mo. */
export function focusTint(theme: Theme, focus: Focus): string {
  if (focus === 'Cardio') return theme.dark ? '#46360F' : '#FFE9A8';
  if (focus === 'Core') return theme.dark ? '#452226' : '#FFD6D3';
  if (focus === 'Mobility') return theme.dark ? '#1D3A28' : '#CDEFD8';
  return theme.sun;
}

/** "3 × 12 reps on each side" */
export function planText(step: Step, item: PlanItem): string {
  if (step.measure === 'attempts') return `${step.rule.tries} tries, ${step.rule.amount} clean`;
  return `${item.sets > 1 ? `${item.sets} × ` : ''}${formatAmount(step, item.amount)}${step.perSide ? ' each side' : ''}`;
}

export function WorkoutCard({ def, history }: { def: WorkoutDef; history: History }) {
  const theme = useTheme();
  const { plan, minutes } = buildWorkout(def, history);
  const kcal = planKcal(plan, latestWeight(history.weights));
  const facts = plan.length ? `${minutes} min, ${def.effort.toLowerCase()}${kcal ? `, about ${kcal} kcal` : ''}` : 'Needs equipment, or loads what hurts';
  return (
    <Press label={`${def.title}. ${facts}`} onPress={() => router.push(`/workout/${def.id}`)} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} inner={styles.card}>
      <View style={[styles.picture, { backgroundColor: focusTint(theme, def.focus) }]}><MoPicture move={def.move} size={86} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text kind="heading">{def.title}</Text>
        <Text kind="small" tone="soft">{def.about.match(/^.+?[.](?=\s|$)/)?.[0] ?? def.about}</Text>
        <Text kind="label" style={{ marginTop: 2 }}>{facts}</Text>
      </View>
    </Press>
  );
}

/** The exercises of a workout. Tap one and Mo shows it. */
export function PlanList({ plan, history, chosen, onChoose }: { plan: PlanItem[]; history: History; chosen: string | null; onChoose: (id: string) => void }) {
  const theme = useTheme();
  return (
    <View style={{ gap: space.s }}>
      {plan.map((item, i) => {
        const { step } = findExercise(item.step_id)!;
        const record = recordOf(step, history.sets);
        const on = chosen === step.id;
        const best = record ? `Record to beat: ${formatAmount(step, record.amount)}${record.kg ? ` with ${record.kg} kg` : ''}` : 'No record yet';
        return (
          <View key={`${step.id}-${i}`} style={[styles.exercise, { backgroundColor: theme.card, borderColor: on ? theme.accent : theme.track }]}>
            <Press label={`Show ${step.title}. ${planText(step, item)}. ${best}`} state={{ selected: on }} onPress={() => onChoose(step.id)} style={{ flex: 1 }} inner={styles.exerciseMain}>
              <View style={[styles.thumb, { backgroundColor: theme.sun }]}><MoPicture move={step.move} size={56} /></View>
              <View style={{ flex: 1 }}>
                <Text kind="strong">{step.title}</Text>
                <Text kind="label">{planText(step, item)}</Text>
                <Text kind="small" tone="soft">{best}</Text>
              </View>
            </Press>
            <IconButton icon="next" label={`How to do ${step.title.toLowerCase()}`} onPress={() => router.push(`/step/${step.id}`)} />
          </View>
        );
      })}
    </View>
  );
}

/** Up to three numbers side by side. */
export function Facts({ items }: { items: { label: string; value: string; unit?: string }[] }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {items.map((f) => (
        <View key={f.label} accessible accessibilityLabel={`${f.label}: ${f.value} ${f.unit ?? ''}`} style={[styles.fact, { backgroundColor: theme.card, borderColor: theme.track }]}>
          <Text kind="small" tone="soft">{f.label}</Text>
          <Text kind="figure">{f.value}{f.unit ? <Text kind="label" tone="soft"> {f.unit}</Text> : null}</Text>
        </View>
      ))}
    </View>
  );
}

export function PlayButton({ size = 60 }: { size?: number }) {
  const theme = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="play" size={size * 0.46} color={theme.onAccent} filled /></View>;
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.l, padding: space.m },
  picture: { width: 92, height: 92, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  exercise: { flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderRadius: radius.m, paddingRight: space.xs },
  exerciseMain: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.s },
  thumb: { width: 60, height: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fact: { flex: 1, borderWidth: 1, borderRadius: radius.m, paddingVertical: space.m, paddingHorizontal: space.m },
});
