import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Chart } from '@/components/Chart';
import { LevelLines } from '@/components/LevelLines';
import { Waiting } from '@/components/State';
import { Facts } from '@/components/workout';
import { findExercise } from '@/content/exercises';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, Chip, Chips, Icon, Row, Screen, Section, Segments, Text } from '@/design/ui';
import { currentLevels, weakLinks } from '@/domain/bodyCheck';
import { series, type Metric, type Range } from '@/domain/charts';
import { dayLabel, weekStreak } from '@/domain/dates';
import { formatAmount } from '@/domain/evidence';
import { latestWeight, targetOf } from '@/domain/food';
import { allProgress, sessionMinutes, trainedDays } from '@/domain/today';
import { recordOf } from '@/domain/workouts';
import { useHistory } from '@/lib/history';
import { MoPicture } from '@/mo/Mo';

const PAGE = 10;
const RANGES: { value: Range; label: string }[] = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }];
const METRICS: { value: Metric; label: string; unit: string }[] = [
  { value: 'training', label: 'Training', unit: 'min' }, { value: 'sleep', label: 'Sleep', unit: 'hours' }, { value: 'energy', label: 'Energy eaten', unit: 'kcal' },
  { value: 'protein', label: 'Protein', unit: 'g' }, { value: 'water', label: 'Water', unit: 'litres' }, { value: 'weight', label: 'Weight', unit: 'kg' },
];
const SPAN: Record<Range, string> = { week: 'this week', month: 'in the last 30 days', year: 'in the last 12 months' };

export default function Progress() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const [range, setRange] = useState<Range>('week');
  const [metric, setMetric] = useState<Metric>('training');
  const [shown, setShown] = useState(PAGE);
  if (!history) return <Waiting error={error} retry={retry} />;
  const { sessions, sets, checks, profile, today } = history;
  const check = checks[0];
  const days = trainedDays(sets);
  const minutes = sessions.reduce((n, s) => n + sessionMinutes(s, sets), 0);
  const streak = weekStreak(days, today, profile.days_per_week);
  const levels = check ? currentLevels(check.results, allProgress(history)) : [];
  const records = [...new Set(sets.map((s) => s.step_id))].flatMap((id) => {
    const step = findExercise(id)?.step;
    const best = step && recordOf(step, sets);
    return step && best ? [{ step, best }] : [];
  }).sort((a, b) => (a.best.day < b.best.day ? 1 : -1));

  const points = series(metric, history, range);
  const known = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const sum = known.reduce((a, b) => a + b, 0);
  const total = metric === 'training', last = metric === 'weight';
  const summary = !known.length || (total && !sum) ? null : total ? sum : last ? known.at(-1)! : Math.round((sum / known.length) * 10) / 10;
  const target = targetOf(profile, latestWeight(history.weights), today);
  const goal = metric === 'sleep' ? profile.sleep_goal_min / 60 : metric === 'water' ? profile.water_target_ml / 1000 : metric === 'energy' ? target?.kcal : metric === 'protein' ? target?.protein : null;
  const color = metric === 'training' ? theme.accent : metric === 'sleep' ? theme.hue.sleep.main : metric === 'water' ? theme.hue.water.main : metric === 'weight' ? theme.accent : theme.hue.food.main;

  return (
    <Screen inTabs title="Progress">
      <Segments options={RANGES} value={range} onChange={setRange} />
      <View style={{ marginVertical: space.m }}><Chips>{METRICS.map((m) => <Chip key={m.value} label={m.label} on={m.value === metric} onPress={() => setMetric(m.value)} />)}</Chips></View>
      <Card><Chart key={`${metric}${range}`} points={points} kind={last ? 'line' : 'bar'} color={color} unit={METRICS.find((m) => m.value === metric)!.unit} goal={goal} summary={summary} summaryLabel={`${METRICS.find((m) => m.value === metric)!.label}: ${total ? 'total' : last ? 'latest' : 'average of logged days'} ${SPAN[range]}`} /></Card>
      <View style={{ marginTop: space.m }}><Facts items={[{ label: 'Sessions', value: String(sessions.length) }, { label: 'In total', value: minutes < 60 ? String(minutes) : (minutes / 60).toFixed(1), unit: minutes < 60 ? 'min' : 'hours' }, { label: 'Streak', value: String(streak), unit: streak === 1 ? 'week' : 'weeks' }]} /></View>

      <Section title="Levels">
        {check ? (
          <Card>
            <LevelLines placements={levels} weak={weakLinks(levels)} />
            <View style={{ marginTop: space.s }}><Row title="Last Body Check" value={dayLabel(check.day, today)} last onPress={() => router.push(`/body-check/${check.id}`)} /></View>
            <Button kind="quiet" title="Repeat the Body Check" onPress={() => router.push('/body-check')} />
          </Card>
        ) : (
          <Card style={{ alignItems: 'center', gap: space.m }}>
            <MoPicture move="overheadSquat" size={140} />
            <Text tone="soft" center>The Body Check finds your level in eight areas. Records and sessions follow as you train.</Text>
            <Button style={{ alignSelf: 'stretch' }} title="Start the Body Check" onPress={() => router.push('/body-check')} />
          </Card>
        )}
      </Section>

      {records.length ? (
        <Section title="Your records" card>
          {records.map(({ step, best }, i) => (
            <Row key={step.id} title={step.title} detail={dayLabel(best.day, today)} value={`${formatAmount(step, best.amount)}${best.kg ? `, ${best.kg} kg` : ''}`} last={i === records.length - 1} onPress={() => router.push(`/step/${step.id}`)}
              left={<View style={{ width: 44, height: 44, borderRadius: radius.s, backgroundColor: i === 0 ? theme.hue.train.tint : theme.sun, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{i === 0 ? <Icon name="trophy" size={24} color={theme.hue.train.text} /> : <MoPicture move={step.move} size={42} />}</View>} />
          ))}
        </Section>
      ) : null}

      <Section title="Body and sleep" card>
        <Row title="Weight" value={history.weights.length ? `${history.weights.at(-1)!.kg} kg` : 'Not logged'} onPress={() => router.push('/profile/weight')} />
        <Row title="Sleep" value={history.nights[0] ? dayLabel(history.nights[0].day, today) : 'Not logged'} last onPress={() => router.push('/sleep')} />
      </Section>

      {sessions.length ? (
        <Section title="Sessions" card>
          {sessions.slice(0, shown).map((s, i, list) => {
            const count = sets.filter((x) => x.session_id === s.id).length;
            return <Row key={s.id} title={s.title} detail={dayLabel(s.day, today)} value={`${count} ${count === 1 ? 'set' : 'sets'}`} last={i === list.length - 1} onPress={() => router.push(`/session/${s.id}`)} />;
          })}
          {sessions.length > shown ? <Button kind="text" title="Show older sessions" onPress={() => setShown(shown + PAGE)} /> : null}
        </Section>
      ) : null}
    </Screen>
  );
}
