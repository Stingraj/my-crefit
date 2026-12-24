import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Workout } from '@/content/runPlans';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, Icon, Press, Row, Stroke, Text } from '@/design/ui';
import { weekOf } from '@/domain/dates';
import { runToday } from '@/domain/runPlan';
import { planLine, type RunCardText } from '@/domain/runText';
import { currentShoe, distanceIn, formatKm, goalOn, runsOf, shoeMetres } from '@/domain/running';
import type { History } from '@/domain/today';

import { PlayButton } from './workout';

/** Kilometres from Monday to Sunday, beside the weekly goal when there is one. */
export function WeekDistance({ history }: { history: History }) {
  const theme = useTheme();
  const week = weekOf(history.today);
  const metres = distanceIn(runsOf(history.sets, history.library), week[0]!, week[6]!);
  const goal = goalOn(history.running.goals, history.today);
  const text = goal ? `${formatKm(metres).replace(' km', '')} of ${formatKm(goal)}` : formatKm(metres);
  return (
    <Press label={`Running this week: ${text}. ${goal ? 'Change your weekly goal' : 'Set a weekly goal'}`} onPress={() => router.push('/running/goal')} inner={styles.week}>
      <View style={styles.head}>
        <Text kind="strong" style={{ flex: 1 }}>Running this week: {text}{goal && metres >= goal ? '. Goal reached' : ''}</Text>
        {goal ? null : <Text kind="label" tone="soft">Set a goal</Text>}
        <Icon name="next" size={18} color={theme.soft} />
      </View>
      {goal ? <Stroke value={metres / goal} /> : null}
    </Press>
  );
}

/** Today's run, or what the running plan says about a day without one. As the main thing of the day it takes the black card. */
export function RunCard({ history, card, main, busy, onStart }: { history: History; card: RunCardText | null; main: boolean; busy: boolean; onStart: (workout: Workout) => void }) {
  const theme = useTheme();
  const { running, sessions, sets, library } = history;
  if (!card && !running.goals.length && !running.plans.length) {
    return history.profile.goals.includes('running') ? <Card style={styles.card}><Row title="Choose a running plan" detail="First 5 km, 10 km or half marathon" last onPress={() => router.push('/running')} /></Card> : null;
  }
  const shoe = currentShoe(running.shoes);
  const worn = shoe ? shoeMetres(shoe, sessions, sets, library) : 0;
  const day = runToday(history);
  const open = () => router.push('/running');

  return (
    <>
      {card && main ? (
        <Press label={`${card.action!.title}. ${card.label}. ${card.title}. ${card.text}`} onPress={() => onStart(card.action!.run!)} face={theme.stage} edge={theme.accentEdge} round={radius.l} inner={styles.stage}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text kind="label" tone="onStageSoft">{card.label}</Text>
            <Text kind="heading" tone="onStage" style={{ fontSize: 23, lineHeight: 28 }}>{card.title}</Text>
            <Text kind="label" tone="onStageSoft">{card.text}</Text>
          </View>
          <PlayButton />
        </Press>
      ) : null}
      <Card style={styles.card}>
        {card && !main ? (
          <>
            <Press label={`${card.label}. ${card.title}. ${card.week ?? ''}. Open your running plan`} onPress={open}>
              <View style={styles.head}>
                <Text kind="label" tone="soft" style={{ flex: 1 }}>{card.label}</Text>
                {card.week ? <Text kind="label" tone="soft">{card.week}</Text> : null}
                <Icon name="next" size={18} color={theme.soft} />
              </View>
              <Text kind="heading">{card.title}</Text>
            </Press>
            {card.text ? <Text tone="soft">{card.text}</Text> : null}
          </>
        ) : null}
        {card && main && day ? <Row title={planLine(day.plan, day.state)} last onPress={open} /> : null}
        {card?.note ? <Text style={styles.note}>{card.note}</Text> : null}
        {main && shoe && worn >= shoe.limit_metres ? <Text style={styles.note}>{shoe.name} has {formatKm(worn)} on it. Look at the soles, it may be time for a new pair.</Text> : null}
        {card?.action && !main && !(busy && card.action.run) ? (
          <Button small style={{ marginTop: space.m }} kind="quiet" title={card.action.title} onPress={() => (card.action!.run ? onStart(card.action!.run) : router.push(card.action!.to!))} />
        ) : null}
        <WeekDistance history={history} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  stage: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l, paddingLeft: 20 },
  card: { marginTop: space.m, paddingVertical: space.m },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  note: { marginTop: space.xs },
  week: { minHeight: 48, justifyContent: 'center', gap: space.s, paddingTop: space.xs },
});
