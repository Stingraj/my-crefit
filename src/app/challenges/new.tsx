import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LOOK } from '@/components/Challenge';
import { Waiting } from '@/components/State';
import { AUTO_TASKS, HAND_IDEAS, PRESETS, presetTasks, startAmount } from '@/content/challenges';
import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { line, radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Badge, Button, Card, Chip, Choice, Field, Icon, IconButton, Press, Screen, Section, Stepper, Text } from '@/design/ui';
import { currentChallenge, MAX_DAYS, MAX_TASKS, MIN_DAYS, type MissRule, type Task } from '@/domain/challenge';
import { addDays } from '@/domain/dates';
import { sayLength } from '@/domain/sleep';
import { taskProblem } from '@/domain/taskSafety';
import type { History } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

const RULES: { value: MissRule; label: string; detail: string }[] = [
  { value: 'carry', label: 'Carry on', detail: 'A missed day is added at the end' },
  { value: 'restart', label: 'Start again at day 1', detail: 'You can still fill in yesterday until midnight' },
];

export default function NewChallenge() {
  const { preset } = useLocalSearchParams<{ preset?: string }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  return <Form history={history} presetId={preset} />;
}

function Form({ history, presetId }: { history: History; presetId?: string }) {
  const theme = useTheme();
  const { profile, today } = history;
  const preset = PRESETS.find((p) => p.id === presetId);
  const [title, setTitle] = useState(preset?.title ?? '');
  const [days, setDays] = useState(preset?.days ?? 14);
  const [rule, setRule] = useState<MissRule>(preset?.rule ?? 'carry');
  const [tasks, setTasks] = useState<Task[]>(() => presetTasks(preset ?? { tasks: [{ kind: 'move', amount: 15 }] }, profile));
  const [tomorrow, setTomorrow] = useState(false);
  const [own, setOwn] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [badName, setBadName] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm({ title, days, rule, tasks, tomorrow, own });

  const full = tasks.length >= MAX_TASKS;
  const mine = tasks.filter((t) => t.kind === 'hand');
  const drop = (id: string) => setTasks((list) => list.filter((t) => t.id !== id));
  const amount = (id: string, by: number, min: number, max: number) => setTasks((list) => list.map((t) => (t.id === id ? { ...t, amount: Math.min(max, Math.max(min, t.amount + by)) } : t)));
  /** The list with a task that was typed in, or null when that task isn't allowed. */
  const withOwn = (text: string): Task[] | null => {
    const name = text.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!name || full) return tasks;
    const why = taskProblem(name);
    setProblem(why);
    if (why) return null;
    return mine.some((t) => t.title!.toLowerCase() === name.toLowerCase()) ? tasks : [...tasks, { id: `hand-${Date.now().toString(36)}`, kind: 'hand', amount: 1, title: name }];
  };
  const addOwn = (text: string) => {
    const list = withOwn(text);
    if (list) { setTasks(list); setOwn(''); }
  };
  const start = async () => {
    // Something typed but not added yet belongs to it too.
    const all = withOwn(own), name = title.trim(), why = name ? taskProblem(name) : null;
    setBadName(why);
    if (!all || why) return;
    const running = currentChallenge(history.challenges, history);
    if (running && !await confirm(`Stop “${running.challenge.title}”?`, `You’re on day ${running.state.number} of ${running.challenge.days}. Only one challenge runs at a time. The days you completed stay in your list.`, 'Stop it and start this one')) return;
    setState('saving');
    try {
      const id = await (await getRepo()).startDayChallenge({ title: name || `${days} days`, days, rule, tasks: all, started_on: tomorrow ? addDays(today, 1) : today });
      bump('success');
      router.dismissTo('/');
      router.push(`/challenges/${id}`);
    } catch { setState('failed'); }
  };

  return (
    <Screen onBack={back} title={preset ? preset.title : 'Your own challenge'}
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The challenge wasn’t saved. Try again.</Text> : null}
          {problem || badName ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">{problem ?? `Choose another name. ${badName}`}</Text> : null}
          <Button title={tomorrow ? 'Start tomorrow' : 'Start today'} disabled={(!tasks.length && !own.trim()) || days < MIN_DAYS} busy={state === 'saving'} onPress={() => void start()} />
        </>
      }>
      {preset ? <Text tone="soft">{preset.about}</Text> : null}
      {profile.medical_flag ? <Card tint={theme.hue.train.tint} style={{ marginTop: space.m }}><Text kind="strong" style={{ color: theme.hue.train.text }}>You marked a health condition. Ask your doctor before you move every day, and keep the minutes low.</Text></Card> : null}

      <Section title="How long?">
        <Stepper label="days" unit="days in total" value={days} min={MIN_DAYS} max={MAX_DAYS} onChange={(n) => setDays(Math.round(n))} />
        <View style={styles.chips}>{[7, 14, 21, 30, 75, 100].map((n) => <Chip key={n} label={String(n)} on={n === days} onPress={() => setDays(n)} />)}</View>
      </Section>

      <Section title="Every day">
        <View style={{ gap: space.s }}>
          {AUTO_TASKS.map((a) => {
            const task = tasks.find((t) => t.kind === a.kind);
            const look = LOOK[a.kind], on = !!task;
            const value = !task ? '' : a.kind === 'sleep' ? sayLength(task.amount) : a.kind === 'water' ? `${task.amount / 1000} litres` : `${task.amount} ${a.unit}`;
            return (
              <View key={a.kind} style={[styles.auto, { backgroundColor: theme.card, borderColor: on ? theme.accent : theme.track }]}>
                <Press role="checkbox" checked={on} disabled={!on && full} label={a.label} hint={a.detail} onPress={() => (task ? drop(task.id) : setTasks((list) => [...list, { id: a.kind, kind: a.kind, amount: startAmount(a.kind, profile) }]))} inner={styles.head}>
                  <Badge icon={look.icon} topic={look.topic} />
                  <View style={{ flex: 1 }}><Text kind="strong">{a.label}</Text><Text kind="small" tone="soft">{a.detail}</Text></View>
                  <View style={[styles.check, { borderColor: on ? theme.accent : theme.field, backgroundColor: on ? theme.accent : 'transparent' }]}>{on ? <Icon name="check" size={16} color={theme.onAccent} width={3.6} /> : null}</View>
                </Press>
                {task && a.unit ? (
                  <View style={styles.amount}>
                    <IconButton icon="minus" filled label={`Less: ${a.label}`} onPress={() => amount(task.id, -a.step, a.min, a.max)} />
                    <Text kind="heading" center style={{ flex: 1 }} accessibilityLiveRegion="polite">{value}</Text>
                    <IconButton icon="plus" filled label={`More: ${a.label}`} onPress={() => amount(task.id, a.step, a.min, a.max)} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </Section>

      <Section title="Things you tick yourself">
        {mine.length ? (
          <Card style={{ paddingVertical: space.xs, marginBottom: space.m }}>
            {mine.map((t) => <View key={t.id} style={styles.mine}><Text kind="strong" style={{ flex: 1 }}>{t.title}</Text><IconButton icon="close" label={`Remove ${t.title}`} onPress={() => drop(t.id)} /></View>)}
          </Card>
        ) : null}
        {full ? <Text kind="small" tone="soft">Seven tasks are the most. Fewer are easier to keep.</Text> : (
          <>
            <Field label="Your own task" value={own} onChangeText={(v) => { setOwn(v); setProblem(null); }} placeholder="For example: practise guitar" maxLength={60} returnKeyType="done" onSubmitEditing={() => addOwn(own)} />
            {own.trim() ? <Button kind="quiet" small icon="plus" style={{ marginTop: space.s }} title="Add this task" onPress={() => addOwn(own)} /> : null}
            <View style={styles.chips}>{HAND_IDEAS.filter((idea) => !mine.some((t) => t.title === idea)).map((idea) => <Chip key={idea} label={idea} icon={<Icon name="plus" size={16} width={2.6} />} onPress={() => addOwn(idea)} />)}</View>
          </>
        )}
      </Section>

      <Section title="When you miss a day"><Choice options={RULES} selected={[rule]} onToggle={setRule} /></Section>
      <Section title="First day"><Choice columns={2} options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} selected={[tomorrow ? 'tomorrow' : 'today']} onToggle={(v) => setTomorrow(v === 'tomorrow')} /></Section>
      <Section title="Name"><Field label="Name of the challenge" hideLabel value={title} onChangeText={(v) => { setTitle(v); setBadName(null); }} placeholder={`${days} days`} maxLength={60} /></Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: space.m },
  auto: { borderRadius: radius.m, borderWidth: line.thin },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m },
  check: { width: 26, height: 26, borderRadius: 9, borderWidth: line.thin, alignItems: 'center', justifyContent: 'center' },
  amount: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingBottom: space.m },
  mine: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52 },
});
