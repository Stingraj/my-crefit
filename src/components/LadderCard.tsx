import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { LEVELS, type Ladder } from '@/content/path';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Press, Text } from '@/design/ui';
import { stageOf } from '@/domain/evidence';
import { allProgress, ladderName, type History } from '@/domain/today';

import { Thumb } from './Hero';

/** One ladder: where you are on it, and the step you work on. */
export function LadderCard({ ladder, history }: { ladder: Ladder; history: History }) {
  const theme = useTheme();
  const { current } = allProgress(history)[ladder.id];
  const step = history.library.find(ladder.steps[current].id)!;
  const name = ladderName(history, ladder.id);
  const note = ladder.kind === 'body' ? LEVELS[current]! : stageOf(step, history.sets);
  return (
    <Press label={`${name}, ${step.title}, ${note}`} onPress={() => router.push(`/ladder/${ladder.id}`)} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} inner={styles.card}>
      <Thumb move={step.move} size={84} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text kind="heading">{name}</Text>
        <Text kind="label">{step.title}</Text>
        <View style={styles.levels}>{LEVELS.map((l, i) => <View key={l} style={[styles.level, { backgroundColor: i < current ? theme.ink : i === current ? theme.accent : theme.track }]} />)}</View>
        <Text kind="small" tone="soft">{note}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.l, padding: space.m },
  levels: { flexDirection: 'row', gap: 3, marginVertical: 5 },
  level: { flex: 1, height: 7, borderRadius: 4 },
});
