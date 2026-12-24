import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Trend } from '@/components/Charts';
import { Notes } from '@/components/Notes';
import { EQUIPMENT, labelOf } from '@/components/questions';
import { Segments } from '@/components/Segments';
import { Waiting } from '@/components/State';
import { Videos } from '@/components/Videos';
import { CATEGORIES, type Exercise } from '@/content/library';
import { LEVELS } from '@/content/path';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { dayLabel, describeDay } from '@/domain/dates';
import { bestOf, describeRule, formatAmount, formatBest, formatKg, masteredAfter, qualifyingDays, setText, stageOf } from '@/domain/evidence';
import { proof } from '@/domain/runs';
import { dailyPoints, rangeOf } from '@/domain/stats';
import { ladderName, nextPractice, planItem, type History } from '@/domain/today';
import { useHistory } from '@/lib/history';

type View_ = 'lesson' | 'record';

export default function ExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: history, error, retry } = useHistory();
  const [chosen, setChosen] = useState<View_ | null>(null);
  if (!history) return <Waiting error={error} retry={retry} />;
  const exercise = history.library.find(id);
  if (!exercise) return <Screen onBack={goBack} title="Not found"><Text>There is no exercise at this address.</Text></Screen>;

  const practised = proof(exercise, history.sets, history.library).length > 0;
  const lesson = exercise.cues.length > 0;
  // Before the first practice the lesson matters most, afterwards the record does.
  const view = !lesson ? 'record' : chosen ?? (practised ? 'record' : 'lesson');
  const missing = exercise.needs && !history.profile.equipment.includes(exercise.needs);
  const sore = exercise.loads.filter((part) => history.profile.pain_areas.includes(part));

  const start = async () => {
    const session = await (await getRepo()).startSession(exercise.title, [planItem(exercise)]);
    router.push(`/session/${session}`);
  };

  return (
    <Screen onBack={goBack} footer={exercise.deleted ? undefined : <Button title={exercise.own ? `Practise ${exercise.title}` : `Practise ${exercise.title.toLowerCase()}`} onPress={() => void start()} />}>
      <View style={{ alignItems: 'center' }}><Athlete move={exercise.move} height={view === 'lesson' ? 220 : 150} label={exercise.own ? undefined : `The athlete showing: ${exercise.title}`} /></View>
      <Text kind="title" style={{ marginTop: space.l }}>{exercise.title}</Text>
      <Text tone="soft">{exercise.ladder ? ladderName(history, exercise.ladder) : CATEGORIES.find((c) => c.id === exercise.category)!.title}, {LEVELS[exercise.level].toLowerCase()} level{exercise.own ? ', made by you' : ''}</Text>

      {exercise.deleted ? <Text style={{ marginTop: space.l }}>You removed this exercise. Its records stay in your history.</Text> : null}
      {sore.length ? <Text tone="error" style={{ marginTop: space.l }}>This loads your {sore.join(' and ')}, which you marked as painful. Leave it out for now.</Text> : null}
      {missing && !practised ? <Text style={{ marginTop: space.l }}>You need: {labelOf(EQUIPMENT, exercise.needs!).toLowerCase()}. Once you have that, add it in your profile.</Text> : null}
      {exercise.caution ? <Text tone="error" style={{ marginTop: space.l }}>{exercise.caution}</Text> : null}

      {lesson ? <View style={{ marginTop: space.l }}><Segments options={[{ value: 'lesson', label: 'How to do it' }, { value: 'record', label: 'Your record' }]} value={view} onChange={setChosen} /></View> : null}
      {view === 'lesson' ? <Lesson exercise={exercise} /> : <Record exercise={exercise} history={history} />}
    </Screen>
  );
}

function Lesson({ exercise }: { exercise: Exercise }) {
  return (
    <>
      <Section title="Set up"><Text>{exercise.setup}</Text></Section>
      <Section title="Think about"><View style={{ gap: space.s }}>{exercise.cues.map((cue) => <Text key={cue} kind="strong">{cue}</Text>)}</View></Section>
      <Section title="Most common mistake"><Text>{exercise.mistake}</Text></Section>
      <Section title="Make it fit">
        <Row title="Easier" detail={exercise.easier} />
        <Row title="Harder" detail={exercise.harder} last />
      </Section>
    </>
  );
}

function Record({ exercise, history }: { exercise: Exercise; history: History }) {
  const [shown, setShown] = useState(5);
  const { today } = history;
  // For the distance steps of running, every run counts, not only the ones logged as this step.
  const mine = proof(exercise, history.sets, history.library);
  const { rule } = exercise;
  const days = qualifyingDays(exercise, mine).length;
  const best = bestOf(exercise, mine);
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
      <Section title={exercise.skill ? stage : 'How you move up'}>
        <Text style={{ marginBottom: space.l }}>{exercise.deleted ? '' : nextPractice(exercise, mine)}</Text>
        <Stroke value={days / goal} label={`${days} of ${goal} good days`} />
        <Text kind="small" tone="soft" style={{ marginTop: space.s }}>
          {days} of {goal} good days. A good day is {describeRule(exercise, { ...rule, days: 1 }).replace(/, on one day$/, '')}.
          {exercise.skill ? ` ${rule.days > 1 ? 'Practicing starts with one good day, ' : ''}Consistent${rule.days > 1 ? '' : ' starts'} with ${rule.days}, Mastered with ${masteredAfter(rule)}.` : ''}
        </Text>
        {exercise.skill && !exercise.deleted ? <Button kind="text" title="Change what counts" onPress={() => router.push(exercise.own ? `/exercise/edit?id=${exercise.id}` : `/exercise/goal?id=${exercise.id}`)} /> : null}
      </Section>

      {points.length > 1 ? (
        <Section title={exercise.measure === 'attempts' ? 'Clean tries' : lifted ? 'Heaviest set' : 'Best set each day'}>
          <Trend points={points} target={target} format={format} today={today} summary={`${points.length} days of practice, from ${format(points[0]!.value)} to ${format(points.at(-1)!.value)}`} />
        </Section>
      ) : null}

      {mine.length ? (
        <Section title="Bests">
          {best ? <Row title="All time" detail={describeDay(best.day, today).replace(/^./, (c) => c.toUpperCase())} value={formatBest(exercise, best)} /> : null}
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
        <Section title="Practice history">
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
      {exercise.own && !exercise.deleted ? <Button kind="text" style={{ marginTop: space.l }} title="Edit this exercise" onPress={() => router.push(`/exercise/edit?id=${exercise.id}`)} /> : null}
    </>
  );
}
