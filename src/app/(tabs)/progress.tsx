import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Bars } from '@/components/Charts';
import { LevelLines } from '@/components/LevelLines';
import { Segments } from '@/components/Segments';
import { Waiting } from '@/components/State';
import { space } from '@/design/tokens';
import { Button, Row, Screen, Section, Text } from '@/design/ui';
import { currentLevels, weakLinks } from '@/domain/bodyCheck';
import { dayLabel, describeDay, weekStreak } from '@/domain/dates';
import { bestOf, formatBest, formatPace, stageOf } from '@/domain/evidence';
import { formatKm, runRecords } from '@/domain/runs';
import { improvements, minutesPerBucket, rangeOf, sameStretchBefore, totals, type Period, type Totals } from '@/domain/stats';
import { allProgress, sessionMinutes, trainedDays, type History } from '@/domain/today';
import { useHistory } from '@/lib/history';

const PAGE = 5;
const PERIODS = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }] as const;

export default function Progress() {
  const { data: history, error, retry } = useHistory();
  const [bests, setBests] = useState(PAGE);
  if (!history) return <Waiting error={error} retry={retry} />;
  const { sessions, sets, checks, profile, today, library } = history;
  const check = checks[0];

  if (!check && !sessions.length) {
    return (
      <Screen inTabs title="Progress">
        <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}>
          <View style={{ alignItems: 'center' }}><Athlete move="stand" height={180} /></View>
          <Text kind="heading" center>Your history starts with one entry</Text>
          <Text tone="soft" center>Do the Body Check and your levels appear here. Records and sessions follow as you train.</Text>
          <Button title="Start the Body Check" onPress={() => router.push('/body-check')} />
          <Button kind="text" title="Log a past workout" onPress={() => router.push('/log')} />
        </View>
      </Screen>
    );
  }

  const days = trainedDays(sets);
  const minutes = sessions.reduce((n, s) => n + sessionMinutes(s, sets), 0);
  const streak = weekStreak(days, today, profile.days_per_week);
  const { longest } = runRecords(history);
  const levels = check ? currentLevels(check.results, allProgress(history)) : [];
  const records = [...new Set(sets.map((s) => s.step_id))].flatMap((id) => {
    const step = library.find(id);
    const best = step && bestOf(step, sets);
    return step && best ? [{ step, best }] : [];
  }).sort((a, b) => (a.best.day < b.best.day ? 1 : -1));

  return (
    <Screen inTabs title="Progress">
      <Text tone="soft">
        {sessions.length ? `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} on ${days.length} ${days.length === 1 ? 'day' : 'days'}, ${duration(minutes)} in total.${streak ? ` ${streak} ${streak === 1 ? 'week' : 'weeks'} in a row at your goal.` : ''}` : 'No sessions yet. Your first one appears here.'}
      </Text>
      {sessions.length ? <Trends history={history} /> : null}
      <Section title="History">
        {sessions.length ? <Row title="All sessions" detail={`Last one: ${sessions[0]!.title}, ${describeDay(sessions[0]!.day, today)}`} value={String(sessions.length)} last={!longest} onPress={() => router.push('/history')} /> : null}
        {longest ? <Row title="Runs and records" detail={`Longest run: ${describeDay(longest.day, today)}`} value={formatKm(longest.value)} last onPress={() => router.push('/history?filter=run')} /> : null}
        <Button kind="quiet" style={{ marginTop: space.m }} title="Log a past workout" onPress={() => router.push('/log')} />
      </Section>

      <Section title="Levels">
        {check ? (
          <>
            <LevelLines placements={levels} weak={weakLinks(levels)} />
            <View style={{ marginTop: space.l }}>
              <Row title="Last Body Check" value={dayLabel(check.day, today)} last onPress={() => router.push(`/body-check/${check.id}`)} />
            </View>
            <Button kind="quiet" title="Repeat the Body Check" onPress={() => router.push('/body-check')} />
          </>
        ) : (
          <>
            <Text tone="soft" style={{ marginBottom: space.m }}>The Body Check finds your level in eight areas.</Text>
            <Button title="Start the Body Check" onPress={() => router.push('/body-check')} />
          </>
        )}
      </Section>

      {records.length ? (
        <Section title="Your bests">
          {records.slice(0, bests).map(({ step, best }, i, list) => (
            <Row key={step.id} title={step.title} detail={[dayLabel(best.day, today), step.skill ? stageOf(step, sets) : ''].filter(Boolean).join(', ')} value={formatBest(step, best)} last={i === list.length - 1} onPress={() => router.push(`/exercise/${step.id}`)} />
          ))}
          {records.length > bests ? <Button kind="text" title="Show more bests" onPress={() => setBests(bests + 20)} /> : null}
        </Section>
      ) : null}

    </Screen>
  );
}

const hours = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`;
const duration = (minutes: number) => (minutes < 60 ? `${Math.round(minutes)} ${Math.round(minutes) === 1 ? 'minute' : 'minutes'}` : hours(Number((minutes / 60).toFixed(1))));
const km = (metres: number) => `${Number((metres / 1000).toFixed(1))} km`;

/** Training time by day or month, and the numbers behind it next to the same stretch before. */
function Trends({ history }: { history: History }) {
  const [period, setPeriod] = useState<Period>('week');
  const { today } = history;
  const range = rangeOf(period, today);
  const earlier = sameStretchBefore(period, today);
  const now = totals(history, range.from, range.to);
  const then = totals(history, earlier.from, earlier.to);
  const better = improvements(history, range.from).slice(0, 3);
  // With nothing recorded back then, a column of zeros would say nothing.
  const compare = then.sessions > 0;

  const lines: { title: string; now: string; then: string; show: boolean }[] = [
    { title: 'Training days', now: String(now.days), then: String(then.days), show: true },
    { title: 'Running', now: km(now.runMetres), then: km(then.runMetres), show: now.runMetres + then.runMetres > 0 },
    { title: 'Running pace', now: now.pace ? formatPace(now.pace) : 'No timed run', then: then.pace ? formatPace(then.pace) : 'no timed run', show: !!(now.pace || then.pace) },
    { title: 'Skate sessions', now: String(now.skates), then: String(then.skates), show: now.skates + then.skates > 0 },
    { title: 'Skated', now: km(now.skateMetres), then: km(then.skateMetres), show: now.skateMetres + then.skateMetres > 0 },
    { title: 'Clean tries', now: rate(now), then: rate(then), show: now.tries + then.tries > 0 },
  ].filter((l) => l.show);
  const sessionsOnly = { sessions: history.sessions, sets: history.sets, library: history.library };

  return (
    <View style={{ marginTop: space.xl }}>
      <Segments options={PERIODS} value={period} onChange={setPeriod} />
      <View style={{ marginTop: space.l }}>
        <Bars key={period} buckets={range.buckets} values={minutesPerBucket(sessionsOnly, range)} format={duration} today={today}
          headline={duration(now.minutes)} detail={`${range.name}. ${compare ? `${duration(then.minutes)} by this point last ${period}` : `Nothing recorded by this point last ${period}`}.`} />
      </View>
      <View style={{ marginTop: space.l }}>
        {lines.map((l, i) => <Row key={l.title} title={l.title} detail={compare ? `By this point last ${period}: ${l.then}` : undefined} value={l.now} last={i === lines.length - 1} />)}
      </View>
      {better.length ? (
        <Section title={`Better than before this ${period}`}>
          {better.map(({ exercise, now: best, before: old }, i) => <Row key={exercise.id} title={exercise.title} detail={`Before: ${formatBest(exercise, old)}`} value={formatBest(exercise, best)} last={i === better.length - 1} onPress={() => router.push(`/exercise/${exercise.id}`)} />)}
        </Section>
      ) : null}
    </View>
  );
}

const rate = ({ tries, clean }: Totals) => (tries ? `${clean} of ${tries}` : 'none');
