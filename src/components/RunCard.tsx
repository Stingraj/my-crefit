import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Workout } from '@/content/runPlans';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Icon, Row, Stroke, tap, Text } from '@/design/ui';
import type { RunCardText } from '@/domain/runText';
import { currentShoe, distanceIn, formatKm, goalOn, runsOf, shoeMetres } from '@/domain/running';
import { weekOf } from '@/domain/dates';
import type { History } from '@/domain/today';

/** Kilometres from Monday to Sunday, beside the weekly goal when there is one. */
export function WeekDistance({ history, onPress }: { history: History; onPress: () => void }) {
  const week = weekOf(history.today);
  const metres = distanceIn(runsOf(history.sets, history.library), week[0]!, week[6]!);
  const goal = goalOn(history.running.goals, history.today);
  const text = goal ? `${formatKm(metres).replace(' km', '')} of ${formatKm(goal)}` : formatKm(metres);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Running this week: ${text}. ${goal ? 'Change your weekly goal' : 'Set a weekly goal'}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [styles.week, pressed && { opacity: 0.6 }]}>
      <View style={styles.weekText}>
        <Text kind="label" style={{ flex: 1 }}>Running this week: {text}{goal && metres >= goal ? '. Goal reached' : ''}</Text>
        {goal ? null : <Text kind="label" tone="soft">Set a goal</Text>}
        <Icon name="next" size={16} />
      </View>
      {goal ? <Stroke value={metres / goal} /> : null}
    </Pressable>
  );
}

/** Today's run, or what the running plan says about a day without one. */
export function RunCard({ history, card, open, onStart }: { history: History; card: RunCardText | null; open: boolean; onStart: (workout: Workout) => void }) {
  const theme = useTheme();
  const { running, sessions, sets, library } = history;
  const shoe = currentShoe(running.shoes);
  const worn = shoe ? shoeMetres(shoe, sessions, sets, library) : 0;
  const used = !!card || running.goals.length > 0 || running.plans.length > 0;
  if (!used) return history.profile.goals.includes('running') ? <View style={styles.card}><Row title="Choose a running plan" detail="First 5 km, 10 km or half marathon" last onPress={() => router.push('/running')} /></View> : null;

  return (
    <View style={[styles.card, { borderColor: theme.track }]}>
      {card ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={`${card.label}. ${card.title}. ${card.week ?? ''}. Open your running plan`} onPress={() => { tap(); router.push('/running'); }} style={({ pressed }) => pressed && { opacity: 0.6 }}>
            <View style={styles.head}>
              <Text kind="label" tone="soft" style={{ flex: 1 }}>{card.label}</Text>
              {card.week ? <Text kind="label" tone="soft">{card.week}</Text> : null}
              <Icon name="next" size={16} color={theme.soft} />
            </View>
            <Text kind={card.action?.main ? 'title' : 'heading'} style={{ marginTop: 2 }}>{card.title}</Text>
          </Pressable>
          {card.text ? <Text tone="soft">{card.text}</Text> : null}
          {card.note ? <Text style={{ marginTop: space.s }}>{card.note}</Text> : null}
          {card.action?.main && shoe && worn >= shoe.limit_metres ? <Text style={{ marginTop: space.s }}>{shoe.name} has {formatKm(worn)} on it. Look at the soles, it may be time for a new pair.</Text> : null}
          {card.action && !(open && card.action.run) ? (
            <Button style={{ marginTop: space.m }} kind={card.action.main ? 'primary' : 'quiet'} title={card.action.title}
              onPress={() => (card.action!.run ? onStart(card.action!.run) : router.push(card.action!.to!))} />
          ) : null}
        </>
      ) : null}
      <WeekDistance history={history} onPress={() => router.push('/running/goal')} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: space.xl, paddingTop: space.m, borderTopWidth: line.hair, borderColor: 'transparent' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  week: { marginTop: space.m, minHeight: 44, justifyContent: 'center', gap: space.s },
  weekText: { flexDirection: 'row', alignItems: 'center', gap: space.s },
});
