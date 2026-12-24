import { router } from 'expo-router';
import { View } from 'react-native';

import { BadgeMark } from '@/components/BadgeMark';
import { Hero } from '@/components/Hero';
import { WeekDistance } from '@/components/RunCard';
import { Waiting } from '@/components/State';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { dayLabel, weekOf } from '@/domain/dates';
import { badges, challengeState, monthChallenges, monthOf } from '@/domain/rewards';
import { runToday } from '@/domain/runPlan';
import { amountText, challengeLine, challengeTitle, planChange, planLine, runStatus, shortDate, weekday, workoutText } from '@/domain/runText';
import { currentShoe, formatKm, runsOf, shoeMetres } from '@/domain/running';
import { useHistory } from '@/lib/history';

/** Everything about running in one place: the plan's week, the goal, challenges, badges and shoes. */
export default function Running() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const { running, sets, sessions, library, today } = history;
  const runs = runsOf(sets, library);
  const day = runToday(history);
  const week = weekOf(today);
  const timeOnly = runs.some((r) => r.day >= week[0]! && r.day <= week[6]! && !r.metres);
  const month = monthChallenges(running.challenges, today);
  const earlier = [...new Set(running.challenges.map((c) => c.month))].filter((m) => m < monthOf(today)).sort().reverse().slice(0, 3).flatMap((m) => monthChallenges(running.challenges, m));
  const all = badges(history);
  const earned = all.filter((b) => b.earnedOn).sort((a, b) => (a.earnedOn! < b.earnedOn! ? 1 : -1));
  const inUse = currentShoe(running.shoes);
  const shoes = [...running.shoes].sort((a, b) => Number(!!a.retired_on) - Number(!!b.retired_on) || Number(b.id === inUse?.id) - Number(a.id === inUse?.id));

  return (
    <Screen onBack={goBack} top={<Hero move="run" mood="happy" height={190} />}>
      <Text kind="title" style={{ marginTop: space.xl }}>Running</Text>
      {day ? (
        <>
          <Text tone="soft">{planLine(day.plan, day.state)}</Text>
          {day.paused ? <Text style={{ marginTop: space.s }}>The plan is paused. {day.paused.text}</Text> : planChange(day.state) ? <Text style={{ marginTop: space.s }}>{planChange(day.state)}</Text> : null}
          <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
            {day.state.runs.map((run, i) => <Row key={run.day} title={weekday(run.day)} detail={`${workoutText(run.workout)}${run.workout.unit === 'seconds' ? `. ${run.workout.how}` : ''}`} value={runStatus(run, today) || undefined} last={i === day.state.runs.length - 1} />)}
          </Card>
          {day.paused ? null : <Text tone="soft" style={{ marginTop: space.m }}>{day.state.status === 'finished' ? `Finished on ${shortDate(day.state.finishedOn!)}.` : `If you keep going like this, you finish on ${shortDate(day.state.finish)}.`}</Text>}
          <Button kind="quiet" style={{ marginTop: space.m }} title={day.state.status === 'finished' ? 'Choose your next plan' : 'Change plan or running days'} onPress={() => router.push('/running/plan')} />
        </>
      ) : (
        <>
          <Text>Choose what you want to reach and on which days you run. The plan then tells you each morning what to run.</Text>
          <Button style={{ marginTop: space.l }} title="Choose a plan" onPress={() => router.push('/running/plan')} />
        </>
      )}

      <Section title="This week" card>
        <WeekDistance history={history} />
        {timeOnly ? <Text kind="small" tone="soft" style={{ marginBottom: space.s }}>A run saved with only its time adds no kilometres. Open it in Progress to add the distance.</Text> : null}
      </Section>

      <Section title="This month" card={month.length > 0}>
        {month.map((c, i) => {
          const state = challengeState(c, runs, today);
          return (
            <View key={c.id} style={{ marginBottom: i === month.length - 1 ? space.m : space.s }}>
              <Row title={challengeTitle(c)} detail={challengeLine(c, state, today)} last onPress={() => router.push(`/running/challenge?kind=${c.kind}`)} />
              <Stroke value={state.done / c.target} label={`${challengeTitle(c)}, progress`} />
            </View>
          );
        })}
        {month.length ? null : <Text tone="soft">Set yourself a challenge for this month: a distance, a number of runs, or one long run.</Text>}
      </Section>
      {month.length < 3 ? <Button kind="quiet" icon="plus" style={{ marginTop: space.m }} title="Add a challenge" onPress={() => router.push('/running/challenge')} /> : null}
      {earlier.length ? (
        <Section title="Earlier challenges" card>
          {earlier.map((c, i) => <Row key={c.id} title={challengeTitle(c)} detail={challengeLine(c, challengeState(c, runs, today), today)} value={new Date(`${c.month}T12:00:00`).toLocaleDateString('en-IN', { month: 'long' })} last={i === earlier.length - 1} />)}
        </Section>
      ) : null}

      <Section title="Badges" card>
        {earned.slice(0, 2).map((b) => <Row key={b.id} left={<BadgeMark mark={b.mark} earned />} title={b.title} detail={dayLabel(b.earnedOn!, today)} />)}
        <Row title="All badges" value={`${earned.length} of ${all.length}`} last onPress={() => router.push('/running/badges')} />
      </Section>

      <Section title="Shoes" card={shoes.length > 0}>
        {shoes.map((shoe, i) => {
          const metres = shoeMetres(shoe, sessions, sets, library);
          return <Row key={shoe.id} title={shoe.name} value={formatKm(metres)} last={i === shoes.length - 1} onPress={() => router.push(`/running/shoe?id=${shoe.id}`)}
            detail={shoe.retired_on ? 'Retired' : metres >= shoe.limit_metres ? 'Time to look at the soles' : shoe.id === inUse?.id ? 'In use. New runs count for this pair' : 'Not in use'} />;
        })}
        {shoes.length ? null : <Text tone="soft">Add your running shoes and each run counts towards their distance. You get a reminder when they are likely worn out.</Text>}
      </Section>
      <Button kind="quiet" icon="plus" style={{ marginTop: space.m }} title="Add a pair" onPress={() => router.push('/running/shoe')} />
    </Screen>
  );
}
