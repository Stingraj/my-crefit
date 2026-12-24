import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chart } from '@/components/Chart';
import { Dial } from '@/components/Dial';
import { Waiting } from '@/components/State';
import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Card, Chip, Chips, goBack, IconButton, Press, Row, Screen, Section, Text } from '@/design/ui';
import { series } from '@/domain/charts';
import { addDays, dayLabel } from '@/domain/dates';
import { bedtimeFor, cyclesOf, QUALITIES, readiness, sayLength, sayTime, sleepMinutes, sleepWeek, toMinutes, toTime, type Night, type Quality } from '@/domain/sleep';
import type { History } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { Mo, MoFace } from '@/mo/Mo';

const FACES = ['worried', 'sleepy', 'happy', 'joy'] as const;
const EFFECT = { light: 'Today gets lighter: one set less for each exercise.', normal: 'Enough for a normal session.', strong: 'A good day to go for a record.' };

export default function SleepScreen() {
  const { data: history, error, retry } = useHistory();
  const [day, setDay] = useState<string | null>(null);
  if (!history) return <Waiting error={error} retry={retry} />;
  const at = day ?? history.today;
  return <SleepDay key={at} history={history} day={at} onDay={setDay} />;
}

function SleepDay({ history, day, onDay }: { history: History; day: string; onDay: (day: string) => void }) {
  const theme = useTheme();
  const { profile, today, nights } = history;
  const saved = nights.find((n) => n.day === day);
  const [draft, setDraft] = useState<Pick<Night, 'bed_time' | 'wake_time' | 'quality'>>(() => saved ?? { bed_time: bedtimeFor(profile.wake_time, profile.sleep_goal_min), wake_time: profile.wake_time, quality: 3 });
  const [state, setState] = useState<'idle' | 'saved' | 'failed'>('idle');
  const minutes = sleepMinutes(draft.bed_time, draft.wake_time);
  const changed = !saved || saved.bed_time !== draft.bed_time || saved.wake_time !== draft.wake_time || saved.quality !== draft.quality;
  const set = (next: Partial<typeof draft>) => { setState('idle'); setDraft((d) => ({ ...d, ...next })); };
  const week = sleepWeek(nights, today, profile.sleep_goal_min);
  const bedtime = bedtimeFor(profile.wake_time, profile.sleep_goal_min);

  const save = async () => {
    try { await (await getRepo()).saveNight({ day, ...draft }); bump('success'); setState('saved'); } catch { setState('failed'); }
  };
  const remove = async () => {
    if (await confirm('Delete this night?', 'Your averages and today’s plan are worked out again without it.', 'Delete')) { await (await getRepo()).deleteNight(day); goBack(); }
  };

  return (
    <Screen onBack={goBack} title={day === today ? 'How did you sleep?' : `Sleep, ${dayLabel(day, today).toLowerCase()}`}
      footer={state === 'saved' && !changed ? <Button title="Done" onPress={goBack} /> : <Button title={saved ? 'Save changes' : 'Save this night'} disabled={!changed || minutes === 0} onPress={() => void save()} />}>
      <Chips>{[0, 1, 2, 3, 4, 5, 6].map((n) => { const d = addDays(today, -n); return <Chip key={d} label={n === 0 ? 'Last night' : dayLabel(d, today)} on={d === day} onPress={() => onDay(d)} />; })}</Chips>

      <Card style={{ marginTop: space.m, alignItems: 'center', gap: space.l }}>
        <Dial bed={draft.bed_time} wake={draft.wake_time} size={286} onChange={(t) => set({ bed_time: t.bed, wake_time: t.wake })}>
          <Mo move="sleep" mood={draft.quality === 1 ? 'worried' : 'asleep'} width={140} height={74} playful={false} label="Mo sleeping" />
          <Text kind="figure" accessibilityLiveRegion="polite">{sayLength(minutes)}</Text>
          <Text kind="small" tone="soft">about {cyclesOf(minutes)} {cyclesOf(minutes) === 1 ? 'cycle' : 'cycles'}</Text>
        </Dial>
        <View style={styles.times}>
          <Time label="Went to bed" value={draft.bed_time} onChange={(bed_time) => set({ bed_time })} />
          <Time label="Woke up" value={draft.wake_time} onChange={(wake_time) => set({ wake_time })} />
        </View>
      </Card>

      <Text kind="heading" style={{ marginTop: space.xl, marginBottom: space.s }}>How did it feel?</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.s }}>
        {QUALITIES.map((q, i) => {
          const on = draft.quality === q.value;
          return (
            <Press key={q.value} role="radio" checked={on} label={q.label} onPress={() => set({ quality: q.value as Quality })} face={on ? theme.hue.sleep.tint : theme.card} edge={on ? theme.hue.sleep.main : theme.edge} border={on ? theme.hue.sleep.main : theme.edge} style={{ flex: 1 }} inner={styles.feel}>
              <MoFace mood={FACES[i]!} size={46} background={theme.sun} />
              <Text kind="label">{q.label}</Text>
            </Press>
          );
        })}
      </View>
      {day === today ? <Card tint={theme.hue.sleep.tint} style={{ marginTop: space.m }}><Text kind="strong" style={{ color: theme.hue.sleep.text }}>{EFFECT[readiness(draft)]}</Text></Card> : null}
      {state === 'saved' && !changed ? <Text kind="label" center style={{ marginTop: space.m }} accessibilityLiveRegion="polite">Saved</Text> : null}
      {state === 'failed' ? <Text kind="small" tone="error" center style={{ marginTop: space.m }} accessibilityLiveRegion="assertive">This night wasn’t saved. Try again.</Text> : null}

      <Section title="This week"><Card><Chart points={series('sleep', history, 'week')} kind="bar" color={theme.hue.sleep.main} unit="hours" summary={week.average === null ? null : Math.round(week.average / 6) / 10} summaryLabel="Average of the last seven days" goal={profile.sleep_goal_min / 60} /></Card></Section>

      <Section title="Tonight" card>
        <Row title={`Be in bed by ${sayTime(bedtime)}`} detail={`To wake up at ${sayTime(profile.wake_time)} after ${sayLength(profile.sleep_goal_min)}. 15 minutes to fall asleep are included.`} last={week.spread === null} />
        {week.spread !== null ? <Row title={week.spread <= 30 ? 'Your bedtime is steady' : 'Your bedtime moves a lot'} detail={`It differs by about ${week.spread} minutes from night to night. ${week.spread <= 30 ? 'That helps you fall asleep.' : 'The same time each night makes falling asleep easier.'}`} last /> : null}
      </Section>
      <Section title="Your sleep goal">
        <Card style={{ gap: space.l }}>
          <Time wide label="I want to wake up at" value={profile.wake_time} onChange={(wake_time) => void getRepo().then((r) => r.saveProfile({ wake_time }))} />
          <Nudge label="Sleep each night" text={sayLength(profile.sleep_goal_min)} onLess={() => void getRepo().then((r) => r.saveProfile({ sleep_goal_min: Math.max(360, profile.sleep_goal_min - 15) }))} onMore={() => void getRepo().then((r) => r.saveProfile({ sleep_goal_min: Math.min(660, profile.sleep_goal_min + 15) }))} />
        </Card>
        <Text kind="small" tone="soft" style={{ marginTop: space.m }}>Most adults need seven hours or more. Cycles are counted from the length only, about 90 minutes each. Your phone doesn’t measure your sleep. If you often sleep badly for weeks, talk to a doctor.</Text>
      </Section>
      {saved ? <Button kind="danger" style={{ marginTop: space.l }} title="Delete this night" onPress={() => void remove()} /> : null}
    </Screen>
  );
}

function Time({ label, value, onChange, wide }: { label: string; value: string; onChange: (time: string) => void; wide?: boolean }) {
  const by = (n: number) => onChange(toTime(toMinutes(value) + n));
  return <Nudge column={!wide} label={label} text={sayTime(value)} onLess={() => by(-15)} onMore={() => by(15)} />;
}

function Nudge({ label, text, onLess, onMore, column }: { label: string; text: string; onLess: () => void; onMore: () => void; column?: boolean }) {
  const buttons = (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <IconButton icon="minus" label={`${label}: 15 minutes earlier or less`} filled onPress={onLess} />
      <IconButton icon="plus" label={`${label}: 15 minutes later or more`} filled onPress={onMore} />
    </View>
  );
  return (
    <View style={column ? { flex: 1, alignItems: 'center', gap: space.xs } : { flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={column ? { alignItems: 'center' } : { flex: 1 }}><Text kind="small" tone="soft">{label}</Text><Text kind="heading">{text}</Text></View>
      {buttons}
    </View>
  );
}

const styles = StyleSheet.create({
  times: { flexDirection: 'row', width: '100%', gap: space.m },
  feel: { alignItems: 'center', gap: 6, paddingVertical: space.m, borderRadius: radius.m },
});
