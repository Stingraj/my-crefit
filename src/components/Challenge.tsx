import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { line, radius, space, type Topic } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Icon, Press, Stroke, Text, type IconName } from '@/design/ui';
import type { ChallengeState, DayChallenge, Mark, TaskKind, TaskState } from '@/domain/challenge';
import type { Day } from '@/domain/dates';
import { slotAt } from '@/domain/food';
import { sayLength } from '@/domain/sleep';
import { decide, type History } from '@/domain/today';
import { keep } from '@/lib/keep';

export const LOOK: Record<TaskKind, { icon: IconName; topic: Topic }> = {
  move: { icon: 'run', topic: 'train' }, skill: { icon: 'skate', topic: 'train' }, water: { icon: 'drop', topic: 'water' }, sleep: { icon: 'moon', topic: 'sleep' }, food: { icon: 'food', topic: 'food' }, hand: { icon: 'check', topic: 'train' },
};

/** How far a task is, from what is saved. */
export function taskDetail({ task, now, saved, byHand }: TaskState, past = false): string {
  if (byHand && !saved) return 'Ticked by you';
  switch (task.kind) {
    case 'move': return `${now} of ${task.amount} minutes${saved ? ', from your sessions' : ''}`;
    case 'water': return `${now / 1000} of ${task.amount / 1000} litres`;
    case 'sleep': return now ? `You slept ${sayLength(now)}` : past ? 'This night isn’t logged' : 'Last night isn’t logged yet';
    case 'food': return `${now} of ${task.amount} ${task.amount === 1 ? 'meal' : 'meals'}`;
    case 'skill': return saved ? `${now} ${now === 1 ? 'set' : 'sets'} saved` : 'Skateboard, sword, handstand or another trick';
    case 'hand': return 'Tick it when it’s done';
  }
}

/** The tasks of one day. What is saved ticks itself, and everything can be ticked by hand. */
export function TaskList({ challenge, tasks, day, history }: { challenge: DayChallenge; tasks: readonly TaskState[]; day: Day; history: History }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const past = day !== history.today;
  const tick = async (t: TaskState) => {
    setFailed(false);
    const last = !t.byHand && tasks.every((x) => x.done || x === t);
    try { await (await getRepo()).tickTask(challenge.id, day, t.task.id, !t.byHand); if (last) bump('success'); } catch { setFailed(true); }
  };
  /** Where a task can be done or logged. */
  const go = (kind: TaskKind): { label: string; press: () => void } | null => {
    const open = (label: string, url: Href) => ({ label, press: () => router.push(url) });
    switch (kind) {
      case 'move': { const advice = decide(history); return advice.kind === 'train' && advice.plan.length ? open('Train', '/workout/today') : open('Easy one', '/workout/morning'); }
      case 'skill': return { label: 'Skills', press: () => router.dismissTo('/train?view=skills') };
      case 'water': return { label: '+ 1 glass', press: () => void keep((r) => r.addWater(250)) };
      case 'sleep': return open('Log', '/sleep');
      case 'food': return open('Log', { pathname: '/food/add', params: { slot: slotAt(new Date().getHours()) } });
      case 'hand': return null;
    }
  };
  return (
    <View style={{ gap: space.s }}>
      {tasks.map((t) => {
        const look = LOOK[t.task.kind], hue = theme.hue[look.topic], action = past || t.done ? null : go(t.task.kind);
        const measured = t.task.kind !== 'hand' && t.task.kind !== 'skill' && !t.done && t.now > 0;
        return (
          <View key={t.task.id} style={[styles.task, { backgroundColor: theme.card, borderColor: t.done ? hue.main : theme.track }]}>
            <Press role="checkbox" checked={t.done} label={t.title} hint={t.saved ? 'Ticked by your records' : 'Ticks it by hand'} onPress={() => { if (!t.saved) void tick(t); }} round={radius.s}
              face={t.done ? hue.main : theme.fill} edge={t.done ? undefined : theme.edge} inner={styles.box}>
              {t.done ? <Icon name="check" size={26} color={theme.onAccent} width={3.6} /> : <Icon name={look.icon} size={22} color={theme.soft} />}
            </Press>
            <View style={{ flex: 1, gap: 3 }}>
              <Text kind="strong">{t.title}</Text>
              <Text kind="small" tone="soft">{taskDetail(t, past)}</Text>
              {measured ? <Stroke value={t.now / t.task.amount} height={6} color={hue.main} /> : null}
            </View>
            {action ? <Button kind="quiet" small title={action.label} onPress={action.press} /> : null}
          </View>
        );
      })}
      {failed ? <Text kind="small" tone="error" accessibilityLiveRegion="assertive">That wasn’t saved. Try again.</Text> : null}
    </View>
  );
}

const WORDS: Record<Mark, string> = { done: 'complete', missed: 'missed', open: 'today', ahead: 'to come' };

/** Every day of a challenge as a small square. */
export function DayGrid({ state, width }: { state: ChallengeState; width: number }) {
  const theme = useTheme();
  // Of a very long challenge only the part around today is shown.
  const at = Math.max(0, state.days.findIndex((d) => d.mark === 'open' || d.mark === 'ahead'));
  const from = state.days.length > 100 ? Math.max(0, Math.min(at - 40, state.days.length - 100)) : 0;
  const days = state.days.slice(from, from + 100);
  const columns = days.length <= 14 ? 7 : 10, gap = columns === 7 ? 8 : 6;
  const size = Math.floor((width - gap * (columns - 1)) / columns);
  const count = (mark: Mark) => state.days.filter((d) => d.mark === mark).length;
  // A missed day has no number, because it is added at the end.
  const numberOf = (i: number) => state.days.slice(0, from + i + 1).filter((d) => d.mark !== 'missed').length;
  const label = (['done', 'missed', 'ahead'] as const).filter((m) => count(m)).map((m) => `${count(m)} ${WORDS[m]}`).join(', ');
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Days: ${label}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {days.map(({ day, mark }, i) => (
        <View key={day} style={{ width: size, height: size, borderRadius: size * 0.32, alignItems: 'center', justifyContent: 'center', borderWidth: line.thin, backgroundColor: mark === 'done' ? theme.accent : mark === 'missed' ? 'transparent' : theme.fill, borderColor: mark === 'done' ? theme.accent : mark === 'open' ? theme.ink : mark === 'missed' ? theme.track : theme.fill }}>
          {mark === 'done' ? <Icon name="check" size={size * 0.55} color={theme.onAccent} width={3.6} /> : mark === 'missed' ? <Icon name="close" size={size * 0.4} color={theme.soft} width={2.6} />
            : <Text kind="label" maxFontSizeMultiplier={1} style={{ color: mark === 'open' ? theme.ink : theme.soft, fontSize: Math.min(15, size * 0.42) }}>{numberOf(i)}</Text>}
        </View>
      ))}
    </View>
  );
}

/** The running challenge on Today. */
export function ChallengeCard({ challenge, state }: { challenge: DayChallenge; state: ChallengeState }) {
  const theme = useTheme();
  const left = state.tasks.filter((t) => !t.done).length;
  const soon = state.status === 'soon';
  const text = soon ? 'Starts tomorrow' : state.todayDone ? 'Today is complete' : `${left} ${left === 1 ? 'thing' : 'things'} left today`;
  return (
    <Press label={`Challenge day ${state.number} of ${challenge.days}. ${text}`} onPress={() => router.push(`/challenges/${challenge.id}`)} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} style={{ marginTop: space.m }} inner={{ padding: space.l, gap: space.m }}>
      <View>
        <Text kind="label" tone="soft">{challenge.title}</Text>
        <Text kind="heading">Challenge day {state.number} of {challenge.days}</Text>
      </View>
      <Stroke value={state.count / challenge.days} />
      <View style={styles.dots}>
        {state.tasks.map((t) => {
          const look = LOOK[t.task.kind], hue = theme.hue[look.topic];
          return <View key={t.task.id} style={[styles.dot, { backgroundColor: t.done && !soon ? hue.main : hue.tint }]}><Icon name={t.done && !soon ? 'check' : look.icon} size={18} color={t.done && !soon ? theme.onAccent : hue.text} width={t.done ? 3.4 : 2.2} /></View>;
        })}
        <Text kind="label" style={{ flexGrow: 1, textAlign: 'right', color: state.todayDone ? theme.hue.food.text : theme.soft }}>{text}</Text>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  task: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: radius.m, borderWidth: line.thin },
  box: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s },
  dot: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
