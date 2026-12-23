import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { LADDERS } from '@/content/path';
import { useTheme } from '@/design/theme';
import { gutter, line, space } from '@/design/tokens';
import { Screen, tap, Text } from '@/design/ui';
import { stageOf } from '@/domain/evidence';
import { allProgress } from '@/domain/today';
import { useHistory } from '@/lib/history';

export default function Skills() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const progress = allProgress(history);
  return (
    <Screen inTabs title="Skills">
      <Text tone="soft">Skills grow from clean, recorded practice. Open one to see your next step.</Text>
      {LADDERS.filter((l) => l.kind === 'skill').map((ladder) => {
        const p = progress[ladder.id];
        const step = ladder.steps[p.current];
        const name = history.profile.skill_names[ladder.id] ?? ladder.title;
        const stage = stageOf(step, history.sets);
        return (
          <Pressable key={ladder.id} accessibilityRole="button" accessibilityLabel={`${name}. Next step: ${step.title}. ${stage}`} onPress={() => { tap(); router.push(`/ladder/${ladder.id}`); }}
            style={({ pressed }) => [styles.skill, { borderBottomColor: theme.ink, opacity: pressed ? 0.7 : 1 }]}>
            <View style={styles.text}>
              <Text kind="title">{name}</Text>
              <Text>{step.title}</Text>
              <Text kind="small" tone="soft">{stage}</Text>
            </View>
            <Athlete move={step.move} height={170} />
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Every figure stands on its own ground line, which runs off the right edge.
  skill: { flexDirection: 'row', alignItems: 'flex-end', marginRight: -gutter, paddingTop: space.l, borderBottomWidth: line.thick / 2 },
  text: { flex: 1, paddingBottom: space.l },
});
