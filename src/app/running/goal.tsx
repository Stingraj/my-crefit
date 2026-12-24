import { useState } from 'react';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Screen, Stepper, Text } from '@/design/ui';
import { addDays, weekOf } from '@/domain/dates';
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
  const runs = runsOf(history.sets, history.library);
  const suggested = suggestGoal(planned, runs, today);
  const lately = runs.some((r) => r.metres > 0 && r.day >= addDays(weekOf(today)[0]!, -28) && r.day < weekOf(today)[0]!);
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
      <Text tone="soft">{planned ? `Your plan asks for about ${formatKm(suggested)} this week, and that changes from week to week.` : lately ? `Suggestion: ${formatKm(suggested)}, the weekly average of your last four weeks.` : `Suggestion: ${formatKm(suggested)}, a gentle start. There are no runs from the last four weeks.`}</Text>
      {metres !== suggested ? <Button kind="quiet" style={{ marginTop: space.m }} title={`Use ${formatKm(suggested)}`} onPress={() => setMetres(suggested)} /> : null}
      {goal ? <Button kind="danger" style={{ marginTop: space.s }} title="Remove the goal" onPress={() => void save(0)} /> : null}
    </Screen>
  );
}
