import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExercisePicker } from '@/components/ExercisePicker';
import { Thumb } from '@/components/Hero';
import { NumberField } from '@/components/NumberField';
import { Waiting } from '@/components/State';
import type { Library } from '@/content/library';
import { getRepo, useRepo, type PlanItem, type Workout } from '@/db';
import { space } from '@/design/tokens';
import { Button, Card, Field, goBack, IconButton, Screen, Text } from '@/design/ui';
import { planItem } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useLeaveForm } from '@/lib/leave';
import { readLibrary } from '@/lib/history';
import { keep } from '@/lib/keep';

export default function EditWorkout() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, retry } = useRepo(async (repo) => ({ workout: (await repo.workouts()).find((w) => w.id === id) ?? null, library: await readLibrary(repo) }), id ?? 'new');
  if (!data) return <Waiting error={error} retry={retry} />;
  if (id && !data.workout) return <Screen onBack={goBack} title="Not found"><Text>This workout was deleted.</Text></Screen>;
  return <Editor workout={data.workout} library={data.library} />;
}

function Editor({ workout, library }: { workout: Workout | null; library: Library }) {
  const [title, setTitle] = useState(workout?.title ?? '');
  const [plan, setPlan] = useState<PlanItem[]>(() => (workout?.plan ?? []).filter((p) => library.find(p.step_id)));
  const [picking, setPicking] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm({ title, plan });

  if (picking) return <ExercisePicker library={library} title="Add an exercise" hide={plan.map((p) => p.step_id)} onClose={() => setPicking(false)} onPick={(e) => { setPlan([...plan, planItem(e)]); setPicking(false); }} />;

  const change = (i: number, values: Partial<PlanItem>) => setPlan(plan.map((p, n) => (n === i ? { ...p, ...values } : p)));
  const move = (i: number) => setPlan(plan.map((p, n) => (n === i - 1 ? plan[i]! : n === i ? plan[i - 1]! : p)));
  const save = async () => {
    setState('saving');
    try {
      const saved = await (await getRepo()).saveWorkout(workout?.id ?? null, { title: title.trim(), plan: plan.map((p) => ({ ...p, sets: Math.max(1, p.sets), amount: Math.max(1, p.amount) })) });
      if (workout) goBack();
      else router.replace(`/workout/${saved}`);
    } catch { setState('failed'); }
  };
  const remove = async () => {
    if (!await confirm(`Delete ${workout!.title}?`, 'Sessions you already did with it stay in your history.', 'Delete')) return;
    if (await keep((r) => r.deleteWorkout(workout!.id))) router.dismissTo({ pathname: '/train', params: { view: 'workouts' } });
  };

  return (
    <Screen onBack={back} title={workout ? 'Edit workout' : 'Build a workout'}
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The workout wasn’t saved. Try again.</Text> : null}
          <Button title="Save workout" disabled={!title.trim() || !plan.length} busy={state === 'saving'} onPress={() => void save()} />
        </>
      }>
      <View style={{ marginTop: space.s }}><Field label="Name" value={title} onChangeText={setTitle} maxLength={60} placeholder="Morning strength" /></View>
      <View style={{ marginTop: space.l, gap: space.m }}>
        {plan.map((item, i) => {
          const e = library.find(item.step_id)!;
          const big = e.measure === 'hold' ? e.rule.amount >= 600 : e.measure === 'distance' && e.rule.amount >= 1000;
          const size = !big ? 1 : e.measure === 'hold' ? 60 : 1000;
          const unit = e.measure === 'reps' ? 'reps' : e.measure === 'hold' ? (big ? 'minutes' : 'seconds') : big ? 'km' : 'metres';
          return (
            <Card key={item.step_id} style={{ gap: space.m }}>
              <View style={styles.head}>
                <Thumb move={e.move} />
                <Text kind="heading" style={{ flex: 1 }}>{e.title}</Text>
                {i > 0 ? <IconButton icon="up" label={`Move ${e.title} up`} onPress={() => move(i)} /> : null}
                <IconButton icon="close" label={`Remove ${e.title}`} onPress={() => setPlan(plan.filter((_, n) => n !== i))} />
              </View>
              {e.measure === 'attempts' ? <Text tone="soft">{e.rule.tries} tries, clean or missed</Text> : (
                <View style={styles.fields}>
                  <NumberField whole label={`${e.title}, sets`} unit={item.sets === 1 ? 'set of' : 'sets of'} value={item.sets} max={50} onChange={(sets) => change(i, { sets })} />
                  <NumberField whole={!big} label={`${e.title}, ${unit}`} unit={unit + (e.perSide ? ' each side' : '')} value={Math.round((item.amount / size) * 100) / 100} max={big ? 1000 : 9999} onChange={(n) => change(i, { amount: Math.round(n * size) })} />
                  {item.sets > 1 || item.rest ? <NumberField whole label={`${e.title}, rest`} unit="seconds rest" value={item.rest} max={1800} onChange={(rest) => change(i, { rest })} /> : null}
                </View>
              )}
            </Card>
          );
        })}
      </View>
      {plan.length ? null : <Text tone="soft">Add the exercises in the order you want to do them.</Text>}
      <Button kind="quiet" icon="plus" style={{ marginTop: space.l }} title="Add an exercise" onPress={() => setPicking(true)} />
      {workout ? <Button kind="danger" style={{ marginTop: space.s }} title="Delete workout" onPress={() => void remove()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m },
});
