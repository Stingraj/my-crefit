import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { DayGrid, TaskList } from '@/components/Challenge';
import { Confetti } from '@/components/Confetti';
import { Hero } from '@/components/Hero';
import { Waiting } from '@/components/State';
import { useTheme } from '@/design/theme';
import { gutter, space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Segments, Speech, Stroke, Text } from '@/design/ui';
import { challengeState, lastDay, tasksOn, type ChallengeState, type DayChallenge } from '@/domain/challenge';
import { addDays, describeDay } from '@/domain/dates';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { keep } from '@/lib/keep';
import type { Mood, MoveName } from '@/mo/Mo';

/** What Mo thinks about it. Kind on bad days, and never a word about failing. */
function talk(c: DayChallenge, s: ChallengeState): { text: string; move: MoveName; mood: Mood } {
  const left = s.tasks.filter((t) => !t.done).length;
  if (s.status === 'done') return { text: `${c.days} days. You did it, and nobody can take that from you.`, move: 'cheer', mood: 'joy' };
  if (s.status === 'stopped') return { text: s.count ? `${s.count} complete ${s.count === 1 ? 'day' : 'days'}. They still count. Ready for a new one?` : 'Stopping is fine. Pick a smaller one when you’re ready.', move: 'idle', mood: 'happy' };
  if (s.status === 'soon') return { text: 'We start tomorrow. Sleep well tonight.', move: 'wave', mood: 'happy' };
  if (s.todayDone) return { text: s.number === c.days - 1 ? 'Only one more day.' : `Day ${s.number} is complete. See you tomorrow.`, move: 'flex', mood: 'joy' };
  if (s.rescue && s.rescue.number > s.number) return { text: `Yesterday isn’t complete. If you did it, tick it before midnight and you’re on day ${s.rescue.number}.`, move: 'point', mood: 'happy' };
  if (s.restarts && s.count === 0) return { text: 'A new day 1. You already know how this goes.', move: 'point', mood: 'focus' };
  if (s.number === c.days) return { text: 'The last day. Let’s finish this.', move: 'flex', mood: 'focus' };
  return { text: `${left} ${left === 1 ? 'thing' : 'things'} left today. Start with the easiest.`, move: 'point', mood: 'happy' };
}

export default function ChallengeScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: history, error, retry } = useHistory();
  const [shown, setShown] = useState<'today' | 'yesterday'>('today');
  if (!history) return <Waiting error={error} retry={retry} />;
  const { today, challenges } = history;
  const challenge = challenges.list.find((c) => c.id === id);
  if (!challenge) return <Screen onBack={goBack} title="Challenge"><Text tone="soft">This challenge was deleted.</Text></Screen>;

  const state = challengeState(challenge, history, challenges.ticks);
  const says = talk(challenge, state);
  const running = state.status === 'active';
  const yesterday = addDays(today, -1);
  // Yesterday stays open while it is being filled in, also right after its last tick.
  const canFix = running && yesterday >= challenge.started_on;
  const day = shown === 'yesterday' && canFix ? yesterday : today;
  const tasks = day === today ? state.tasks : tasksOn(challenge, day, history, challenges.ticks);
  const inside = Math.min(width, 560) - gutter * 2;

  const stop = async () => {
    if (await confirm('Stop this challenge?', 'Your complete days stay in the list. You can’t continue it later, but you can start a new one.', 'Stop it')) await keep((r) => r.stopDayChallenge(challenge.id));
  };
  const remove = async () => {
    if (await confirm('Delete this challenge?', 'Its ticks are deleted too. Your training, water, sleep and meals stay.', 'Delete')) { if (await keep((r) => r.deleteDayChallenge(challenge.id))) goBack(); }
  };

  return (
    <Screen onBack={goBack} top={<Hero move={says.move} mood={says.mood} height={210} />} over={state.status === 'done' && state.doneOn === today ? <Confetti key={challenge.id} /> : undefined}>
      <Speech tail="none" style={{ marginTop: -space.xl }}><Text kind="strong" accessibilityLiveRegion="polite">{says.text}</Text></Speech>
      <Text kind="label" tone="soft" style={{ marginTop: space.l }}>{challenge.title}</Text>
      <Text kind="title">{state.status === 'done' ? `All ${challenge.days} days done` : state.status === 'stopped' ? `${state.count} of ${challenge.days} days` : `Day ${state.number} of ${challenge.days}`}</Text>
      <View style={{ marginTop: space.s }}><Stroke value={state.count / challenge.days} label={`${state.count} of ${challenge.days} days complete`} /></View>

      {running ? (
        <Section title={canFix ? 'Tasks' : 'Today'}>
          {canFix ? <View style={{ marginBottom: space.m }}><Segments options={[{ value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' }]} value={day === today ? 'today' : 'yesterday'} onChange={setShown} /></View> : null}
          <TaskList challenge={challenge} tasks={tasks} day={day} history={history} />
        </Section>
      ) : null}

      <Section title={state.restarts ? 'This try' : 'Days'}><Card><DayGrid state={state} width={inside - space.l * 2 - 2} /></Card></Section>

      <Section title="How it works" card>
        <Row title={challenge.rule === 'restart' ? 'Miss a day, start again' : 'Miss a day, carry on'} detail={challenge.rule === 'restart' ? 'It begins again at day 1. Yesterday can be filled in until midnight.' : 'Missed days are added at the end.'} />
        {running && challenge.tasks.some((t) => t.kind === 'move' || t.kind === 'skill') ? <Row title="Ill, hurt or worn out?" detail="Rest. Tick that task yourself, and the day still counts." /> : null}
        {state.status === 'soon' || running ? <Row title={running ? 'Last day if you keep going' : 'Last day'} value={describeDay(lastDay(state, today), today)} last={!state.restarts} /> : <Row title={state.status === 'done' ? 'Finished' : 'Stopped'} value={describeDay(state.doneOn ?? challenge.ended_on ?? today, today)} last={!state.restarts} />}
        {state.restarts ? <Row title="Fresh starts" value={String(state.restarts)} last /> : null}
      </Section>

      {state.status === 'done' ? <Button style={{ marginTop: space.xl }} title={`See what ${history.profile.coach_name} got`} onPress={() => router.push('/wardrobe')} /> : null}
      {running || state.status === 'soon' ? <Button kind="danger" style={{ marginTop: space.l }} title="Stop this challenge" onPress={() => void stop()} /> : <Button kind="danger" style={{ marginTop: space.l }} title="Delete this challenge" onPress={() => void remove()} />}
      {running && !state.todayDone ? <Text kind="small" tone="soft" center style={{ marginTop: space.m }}>The day ends at midnight on your phone’s clock.</Text> : null}
    </Screen>
  );
}
