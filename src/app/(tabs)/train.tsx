import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Waiting } from '@/components/State';
import { WorkoutCard } from '@/components/workout';
import { LADDERS, LEVELS } from '@/content/path';
import { WORKOUTS, type Focus } from '@/content/workouts';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Chip, Chips, Icon, Press, Screen, Segments, Text } from '@/design/ui';
import { stageOf } from '@/domain/evidence';
import { allProgress } from '@/domain/today';
import { useHistory } from '@/lib/history';
import { MoPicture } from '@/mo/Mo';

type View_ = 'workouts' | 'levels' | 'skills';
const VIEWS: { value: View_; label: string }[] = [{ value: 'workouts', label: 'Workouts' }, { value: 'levels', label: 'Levels' }, { value: 'skills', label: 'Skills' }];
const FILTERS: (Focus | 'All' | 'Short')[] = ['All', 'Short', 'Strength', 'Cardio', 'Core', 'Mobility'];

export default function Train() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const [view, setView] = useState<View_>('workouts');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  if (!history) return <Waiting error={error} retry={retry} />;
  const progress = allProgress(history);
  const shown = WORKOUTS.filter((w) => filter === 'All' || (filter === 'Short' ? ['quick-10', 'hiit-15', 'morning', 'wind-down', 'desk'].includes(w.id) : w.focus === filter));

  return (
    <Screen inTabs title="Train">
      <Segments options={VIEWS} value={view} onChange={setView} />
      {view === 'workouts' ? (
        <>
          <Press label="Record with GPS. Run, walk, ride or skate" onPress={() => router.push('/record')} face={theme.stage} edge={theme.accentEdge} round={radius.l} style={{ marginTop: space.l }} inner={styles.record}>
            <Icon name="run" size={30} color={theme.accent} width={2.4} />
            <View style={{ flex: 1 }}><Text kind="heading" tone="onStage">Record with GPS</Text><Text kind="label" tone="onStageSoft">Run, walk, ride or skate</Text></View>
            <Icon name="next" size={20} color={theme.onStageSoft} />
          </Press>
          <View style={{ marginTop: space.m }}><Chips>{FILTERS.map((f) => <Chip key={f} label={f} on={f === filter} onPress={() => setFilter(f)} />)}</Chips></View>
          <View style={{ gap: space.m, marginTop: space.m }}>{shown.map((def) => <WorkoutCard key={def.id} def={def} history={history} />)}</View>
          <Text kind="small" tone="soft" style={{ marginTop: space.l }}>Times and targets follow your level, equipment and last night’s sleep. Energy is an estimate from your weight.</Text>
        </>
      ) : (
        <View style={{ gap: space.m, marginTop: space.l }}>
          <Text tone="soft">{view === 'levels' ? 'Seven ladders for your body. Each one goes from foundation to elite, one proven step at a time.' : 'Skills grow from clean, recorded practice. Open one to see your next step.'}</Text>
          {LADDERS.filter((l) => l.kind === (view === 'levels' ? 'body' : 'skill')).map((ladder) => {
            const p = progress[ladder.id];
            const step = ladder.steps[p.current];
            const name = history.profile.skill_names[ladder.id] ?? ladder.title;
            const note = view === 'levels' ? LEVELS[p.current]! : stageOf(step, history.sets);
            return (
              <Press key={ladder.id} label={`${name}, ${step.title}, ${note}`} onPress={() => router.push(`/ladder/${ladder.id}`)} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} inner={styles.ladder}>
                <View style={[styles.picture, { backgroundColor: theme.sun }]}><MoPicture move={step.move} size={78} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text kind="heading">{name}</Text>
                  <Text kind="label">{step.title}</Text>
                  <View style={styles.levels}>{LEVELS.map((l, i) => <View key={l} style={[styles.level, { backgroundColor: i < p.current ? theme.ink : i === p.current ? theme.accent : theme.track }]} />)}</View>
                  <Text kind="small" tone="soft">{note}</Text>
                </View>
              </Press>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  record: { flexDirection: 'row', alignItems: 'center', gap: space.l, padding: space.l },
  ladder: { flexDirection: 'row', alignItems: 'center', gap: space.l, padding: space.m },
  picture: { width: 84, height: 84, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  levels: { flexDirection: 'row', gap: 3, marginVertical: 5 },
  level: { flex: 1, height: 7, borderRadius: 4 },
});
