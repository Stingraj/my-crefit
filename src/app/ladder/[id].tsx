import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { LEVELS, type LadderId } from '@/content/path';
import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Field, goBack, Screen, tap, Text } from '@/design/ui';
import { stageOf, type StepState } from '@/domain/evidence';
import { allProgress } from '@/domain/today';
import { useHistory } from '@/lib/history';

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
    await (await getRepo()).saveProfile({ skill_names: next && next !== ladder.title ? { ...others, [id]: next } : others });
    setRenaming(null);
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
                <View style={[styles.node, { borderColor: passed || state === 'current' ? theme.ink : theme.track, backgroundColor: state === 'done' ? theme.accent : state === 'current' ? theme.background : passed ? theme.ink : theme.background }]} />
                <View style={[styles.wire, { flex: 1, backgroundColor: i === 4 ? 'transparent' : passed ? theme.ink : theme.track }]} />
              </View>
              <View style={[styles.body, state === 'current' && { minHeight: 104 }]}>
                <Text kind="small" tone="soft">{LEVELS[i]}</Text>
                <Text kind={state === 'current' ? 'heading' : 'strong'} tone={state === 'ahead' ? 'soft' : 'ink'}>{step.title}</Text>
                {text ? <Text kind="small" tone="soft">{text}</Text> : null}
              </View>
              {state === 'current' ? <Athlete move={step.move} height={130} /> : null}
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
  wire: { width: line.thick, height: 18 },
  node: { width: 22, height: 22, borderRadius: 11, borderWidth: 5 },
  body: { flex: 1, paddingTop: 6, paddingBottom: space.xl },
});
