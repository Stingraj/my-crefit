import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MoveName } from '@/athlete/moves';
import { Waiting } from '@/components/State';
import { RunCard } from '@/components/RunCard';
import { WeekLine } from '@/components/WeekLine';
import type { LadderId } from '@/content/path';
import { getRepo, useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Icon, IconButton, Screen, Stroke, Text } from '@/design/ui';
import type { Workout } from '@/content/runPlans';
import { weekOf, weekStreak } from '@/domain/dates';
import { logStep, runToday } from '@/domain/runPlan';
import { todayCard } from '@/domain/runText';
import { allProgress, decide, planItem, trainedDays } from '@/domain/today';
import { formatAmount } from '@/domain/evidence';
import { useHistory } from '@/lib/history';

function greeting(name: string) {
  const hour = new Date().getHours();
  const part = hour < 4 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${name}`;
}

export default function Today() {
  const { data: history, error, retry } = useHistory();
  const { data: open } = useRepo((repo) => repo.openSession(), history?.today);
  const { data: water } = useRepo((repo) => repo.water(history?.today ?? ''), history?.today);
  if (!history) return <Waiting error={error} retry={retry} />;

  const { profile, today, library } = history;
  const advice = decide(history);
  const days = trainedDays(history.sets);
  const week = weekOf(today).filter((d) => days.includes(d)).length;
  const streak = weekStreak(days, today, profile.days_per_week);
  const first = advice.plan[0] && library.find(advice.plan[0].step_id);
  const move: MoveName = advice.kind === 'done' ? 'celebrate' : first ? first.move : 'stand';

  const start = async (title: string, plan = advice.plan) => {
    const id = await (await getRepo()).startSession(title, plan);
    router.push(`/session/${id}`);
  };
  const card = todayCard(history);
  // On a day with a run, the run is the main thing on this screen.
  const runFirst = !!card?.action?.main && !open;
  const startRun = (w: Workout) => void start(w.title, [{ step_id: w.step_id, sets: w.sets, amount: w.amount, rest: w.rest, note: w.how }]);
  const logRun = () => {
    const day = runToday(history);
    if (!day) { practise('engine'); return; }
    const step = library.find(logStep(day))!;
    void start(step.title, [planItem(step)]);
  };
  const practise = (id: LadderId) => {
    const progress = allProgress(history)[id];
    const step = library.find(progress.ladder.steps[progress.current].id)!;
    void start(step.title, [planItem(step)]);
  };

  return (
    <Screen inTabs>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text kind="title">{greeting(profile.name)}</Text>
          <Text tone="soft">{week} of {profile.days_per_week} training days this week{streak > 1 ? `, ${streak} weeks in a row` : ''}</Text>
        </View>
        <IconButton icon="person" label="Profile and settings" filled onPress={() => router.push('/profile')} />
      </View>

      {runFirst ? <RunCard history={history} card={card} open={!!open} onStart={startRun} /> : null}

      <Pressable accessibilityRole="button" accessibilityLabel="Ask the coach why" onPress={() => router.push('/coach')}>
        <WeekLine today={today} trained={days} move={move} />
        <View style={styles.advice}>
          <Text kind="heading" style={{ flex: 1 }}>{advice.message}</Text>
          <Icon name="next" size={20} />
        </View>
      </Pressable>

      {advice.plan.length ? (
        <View style={styles.plan}>
          {advice.plan.map((item) => {
            const step = library.find(item.step_id)!;
            return (
              <View key={item.step_id} style={styles.planRow}>
                <Text>{step.title}</Text>
                <Text tone="soft">{step.measure === 'attempts' ? `${step.rule.tries} tries` : `${item.sets > 1 ? `${item.sets} × ` : ''}${formatAmount(step, item.amount)}`}</Text>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={{ marginTop: space.l, gap: space.xs }}>
        {open ? <Button title="Continue your session" onPress={() => router.push(`/session/${open.id}`)} />
          : advice.kind === 'check' ? <Button kind={runFirst ? 'quiet' : 'primary'} title="Start the Body Check" onPress={() => router.push('/body-check')} />
            : advice.plan.length ? <Button kind={runFirst ? 'quiet' : 'primary'} title={`Start session, about ${advice.minutes} minutes`} onPress={() => void start(advice.title)} /> : null}
        <View style={styles.quick}>
          <Button kind="quiet" style={{ flex: 1 }} title="Log a run" onPress={logRun} />
          {profile.equipment.includes('skateboard') ? <Button kind="quiet" style={{ flex: 1 }} title="Log a skate" onPress={() => practise('skateboard')} /> : null}
        </View>
      </View>

      {runFirst ? null : <RunCard history={history} card={card} open={!!open} onStart={startRun} />}

      <View style={styles.water}>
        <View style={{ flex: 1, gap: space.s }}>
          <Text kind="label">Water: {Number(((water ?? 0) / 1000).toFixed(2))} of {profile.water_target_ml / 1000} litres</Text>
          <Stroke value={(water ?? 0) / profile.water_target_ml} label="Water today" />
        </View>
        <IconButton icon="plus" label="Add 250 millilitres of water" filled onPress={() => void getRepo().then((r) => r.addWater(250))} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', gap: space.m, alignItems: 'flex-start' },
  advice: { flexDirection: 'row', alignItems: 'center', gap: space.m, marginTop: space.m },
  plan: { marginTop: space.m, gap: space.xs },
  planRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.m },
  quick: { flexDirection: 'row', gap: space.s, marginTop: space.xs },
  water: { flexDirection: 'row', alignItems: 'center', gap: space.l, marginTop: space.xl },
});
