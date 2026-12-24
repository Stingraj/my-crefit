import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chart } from '@/components/Chart';
import { Thumb } from '@/components/Hero';
import { LevelLines } from '@/components/LevelLines';
import { Waiting } from '@/components/State';
import { Facts } from '@/components/workout';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Badge, Button, Card, Chip, Chips, Icon, IconButton, Row, Screen, Section, Segments, Text } from '@/design/ui';
import { achievements, earnedOnly, nextUp, soFar } from '@/domain/achievements';
import { currentLevels, latestResults, weakLinks } from '@/domain/bodyCheck';
import { averageTarget, series, type Metric } from '@/domain/charts';
import { dayLabel, weekStreak } from '@/domain/dates';
import { bestOf, formatBest, formatPace, stageOf } from '@/domain/evidence';
import { heldText } from '@/domain/officialRecords';
import { improvements, rangeOf, sameStretchBefore, totals, type Period, type Totals } from '@/domain/stats';
import { allProgress, sessionMinutes, trainedDays, type History } from '@/domain/today';
import { useHistory } from '@/lib/history';
import { MoPicture } from '@/mo/Mo';

const PAGE = 5;
const PERIODS: { value: Period; label: string }[] = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }];
const METRICS: { value: Metric; label: string; unit: string }[] = [
  { value: 'training', label: 'Training', unit: 'min' }, { value: 'sleep', label: 'Sleep', unit: 'hours' }, { value: 'energy', label: 'Energy eaten', unit: 'kcal' },
  { value: 'protein', label: 'Protein', unit: 'g' }, { value: 'water', label: 'Water', unit: 'litres' }, { value: 'weight', label: 'Weight', unit: 'kg' },
];

export default function Progress() {
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const [period, setPeriod] = useState<Period>('week');
  const [back, setBack] = useState(0);
  // The address says which chart is open, so Today can link straight to one.
  const asked = useLocalSearchParams<{ metric?: string }>().metric;
  const metric = METRICS.find((m) => m.value === asked)?.value ?? 'training';
  const setMetric = (next: Metric) => router.setParams({ metric: next });
  const [shown, setShown] = useState(PAGE);
  const [bests, setBests] = useState(PAGE);
  if (!history) return <Waiting error={error} retry={retry} />;
  const { sessions, sets, checks, profile, today, library } = history;
  const all = achievements(history), earned = earnedOnly(all), next = nextUp(all, 1)[0];
  const check = checks[0];
  const minutes = sessions.reduce((n, s) => n + sessionMinutes(s, sets), 0);
  const streak = weekStreak(trainedDays(sets, library), today, profile.days_per_week);
  const levels = check ? currentLevels(latestResults(checks), allProgress(history)) : [];
  const records = [...new Set(sets.map((s) => s.step_id))].flatMap((id) => {
    const step = library.find(id);
    const best = step && bestOf(step, sets);
    return step && best ? [{ step, best }] : [];
  }).sort((a, b) => (a.best.day < b.best.day ? 1 : -1));

  const range = rangeOf(period, today, back);
  const points = series(metric, history, period, back);
  const known = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  const sum = known.reduce((a, b) => a + b, 0);
  const total = metric === 'training', last = metric === 'weight';
  const summary = !known.length || (total && !sum) ? null : total ? sum : last ? known.at(-1)! : Math.round((sum / known.length) * 10) / 10;
  const target = metric === 'energy' || metric === 'protein' ? averageTarget(history, range) : null;
  const goal = metric === 'sleep' ? profile.sleep_goal_min / 60 : metric === 'water' ? profile.water_target_ml / 1000 : metric === 'energy' ? target?.kcal : metric === 'protein' ? target?.protein : null;
  const color = metric === 'training' || metric === 'weight' ? theme.accent : metric === 'sleep' ? theme.hue.sleep.main : metric === 'water' ? theme.hue.water.main : theme.hue.food.main;
  const { label, unit } = METRICS.find((m) => m.value === metric)!;

  return (
    <Screen inTabs title="Progress">
      <Segments options={PERIODS} value={period} onChange={(next) => { setPeriod(next); setBack(0); }} />
      <View style={styles.when}>
        <IconButton icon="back" label={`Earlier ${period}`} onPress={() => setBack(back + 1)} />
        <Text kind="heading" center style={{ flex: 1 }} accessibilityLiveRegion="polite">{range.name}</Text>
        {back ? <IconButton icon="next" label={`Later ${period}`} onPress={() => setBack(back - 1)} /> : <View style={{ width: 44 }} />}
      </View>
      <View style={{ marginBottom: space.m }}><Chips>{METRICS.map((m) => <Chip key={m.value} label={m.label} on={m.value === metric} onPress={() => setMetric(m.value)} />)}</Chips></View>
      <Card><Chart key={`${metric}${period}${back}`} points={points} kind={last ? 'line' : 'bar'} color={color} unit={unit} goal={goal} summary={summary} summaryLabel={`${label}: ${total ? 'total' : last ? 'latest' : 'average of logged days'}`} /></Card>
      {metric === 'training' && sessions.length ? <Compared history={history} period={period} back={back} /> : null}

      <Section title="All time">
        <Facts items={[{ label: 'Sessions', value: String(sessions.length) }, { label: 'Training', value: minutes < 60 ? String(minutes) : (minutes / 60).toFixed(1), unit: minutes < 60 ? 'min' : 'hours' }, { label: 'Streak', value: String(streak), unit: streak === 1 ? 'week' : 'weeks' }]} />
      </Section>

      <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
        <Row title="Your whole body" detail="What grows, what you keep and what’s fading" onPress={() => router.push('/body')} />
        <Row title="Record book" detail={heldText(history.official) ?? 'National and world records, yours and the next ones'} last onPress={() => router.push('/records')} />
      </Card>
      <Section title="Achievements" card>
        <Row title={`${earned.length} of ${all.length} earned`} detail={next ? `Next: ${next.title}, ${soFar(next)}` : earned.length === all.length ? 'All of them. Wow.' : 'The first one comes with your first training day'} left={<Badge icon="medal" topic="train" />} onPress={() => router.push('/achievements')} />
        <Row title="Challenges" detail="A few small things every day" left={<Badge icon="calendar" topic="train" />} last onPress={() => router.push('/challenges')} />
      </Section>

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
          {records.slice(0, bests).map(({ step, best }, i, list) => (
            <Row key={step.id} title={step.title} detail={[dayLabel(best.day, today), step.skill ? stageOf(step, sets) : ''].filter(Boolean).join(', ')} value={formatBest(step, best)} last={i === list.length - 1} onPress={() => router.push(`/exercise/${step.id}`)}
              left={i === 0 ? <View style={[styles.trophy, { backgroundColor: theme.hue.train.tint }]}><Icon name="trophy" size={24} color={theme.hue.train.text} /></View> : <Thumb move={step.move} size={44} />} />
          ))}
          {records.length > bests ? <Button kind="text" title="Show more records" onPress={() => setBests(bests + 20)} /> : null}
        </Section>
      ) : null}

      <Section title="Body and sleep" card>
        <Row title="Weight" value={history.weights.length ? `${history.weights.at(-1)!.kg} kg` : 'Not logged'} onPress={() => router.push('/profile/weight')} />
        <Row title="Sleep" value={history.nights[0] ? dayLabel(history.nights[0].day, today) : 'Not logged'} last onPress={() => router.push('/sleep')} />
      </Section>

      <Section title="Sessions" card={sessions.length > 0}>
        {sessions.length ? sessions.slice(0, shown).map((s, i, list) => {
          const count = sets.filter((x) => x.session_id === s.id).length;
          return <Row key={s.id} title={s.title} detail={dayLabel(s.day, today)} value={`${count} ${count === 1 ? 'set' : 'sets'}`} last={i === list.length - 1} onPress={() => router.push(`/session/${s.id}`)} />;
        }) : <Text tone="soft">Your first session appears here. You can also type in one you already did.</Text>}
        {sessions.length > shown ? <Button kind="text" title="Show older sessions" onPress={() => setShown(shown + 10)} /> : null}
      </Section>
      <Button kind="quiet" icon="plus" style={{ marginTop: space.l }} title="Log a past workout" onPress={() => router.push('/log')} />
    </Screen>
  );
}

const km = (metres: number) => `${Number((metres / 1000).toFixed(1))} km`;
const time = (minutes: number) => { const hours = Number((minutes / 60).toFixed(1)); return minutes < 60 ? `${Math.round(minutes)} min` : `${hours} ${hours === 1 ? 'hour' : 'hours'}`; };
const rate = ({ tries, clean }: Totals) => (tries ? `${clean} of ${tries}` : 'none');

/** The numbers behind the training chart, next to the same stretch before, and what got better. */
function Compared({ history, period, back }: { history: History; period: Period; back: number }) {
  const { today } = history;
  const range = rangeOf(period, today, back);
  // A period that is still running is compared with the same number of days, a finished one with a whole one.
  const earlier = back ? rangeOf(period, today, back + 1) : sameStretchBefore(period, today);
  const now = totals(history, range.from, range.to);
  const then = totals(history, earlier.from, earlier.to);
  const better = back ? [] : improvements(history, range.from).slice(0, 3);
  // With nothing recorded back then, a column of zeros would say nothing.
  const before = back ? `The ${period} before` : `By this point last ${period}`;
  const lines = [
    { title: 'Training time', now: time(now.minutes), then: time(then.minutes), show: true },
    { title: 'Training days', now: String(now.days), then: String(then.days), show: true },
    { title: 'Running', now: km(now.runMetres), then: km(then.runMetres), show: now.runMetres + then.runMetres > 0 },
    { title: 'Running pace', now: now.pace ? formatPace(now.pace) : 'No timed run', then: then.pace ? formatPace(then.pace) : 'no timed run', show: !!(now.pace || then.pace) },
    { title: 'Walked', now: km(now.walkMetres), then: km(then.walkMetres), show: now.walkMetres + then.walkMetres > 0 },
    { title: 'Cycled', now: km(now.rideMetres), then: km(then.rideMetres), show: now.rideMetres + then.rideMetres > 0 },
    { title: 'Skate sessions', now: String(now.skates), then: String(then.skates), show: now.skates + then.skates > 0 },
    { title: 'Skated', now: km(now.skateMetres), then: km(then.skateMetres), show: now.skateMetres + then.skateMetres > 0 },
    { title: 'Clean tries', now: rate(now), then: rate(then), show: now.tries + then.tries > 0 },
  ].filter((l) => l.show);
  return (
    <>
      <Card style={{ marginTop: space.m, paddingVertical: space.xs }}>
        {lines.map((l, i) => <Row key={l.title} title={l.title} detail={then.sessions ? `${before}: ${l.then}` : undefined} value={l.now} last={i === lines.length - 1 && then.sessions > 0} />)}
        {then.sessions ? null : <Text kind="small" tone="soft" style={{ paddingVertical: space.m }}>{back ? `Nothing recorded the ${period} before.` : `Nothing recorded by this point last ${period}.`}</Text>}
      </Card>
      {better.length ? (
        <Section title={`Better than before this ${period}`} card>
          {better.map(({ exercise, now: best, before: old }, i) => <Row key={exercise.id} left={<Thumb move={exercise.move} size={44} />} title={exercise.title} detail={`Before: ${formatBest(exercise, old)}`} value={formatBest(exercise, best)} last={i === better.length - 1} onPress={() => router.push(`/exercise/${exercise.id}`)} />)}
        </Section>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  when: { flexDirection: 'row', alignItems: 'center', marginVertical: space.s },
  trophy: { width: 44, height: 44, borderRadius: radius.s, alignItems: 'center', justifyContent: 'center' },
});
