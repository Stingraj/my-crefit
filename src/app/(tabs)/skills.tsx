import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { useTheme } from '@/design/theme';
import { gutter, line, space } from '@/design/tokens';
import { Button, Row, Screen, Section, tap, Text } from '@/design/ui';
import { stageOf } from '@/domain/evidence';
import { allProgress, ladderName } from '@/domain/today';
import { useHistory } from '@/lib/history';

export default function Skills() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const { library, sets } = history;
  const progress = allProgress(history);
  const practised = new Set(sets.map((s) => s.step_id));
  // Own skills always show. Tricks from the library join them after the first practice.
  const others = library.all.filter((e) => e.skill && !e.ladder && (e.own || practised.has(e.id)));
  return (
    <Screen inTabs title="Skills">
      <Text tone="soft">Skills grow from clean, recorded practice. Open one to see your next step.</Text>
      {library.ladders.filter((l) => l.kind === 'skill').map((ladder) => {
        const step = library.find(ladder.steps[progress[ladder.id].current].id)!;
        const name = ladderName(history, ladder.id);
        const stage = stageOf(step, sets);
        return (
          <Pressable key={ladder.id} accessibilityRole="button" accessibilityLabel={`${name}. Next step: ${step.title}. ${stage}`} onPress={() => { tap(); router.push(`/ladder/${ladder.id}`); }}
            style={({ pressed }) => [styles.skill, { borderBottomColor: theme.ink, opacity: pressed ? 0.7 : 1 }]}>
            <View style={styles.text}>
              <Text kind="title">{name}</Text>
              <Text>{step.title}</Text>
              <Text kind="small" tone="soft">{stage}</Text>
            </View>
            <Athlete move={step.move} height={150} />
          </Pressable>
        );
      })}

      <Section title="More skills">
        {others.length ? others.map((e, i) => <Row key={e.id} title={e.title} detail={e.own ? 'Made by you' : undefined} value={stageOf(e, sets)} last={i === others.length - 1} onPress={() => router.push(`/exercise/${e.id}`)} />)
          : <Text tone="soft">Add any trick you want to learn. You choose what counts as consistent and as mastered.</Text>}
        <Button kind="quiet" style={{ marginTop: space.l }} title="Add a skill" onPress={() => router.push('/exercise/edit?category=skating&skill=1')} />
        <View style={styles.links}>
          <Button kind="text" style={{ flex: 1 }} title="Skate tricks" onPress={() => router.push('/category/skating')} />
          <Button kind="text" style={{ flex: 1 }} title="Spins" onPress={() => router.push('/category/spins')} />
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Every figure stands on its own ground line, which runs off the right edge.
  skill: { flexDirection: 'row', alignItems: 'flex-end', marginRight: -gutter, paddingTop: space.l, borderBottomWidth: line.thick / 2 },
  text: { flex: 1, paddingBottom: space.l },
  links: { flexDirection: 'row' },
});
