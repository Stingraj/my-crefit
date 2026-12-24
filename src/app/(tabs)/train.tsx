import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { CATEGORIES } from '@/content/library';
import { useRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Row, Screen, Section, tap, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { runToday } from '@/domain/runPlan';
import { planLine } from '@/domain/runText';
import { useHistory } from '@/lib/history';

export default function Train() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const { data: workouts } = useRepo((repo) => repo.workouts());
  if (!history) return <Waiting error={error} retry={retry} />;
  const { library, sets, today } = history;
  const plan = runToday(history);
  const lastDay = new Map<string, string>();
  for (const set of sets) { const e = library.find(set.step_id); if (e && (lastDay.get(e.category) ?? '') < set.day) lastDay.set(e.category, set.day); }

  return (
    <Screen inTabs title="Train">
      <View style={styles.grid}>
        {CATEGORIES.map((c) => {
          const last = lastDay.get(c.id);
          return (
            <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${c.title}. ${last ? `Last trained ${describeDay(last, today)}` : 'Not trained yet'}`} onPress={() => { tap(); router.push(`/category/${c.id}`); }}
              style={({ pressed }) => [styles.tile, pressed && { opacity: 0.6 }]}>
              <View style={[styles.stage, { borderBottomColor: theme.ink }]}><Athlete move={c.move} height={96} still /></View>
              <Text kind="strong" style={{ marginTop: space.xs }}>{c.title}</Text>
              <Text kind="small" tone="soft">{last ? describeDay(last, today).replace(/^./, (x) => x.toUpperCase()) : 'Not trained yet'}</Text>
            </Pressable>
          );
        })}
      </View>

      <Section title="Running">
        <Row title={plan ? planLine(plan.plan, plan.state) : 'Running plan'} detail={plan ? 'Your week, goal, challenges, badges and shoes' : 'First 5 km, 10 km or half marathon, on the days you choose'} last onPress={() => router.push('/running')} />
      </Section>

      <Section title="Your workouts">
        {workouts?.length ? workouts.map((w, i) => <Row key={w.id} title={w.title} detail={w.plan.map((p) => library.find(p.step_id)?.title).filter(Boolean).join(', ')} last={i === workouts.length - 1} onPress={() => router.push(`/workout/${w.id}`)} />)
          : <Text tone="soft">Put your favourite exercises together once, and start them with one tap.</Text>}
        <Button kind="quiet" style={{ marginTop: space.l }} title="Build a workout" onPress={() => router.push('/workout/edit')} />
        <Button kind="text" title="Log a past workout" onPress={() => router.push('/log')} />
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Eight figures on their own ground lines instead of eight boxes.
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.xl, marginTop: space.s },
  tile: { flexBasis: '40%', flexGrow: 1 },
  stage: { height: 104, alignItems: 'center', justifyContent: 'flex-end', borderBottomWidth: line.thick / 2 },
});
