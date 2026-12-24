import { useState } from 'react';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Screen, Stepper, Text } from '@/design/ui';
import { runToday } from '@/domain/runPlan';
import { formatKm, goalOn, runsOf, suggestGoal } from '@/domain/running';
import type { History } from '@/domain/today';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

export default function GoalScreen() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  return <Form history={history} />;
}

function Form({ history }: { history: History }) {
  const { today, running } = history;
  const day = runToday(history);
  const planned = day && day.state.status !== 'finished' ? day.state.runs : null;
  const suggested = suggestGoal(planned, runsOf(history.sets, history.library), today);
  const goal = goalOn(running.goals, today);
  const [metres, setMetres] = useState(goal ?? suggested);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm(metres);
  const save = async (value: number) => {
    setState('saving');
    try { await (await getRepo()).saveWeeklyGoal(value); goBack(); } catch { setState('failed'); }
  };

  return (
    <Screen onBack={back} title="Weekly distance goal"
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The goal wasn’t saved. Try again.</Text> : null}
          <Button title="Save goal" disabled={metres <= 0} busy={state === 'saving'} onPress={() => void save(metres)} />
        </>
      }>
      <Text>How far do you want to run from Monday to Sunday? The goal counts from this week on.</Text>
      <View style={{ marginVertical: space.xxl }}><Stepper big label="kilometres" unit="kilometres a week" value={metres / 1000} max={300} onChange={(km) => setMetres(Math.round(km * 1000))} /></View>
      <Text tone="soft">{planned ? `Your plan asks for about ${formatKm(suggested)} this week, and that changes from week to week.` : `Suggestion: ${formatKm(suggested)}, from what you ran in the last four weeks.`}</Text>
      {metres !== suggested ? <Button kind="quiet" style={{ marginTop: space.m }} title={`Use ${formatKm(suggested)}`} onPress={() => setMetres(suggested)} /> : null}
      {goal ? <Button kind="danger" style={{ marginTop: space.s }} title="Remove the goal" onPress={() => void save(0)} /> : null}
    </Screen>
  );
}
