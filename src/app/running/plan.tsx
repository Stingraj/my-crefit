import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { WeekdayPicker } from '@/components/WeekdayPicker';
import { RACES, type RaceId } from '@/content/runPlans';
import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Card, Choice, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { addDays, weekOf, type Day } from '@/domain/dates';
import { currentPlan, firstDay, pausedBy, placeWeek, planReady, planState, usualDays, withDays, type RunPlan } from '@/domain/runPlan';
import { comingDay, daysProblem, shortDate, weekday, workoutText } from '@/domain/runText';
import { runsOf } from '@/domain/running';
import type { History } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

export default function PlanScreen() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  return <Form history={history} />;
}

function Form({ history }: { history: History }) {
  const { profile, today } = history;
  const theme = useTheme();
  const runs = runsOf(history.sets, history.library);
  const [old] = useState<RunPlan | null>(() => { const p = currentPlan(history.running.plans); return p && planState(p, runs, today).status !== 'finished' ? p : null; });
  const [race, setRace] = useState<RaceId>(old?.race ?? '5k');
  const [chosen, setChosen] = useState(() => { const s = old?.schedule.at(-1) ?? usualDays('5k', profile.days_per_week); return { days: s.days, long: s.long }; });
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm({ race, chosen });

  const { days, long } = chosen;
  const problem = daysProblem(race, days);
  const same = old?.race === race;
  const paused = pausedBy(history);
  // A plan that already runs brings itself down after a break. Only a new one needs a run to begin from.
  const ready = same ? { problem: null, note: null } : planReady(race, history);
  const pickRace = (id: RaceId) => { setRace(id); if (days.length < RACES[id].minDays) setChosen(usualDays(id, profile.days_per_week)); };
  const toggle = (d: number) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => a - b);
    setChosen({ days: next, long: next.includes(long) ? long : next.at(-1) ?? long });
  };
  const from = firstDay(runs, today);
  const ran = runs.some((r) => r.day === today);
  const plan: RunPlan = same ? { ...old, schedule: withDays(old, today, days, long, ran) } : { id: 'new', race, started_on: from, schedule: [{ from, days, long }], ended_on: null };
  const later = plan.schedule.at(-1)!.from > today && plan.schedule.length > 1;
  const preview = problem || ready.problem ? null : planState(plan, runs, today);
  const monday: Day = weekOf(today)[0]!;

  const act = async (work: () => Promise<unknown>) => {
    setState('saving');
    try { await work(); goBack(); } catch { setState('failed'); }
  };
  const save = async () => {
    if (old && !same && !await confirm(`Switch to ${RACES[race].title}?`, `${RACES[old.race].title} ends here and the new plan starts at week 1. Your runs stay saved.`, 'Switch')) return;
    const repo = await getRepo();
    await act(() => (same ? repo.changeRunDays(old.id, days, long, ran) : repo.startRunPlan(race, days, long, from)));
  };
  const end = async () => {
    if (await confirm('End this plan?', 'Your runs, badges and goals stay. You can start a plan again at any time, from week 1.', 'End plan')) await act(async () => (await getRepo()).endRunPlan());
  };

  return (
    <Screen onBack={back} title={old ? 'Change your plan' : 'Choose a plan'}
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The plan wasn’t saved. Try again.</Text> : null}
          <Button title={same ? 'Save running days' : 'Start this plan'} disabled={!!problem || !!ready.problem} busy={state === 'saving'} onPress={() => void save()} />
        </>
      }>
      <Choice options={Object.values(RACES).map((r) => ({ value: r.id, label: r.title, detail: `${r.weeks.length} weeks. ${r.start}` }))} selected={[race]} onToggle={pickRace} />
      {ready.problem ? (
        <Card tint={theme.errorTint} style={{ marginTop: space.l }}>
          <Text accessibilityLiveRegion="polite">{ready.problem}</Text>
          <Button kind="quiet" style={{ marginTop: space.m }} title="Add a run you already did" onPress={() => router.push('/log')} />
        </Card>
      ) : null}
      {ready.note ? <Text style={{ marginTop: space.l }}>{ready.note}</Text> : null}

      <Section title="On which days do you run?">
        <WeekdayPicker selected={days} onToggle={toggle} />
        {problem ? <Text tone="error" style={{ marginTop: space.m }} accessibilityLiveRegion="polite">{problem}</Text>
          : <Text tone="soft" style={{ marginTop: space.m }}>{days.length > profile.days_per_week ? `Your profile says ${profile.days_per_week} training days a week. This plan alone uses ${days.length}.` : days.length === profile.days_per_week ? 'That fills all the training days in your profile, so the coach leaves strength training out.' : `That leaves ${profile.days_per_week - days.length} of your ${profile.days_per_week} training days for strength.`}</Text>}
      </Section>

      {days.length > 1 ? (
        <Section title="Which one is the long run?">
          <WeekdayPicker among={days} selected={[long]} onToggle={(d) => setChosen({ days, long: d })} />
        </Section>
      ) : null}

      {preview ? (
        <Section title={same ? 'This week' : preview.builds ? 'Your first full week, a build-up week' : 'Your first full week'}>
          <Card style={{ paddingVertical: space.xs }}>{(same ? preview.runs.map((r) => ({ name: weekday(r.day), workout: r.workout })) : placeWeek(preview.asks, days, long).map((r) => ({ name: weekday(addDays(monday, r.weekday)), workout: r.workout })))
            .map(({ name, workout }, i, all) => <Row key={name} title={name} detail={`${workoutText(workout)}. ${workout.how}`} last={i === all.length - 1} />)}</Card>
          <Text style={{ marginTop: space.m }}>{same ? (later ? 'The days you chose begin next Monday. ' : '') : `Your first run is ${comingDay(preview.runs[0]!.day, today)}. `}With every week done, you finish on {shortDate(preview.finish)}.</Text>
          {preview.builds ? <Text style={{ marginTop: space.s }}>{preview.builds === 1 ? 'One build-up week comes' : `${preview.builds} build-up weeks come`} before week 1, so that no long run is a big jump from your latest runs.</Text> : null}
          {paused ? <Text style={{ marginTop: space.s }}>{paused.text} The plan stays paused until that has changed.</Text> : null}
        </Section>
      ) : null}
      <View style={{ marginTop: space.xl }}>
        <Text kind="small" tone="soft">A missed run is never doubled up. If you miss most of a week or its long run, that week comes again. After a break the plan starts lower. Stop if you feel chest pain, dizziness or sharp pain, and see a doctor.</Text>
        {old ? <Button kind="danger" style={{ marginTop: space.m }} title="End this plan" onPress={() => void end()} /> : null}
      </View>
    </Screen>
  );
}
