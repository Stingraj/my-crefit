import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Waiting } from '@/components/State';
import { LEVELS, type LadderId } from '@/content/path';
import { useTheme } from '@/design/theme';
import { line, radius, space } from '@/design/tokens';
import { Button, Field, goBack, Screen, tap, Text } from '@/design/ui';
import { stageOf, type StepState } from '@/domain/evidence';
import { allProgress } from '@/domain/today';
import { useHistory } from '@/lib/history';
import { keep } from '@/lib/keep';
import { MoPicture } from '@/mo/Mo';

export default function LadderScreen() {
  const { id } = useLocalSearchParams<{ id: LadderId }>();
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const [renaming, setRenaming] = useState<string | null>(null);
  if (!history) return <Waiting error={error} retry={retry} />;
  const ladder = history.library.ladders.find((l) => l.id === id);
  if (!ladder) return <Screen onBack={goBack} title="Not found"><Text>There is no ladder at this address.</Text></Screen>;
  const progress = allProgress(history)[id];
  const names = history.profile.skill_names;
  const name = names[id] ?? ladder.title;

  const saveName = async () => {
    const next = renaming!.trim();
    const { [id]: _old, ...others } = names;
    if (await keep((r) => r.saveProfile({ skill_names: next && next !== ladder.title ? { ...others, [id]: next } : others }))) setRenaming(null);
  };
  const note = (state: StepState, step: (typeof ladder.steps)[number], days: number) =>
    state === 'done' ? 'Proven by your sessions'
      : state === 'placed' ? 'Below your Body Check level'
        : ladder.kind === 'skill' && state === 'current' ? stageOf(step, history.sets)
          : days ? `${days} of ${step.rule.days} days` : null;

  return (
    <Screen onBack={goBack} title={renaming === null ? name : undefined}>
      {renaming === null ? <Text tone="soft">{ladder.summary}</Text> : (
        <View style={{ gap: space.m }}>
          <Field label="Name of this skill" value={renaming} onChangeText={setRenaming} maxLength={40} autoFocus />
          <Button title="Save name" onPress={() => void saveName()} />
          <Button kind="text" title="Keep the old name" onPress={() => setRenaming(null)} />
        </View>
      )}

      <View style={{ marginTop: space.xl }}>
        {progress.steps.map(({ step, state, days }, i) => {
          const passed = state === 'done' || state === 'placed';
          const text = note(state, step, days.length);
          return (
            <Pressable key={step.id} accessibilityRole="button" accessibilityLabel={`${LEVELS[i]}: ${step.title}. ${state === 'current' ? 'Your current step. ' : ''}${text ?? ''}`} onPress={() => { tap(); router.push(`/exercise/${step.id}`); }}
              style={({ pressed }) => [styles.step, pressed && { opacity: 0.6 }]}>
              <View style={styles.rail}>
                <View style={[styles.wire, { backgroundColor: i === 0 ? 'transparent' : passed || state === 'current' ? theme.ink : theme.track }]} />
                <View style={[styles.node, { borderColor: state === 'current' ? theme.accent : passed ? theme.ink : theme.track, backgroundColor: state === 'done' ? theme.accent : state === 'current' ? theme.card : passed ? theme.ink : theme.background }]} />
                <View style={[styles.wire, { flex: 1, backgroundColor: i === 4 ? 'transparent' : passed ? theme.ink : theme.track }]} />
              </View>
              <View style={[styles.body, state === 'current' && [styles.card, { backgroundColor: theme.card, borderColor: theme.accent }]]}>
                <View style={{ flex: 1 }}>
                <Text kind="small" tone="soft">{LEVELS[i]}</Text>
                <Text kind={state === 'current' ? 'heading' : 'strong'} tone={state === 'ahead' ? 'soft' : 'ink'}>{step.title}</Text>
                {text ? <Text kind="small" tone="soft">{text}</Text> : null}
                </View>
                <View style={[styles.thumb, { backgroundColor: state === 'ahead' ? theme.track : theme.sun }]}><MoPicture move={step.move} size={state === 'current' ? 84 : 52} style={state === 'ahead' ? { opacity: 0.45 } : undefined} /></View>
              </View>
            </Pressable>
          );
        })}
      </View>
      {ladder.kind === 'skill' && renaming === null ? <Button kind="text" title="Rename this skill" onPress={() => setRenaming(name)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: space.l },
  rail: { width: 22, alignItems: 'center' },
  wire: { width: line.thick, height: 24 },
  node: { width: 22, height: 22, borderRadius: 11, borderWidth: 5 },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m },
  card: { borderWidth: 2, borderRadius: radius.l, padding: space.m, marginVertical: space.s },
  thumb: { borderRadius: radius.m, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
