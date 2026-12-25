import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Repo } from '@/db';
import { Sheet } from '@/design/Sheet';
import { useTheme } from '@/design/theme';
import { radius, space, type Topic } from '@/design/tokens';
import { Badge, Button, Press, Stepper, Text, type IconName } from '@/design/ui';
import { bump } from '@/design/touch';
import { slotAt } from '@/domain/food';
import { logStep, runToday } from '@/domain/runPlan';
import { sorePlaces } from '@/domain/sore';
import { planItem, runItem, type History } from '@/domain/today';
import { targetFor, tooHard } from '@/domain/workouts';
import { keep } from '@/lib/keep';

import { startPlan } from './workout';

type Item = { icon: IconName; topic: Topic; title: string; go: () => void };

/** The plus button: log anything in two taps. */
export function LogSheet({ open, onClose, history }: { open: boolean; onClose: () => void; history: History }) {
  const theme = useTheme();
  const [view, setView] = useState<'menu' | 'weight' | 'water'>('menu');
  const [kg, setKg] = useState<number | null>(null);
  const last = history.weights.at(-1)?.kg ?? 65;
  const close = () => { onClose(); setView('menu'); setKg(null); };
  const leave = (go: () => void) => () => { close(); go(); };
  const run = () => {
    const day = runToday(history);
    const open = day ? history.library.find(logStep(day))! : null;
    const item = open ? { ...planItem(open), amount: targetFor(open, history) } : runItem(history);
    const step = history.library.find(item.step_id)!;
    // The page of the exercise says why it is not a good idea now.
    if (sorePlaces(history).why(step) || tooHard(step, history.profile)) router.push(`/exercise/${step.id}`);
    else void startPlan(step.title, [item]);
  };

  const items: Item[] = [
    { icon: 'food', topic: 'food', title: 'Food', go: leave(() => router.push({ pathname: '/food/add', params: { slot: slotAt(new Date().getHours()) } })) },
    { icon: 'drop', topic: 'water', title: 'Water', go: () => setView('water') },
    { icon: 'moon', topic: 'sleep', title: 'Sleep', go: leave(() => router.push('/sleep')) },
    { icon: 'scale', topic: 'train', title: 'Weight', go: () => setView('weight') },
    { icon: 'run', topic: 'train', title: 'A run', go: leave(run) },
    { icon: 'train', topic: 'train', title: 'Workout', go: leave(() => router.push('/log')) },
  ];

  const log = async (work: (repo: Repo) => Promise<unknown>) => { if (await keep(work, 'log')) { bump('success'); close(); } };

  return (
    <Sheet open={open} onClose={close} title={view === 'water' ? 'How much did you drink?' : view === 'weight' ? 'What do you weigh today?' : 'What do you want to log?'}>
      {view === 'menu' ? (
        <View style={styles.grid}>
          {items.map((item) => (
            <Press key={item.title} label={`Log ${item.title.toLowerCase()}`} onPress={item.go} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} style={styles.cell} inner={styles.item}>
              <Badge icon={item.icon} topic={item.topic} size={48} />
              <Text kind="strong">{item.title}</Text>
            </Press>
          ))}
        </View>
      ) : view === 'water' ? (
        <View style={{ gap: space.s }}>
          {[{ ml: 150, name: 'A cup' }, { ml: 250, name: 'A glass' }, { ml: 500, name: 'A bottle' }].map((w) => (
            <Button key={w.ml} kind="quiet" icon="drop" title={`${w.name}, ${w.ml} ml`} onPress={() => void log((r) => r.addWater(w.ml))} />
          ))}
        </View>
      ) : (
        <View style={{ gap: space.xl }}>
          <Stepper big label="kilograms" unit="kg" value={kg ?? last} step={0.1} min={25} max={300} onChange={setKg} />
          <Button title="Save weight" onPress={() => void log((r) => r.saveWeight(kg ?? last))} />
          <Text kind="small" tone="soft" center>One number a day is kept. It goes up and down by a kilo from water alone.</Text>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m },
  cell: { flexBasis: '30%', flexGrow: 1 },
  item: { alignItems: 'center', gap: space.s, paddingVertical: space.l },
});
