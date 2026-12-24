import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ComboPath } from '@/components/combo';
import { HealthNote } from '@/components/HealthNote';
import { Hero } from '@/components/Hero';
import { Notes } from '@/components/Notes';
import { EQUIPMENT, labelOf } from '@/components/questions';
import { Waiting } from '@/components/State';
import { Trend } from '@/components/Trend';
import { Videos } from '@/components/Videos';
import { planText, startPlan } from '@/components/workout';
import { CATEGORIES, needsOf, type Exercise } from '@/content/library';
import { LEVELS } from '@/content/path';
import type { TrainingSet } from '@/db';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Segments, Stroke, Text } from '@/design/ui';
import { dayLabel, describeDay } from '@/domain/dates';
import { bestOf, describeRule, formatAmount, formatBest, formatKg, masteredAfter, qualifyingDays, setText, stageOf } from '@/domain/evidence';
import { isWholeRun, proof } from '@/domain/outings';
import { dailyPoints, rangeOf } from '@/domain/stats';
import { ladderName, nextPractice, planItem } from '@/domain/today';
import { targetFor } from '@/domain/workouts';
import { useHistory } from '@/lib/history';

type View_ = 'lesson' | 'record';
const VIEWS: { value: View_; label: string }[] = [{ value: 'lesson', label: 'How to do it' }, { value: 'record', label: 'Your record' }];

export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { data: history, error, retry } = useHistory();
  const [chosen, setChosen] = useState<View_ | null>(null);
  if (!history) return <Waiting error={error} retry={retry} />;
  const exercise = history.library.find(id);
  if (!exercise) return <Screen onBack={goBack} title="Not found"><Text>There is no exercise at this address.</Text></Screen>;

  const sets = proof(exercise, history.sets, history.library);
  const practised = sets.length > 0;
  const lesson = exercise.cues.length > 0;
  // Before the first practice the lesson matters most, afterwards the record does.
  const view = !lesson ? 'record' : chosen ?? (practised ? 'record' : 'lesson');
  const missing = needsOf(exercise).filter((n) => !history.profile.equipment.includes(n));
  const official = history.official.find((r) => r.step_id === id && r.status === 'goal');
  const best = bestOf(exercise, sets);
  const item = { ...planItem(exercise), amount: targetFor(exercise, history) };
  const { ladder } = exercise;
  const place = `${ladder ? ladderName(history, ladder) : CATEGORIES.find((c) => c.id === exercise.category)!.title}, ${LEVELS[exercise.level].toLowerCase()} level${exercise.own ? ', made by you' : ''}`;

  return (
    <Screen onBack={goBack}
      footer={exercise.deleted ? undefined : <Button title={exercise.own ? `Practise ${exercise.title}` : `Practise ${exercise.title.toLowerCase()}`} onPress={() => void startPlan(exercise.title, [item])} />}
      top={<Hero move={exercise.move} label={exercise.own ? undefined : `Mo showing: ${exercise.title}. Drag to turn him`} />}>
      <Text kind="title" style={{ marginTop: space.xl }}>{exercise.title}</Text>
      <Text tone="soft">{exercise.asana ? `${exercise.asana}. ` : ''}{place}</Text>

      {exercise.deleted ? <Card style={styles.note}><Text>You removed this exercise. Its records stay in your history.</Text></Card> : null}
      <HealthNote exercise={exercise} history={history} />
      {missing.length && !practised ? <Card style={styles.note}><Text>You need: {missing.map((n) => labelOf(EQUIPMENT, n).toLowerCase()).join(' and ')}. Once you have that, add it in your profile.</Text></Card> : null}
      {exercise.caution ? <Card tint={theme.errorTint} style={styles.note}><Text>{exercise.caution}</Text></Card> : null}

      <Section title="Your numbers" card>
        {exercise.deleted ? null : <Row title="Recommended" value={planText(exercise, item)} />}
        <Row title="Record to beat" value={best ? `${formatBest(exercise, best)}, ${describeDay(best.day, history.today)}` : 'No record yet'} last />
      </Section>

      {exercise.parts ? <ComboPath combo={exercise} history={history} /> : null}
      {lesson ? <View style={{ marginTop: space.xl }}><Segments options={VIEWS} value={view} onChange={setChosen} /></View> : null}
      {view === 'lesson' ? <Lesson exercise={exercise} /> : <Record exercise={exercise} sets={sets} today={history.today} />}
      {ladder ? <Button kind="text" style={{ marginTop: space.m }} title={`See all of ${ladderName(history, ladder).toLowerCase()}`} onPress={() => router.push(`/ladder/${ladder}`)} /> : null}
      {official ? <Button kind="quiet" icon="trophy" style={{ marginTop: space.l }} title="Open your record attempt" onPress={() => router.push(`/records/${official.id}`)} />
        : exercise.deleted || exercise.restful ? null : <Button kind="text" style={{ marginTop: space.s }} title="Go for an official record" onPress={() => router.push(`/records/edit?step=${exercise.id}`)} />}
    </Screen>
  );
}

function Lesson({ exercise }: { exercise: Exercise }) {
  return (
    <>
      <Section title="Set up"><Text>{exercise.setup}</Text></Section>
      <Section title="Think about"><Card style={{ gap: space.s }}>{exercise.cues.map((cue) => <Text key={cue} kind="strong">{cue}</Text>)}</Card></Section>
      <Section title="Most common mistake"><Text>{exercise.mistake}</Text></Section>
      <Section title="Make it fit" card>
        <Row title="Easier" detail={exercise.easier} />
        <Row title="Harder" detail={exercise.harder} last />
      </Section>
    </>
  );
}

/** `mine` are the sets that count for this exercise. */
function Record({ exercise, sets: mine, today }: { exercise: Exercise; sets: TrainingSet[]; today: string }) {
  const [shown, setShown] = useState(5);
  const { rule } = exercise;
  const days = qualifyingDays(exercise, mine).length;
  const stage = stageOf(exercise, mine);
  const sessions = [...new Set(mine.map((s) => s.session_id))].reverse();
  const month = rangeOf('month', today).from;
  const thisMonth = bestOf(exercise, mine.filter((s) => s.day >= month));
  const earlier = bestOf(exercise, mine.filter((s) => s.day < month));
  const points = dailyPoints(exercise, mine);
  const lifted = exercise.weighted && points.length > 0 && mine.some((s) => s.weight_kg);
  const tries = mine.reduce((n, s) => n + (s.attempts ?? 0), 0);
  const clean = mine.reduce((n, s) => n + (s.successes ?? 0), 0);
  const goal = exercise.skill ? masteredAfter(rule) : rule.days;
  const format = exercise.measure === 'attempts' ? (n: number) => `${n}% clean` : lifted ? formatKg : (n: number) => formatAmount(exercise, n);
  const target = lifted ? undefined : exercise.measure === 'attempts' ? { value: Math.round((rule.amount / rule.tries!) * 100), label: `${rule.amount} of ${rule.tries} clean` } : { value: rule.amount, label: formatAmount(exercise, rule.amount) };

  return (
    <>
      <Section title={exercise.skill ? stage : exercise.ladder ? 'How you move up' : 'Your target'}>
        <Card>
          {exercise.deleted ? null : <Text style={{ marginBottom: space.l }}>{nextPractice(exercise, mine)}</Text>}
          <Stroke value={days / goal} label={`${days} of ${goal} good days`} />
          <Text kind="small" tone="soft" style={{ marginTop: space.s }}>
            {days} of {goal} good days. A good day is {describeRule(exercise, { ...rule, days: 1 }).replace(/, on one day$/, '')}.
            {exercise.skill ? ` ${rule.days > 1 ? 'Practicing starts with one good day, ' : ''}Consistent${rule.days > 1 ? '' : ' starts'} with ${rule.days}, Mastered with ${masteredAfter(rule)}.` : ''}{exercise.ladder === 'engine' && isWholeRun(exercise) ? ' Every run that far counts, whatever you saved it as.' : ''}
          </Text>
          {exercise.skill && !exercise.deleted ? <Button kind="text" title="Change what counts" onPress={() => router.push(exercise.own ? `/exercise/edit?id=${exercise.id}` : `/exercise/goal?id=${exercise.id}`)} /> : null}
        </Card>
      </Section>

      {points.length > 1 ? (
        <Section title={exercise.measure === 'attempts' ? 'Clean tries' : lifted ? 'Heaviest set' : 'Best set each day'}>
          <Card><Trend points={points} target={target} format={format} today={today} summary={`${points.length} days of practice, from ${format(points[0]!.value)} to ${format(points.at(-1)!.value)}`} /></Card>
        </Section>
      ) : null}

      {mine.length ? (
        <Section title="Bests" card>
          <Row title="This month" value={thisMonth ? formatBest(exercise, thisMonth) : 'Nothing yet'} />
          <Row title="Before this month" value={earlier ? formatBest(exercise, earlier) : 'Nothing yet'} last={exercise.measure !== 'attempts'} />
          {exercise.measure === 'attempts' ? (
            <>
              <Row title="Tries" value={String(tries)} />
              <Row title="Clean" value={`${clean}, or ${tries ? Math.round((clean / tries) * 100) : 0}%`} />
              <Row title="Missed" value={String(tries - clean)} last />
            </>
          ) : null}
        </Section>
      ) : null}

      {sessions.length ? (
        <Section title="Practice history" card>
          {sessions.slice(0, shown).map((sessionId, i, list) => {
            const some = mine.filter((s) => s.session_id === sessionId);
            const rests = some.flatMap((s) => (s.rest_seconds ? [s.rest_seconds] : []));
            return <Row key={sessionId} title={dayLabel(some[0]!.day, today)} detail={`${some.map((s) => setText(exercise, s)).join('; ')}${rests.length ? `. Rest about ${formatAmount({ measure: 'hold' }, Math.round(rests.reduce((a, b) => a + b, 0) / rests.length))}` : ''}`} last={i === list.length - 1} onPress={() => router.push(`/session/${sessionId}`)} />;
          })}
          {sessions.length > shown ? <Button kind="text" title="Show older practice" onPress={() => setShown(shown + 10)} /> : null}
        </Section>
      ) : null}

      {exercise.own && exercise.setup ? <Section title="How to do it"><Text>{exercise.setup}</Text></Section> : null}
      <Notes stepId={exercise.id} today={today} />
      {exercise.skill ? <Videos stepId={exercise.id} today={today} /> : null}
      {exercise.own && !exercise.deleted ? <Button kind="quiet" icon="edit" style={{ marginTop: space.xl }} title={exercise.parts ? 'Edit this combo' : 'Edit this exercise'} onPress={() => router.push(`/exercise/edit?id=${exercise.id}`)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({ note: { marginTop: space.l } });
