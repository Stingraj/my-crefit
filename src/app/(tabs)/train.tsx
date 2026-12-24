import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { comboParts, IdeaCard } from '@/components/combo';
import { Thumb } from '@/components/Hero';
import { LadderCard } from '@/components/LadderCard';
import { Waiting } from '@/components/State';
import { WorkoutCard } from '@/components/workout';
import { CATEGORIES, inCategory, type Exercise } from '@/content/library';
import { WORKOUTS, type Focus } from '@/content/workouts';
import { useRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Badge, Button, Card, Chip, Chips, Press, Row, Screen, Section, Segments, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { stageOf } from '@/domain/evidence';
import { heldText } from '@/domain/officialRecords';
import { runToday } from '@/domain/runPlan';
import { planLine } from '@/domain/runText';
import type { History } from '@/domain/today';
import { planMinutes } from '@/domain/workouts';
import { useHistory } from '@/lib/history';
import { MoPicture } from '@/mo/Mo';

type View_ = 'combos' | 'workouts' | 'exercises' | 'skills';
const VIEWS: { value: View_; label: string }[] = [{ value: 'combos', label: 'Combos' }, { value: 'workouts', label: 'Workouts' }, { value: 'exercises', label: 'Exercises' }, { value: 'skills', label: 'Skills' }];
const FILTERS: (Focus | 'All' | 'Short')[] = ['All', 'Short', 'Yoga', 'Strength', 'Cardio', 'Core', 'Mobility'];
const SHORT = ['quick-10', 'hiit-15', 'morning', 'wind-down', 'desk', 'yoga-breath'];

export default function Train() {
  // In the address, so other screens can open the right view.
  const { view: asked } = useLocalSearchParams<{ view?: View_ }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const view = VIEWS.some((v) => v.value === asked) ? asked! : 'combos';
  return (
    <Screen inTabs title="Train">
      <Segments options={VIEWS} value={view} onChange={(next) => router.setParams({ view: next })} />
      {view === 'combos' ? <Combos history={history} /> : view === 'workouts' ? <Workouts history={history} /> : view === 'exercises' ? <Exercises history={history} /> : <Skills history={history} />}
    </Screen>
  );
}

/** Putting things together: an idea, the combos you made, and the ones MOTION teaches. */
function Combos({ history }: { history: History }) {
  const { library, sets } = history;
  const all = library.all.filter((e) => e.parts);
  const row = (e: Exercise, i: number, list: Exercise[]) => {
    const stage = stageOf(e, sets);
    return <Row key={e.id} left={<Thumb move={e.move} />} title={e.title} detail={comboParts(e, history)} value={stage === 'Not started' ? undefined : stage} last={i === list.length - 1} onPress={() => router.push(`/exercise/${e.id}`)} />;
  };
  const own = all.filter((e) => e.own), ready = all.filter((e) => !e.own);
  return (
    <>
      <IdeaCard history={history} />
      <Section title="Your combos" card={own.length > 0}>
        {own.length ? own.map(row) : <Text tone="soft">Skate and juggle. Balance and press. Put any two to five things together, and MOTION keeps the records.</Text>}
      </Section>
      <Button kind="quiet" icon="plus" style={{ marginTop: space.l }} title="Make your own combo" onPress={() => router.push('/combos/edit')} />
      <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
        <Row left={<Badge icon="trophy" topic="train" size={48} />} title="Record book" detail={heldText(history.official) ?? 'The national and world records you hold, and the ones you want to break'} last onPress={() => router.push('/records')} />
      </Card>
      <Section title="At the same time" card>{ready.filter((e) => e.style === 'together').map(row)}</Section>
      <Section title="One after another" card>{ready.filter((e) => e.style === 'row').map(row)}</Section>
    </>
  );
}

function Workouts({ history }: { history: History }) {
  const { library } = history;
  const { data: own } = useRepo((repo) => repo.workouts());
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const running = runToday(history);
  const shown = WORKOUTS.filter((w) => filter === 'All' || (filter === 'Short' ? SHORT.includes(w.id) : w.focus === filter));
  return (
    <>
      <View style={{ marginTop: space.m }}><Chips>{FILTERS.map((f) => <Chip key={f} label={f} on={f === filter} onPress={() => setFilter(f)} />)}</Chips></View>
      {filter === 'All' || filter === 'Cardio' ? (
        <Card style={{ marginTop: space.m, paddingVertical: space.xs }}>
          <Row left={<Thumb move="run" size={60} />} title={running ? planLine(running.plan, running.state) : 'Running plan'} detail={running ? 'Your week, goal, challenges, badges and shoes' : 'First 5 km, 10 km or half marathon, on the days you choose'} last onPress={() => router.push('/running')} />
        </Card>
      ) : null}
      {filter === 'All' ? <Card style={{ marginTop: space.m, paddingVertical: space.xs }}><Row left={<Thumb move="overheadSquat" size={60} />} title="Your whole body" detail="What grows, what you keep, and a session for what’s missing" last onPress={() => router.push('/body')} /></Card> : null}
      <View style={{ gap: space.m, marginTop: space.m }}>{shown.map((def) => <WorkoutCard key={def.id} def={def} history={history} />)}</View>
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>Times and targets follow your level, equipment and last night’s sleep. Energy is an estimate from your weight.</Text>

      <Section title="Your workouts" card={!!own?.length}>
        {own?.length ? own.map((w, i) => {
          const steps = w.plan.flatMap((p) => library.find(p.step_id) ?? []);
          return <Row key={w.id} left={steps[0] ? <Thumb move={steps[0].move} /> : undefined} title={w.title} detail={`${planMinutes(w.plan, library)} min: ${steps.map((s) => s.title).join(', ')}`} last={i === own.length - 1} onPress={() => router.push(`/workout/${w.id}`)} />;
        }) : <Text tone="soft">Put your favourite exercises together once, and start them with one tap.</Text>}
      </Section>
      <Button kind="quiet" icon="plus" style={{ marginTop: space.l }} title="Build a workout" onPress={() => router.push('/workout/edit')} />
      <Button kind="text" style={{ marginTop: space.s }} title="Log a past workout" onPress={() => router.push('/log')} />
    </>
  );
}

/** The whole library by category, then where you are on each ladder. */
function Exercises({ history }: { history: History }) {
  const theme = useTheme();
  const { library, sets, today } = history;
  const lastDay = new Map<string, string>();
  for (const set of sets) { const e = library.find(set.step_id); for (const c of CATEGORIES) if (e && inCategory(e, c.id) && (lastDay.get(c.id) ?? '') < set.day) lastDay.set(c.id, set.day); }
  return (
    <>
      <View style={styles.grid}>
        {CATEGORIES.filter((c) => c.id !== 'combos').map((c) => {
          const last = lastDay.get(c.id);
          return (
            <Press key={c.id} label={`${c.title}. ${last ? `Last trained ${describeDay(last, today)}` : 'Not trained yet'}`} onPress={() => router.push(`/category/${c.id}`)} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} style={styles.tile} inner={styles.tileInner}>
              <View style={[styles.stage, { backgroundColor: theme.sun }]}><MoPicture move={c.move} size={96} /></View>
              <View style={{ paddingHorizontal: space.m, paddingVertical: space.s }}>
                <Text kind="strong">{c.title}</Text>
                <Text kind="small" tone="soft">{last ? describeDay(last, today).replace(/^./, (x) => x.toUpperCase()) : 'Not trained yet'}</Text>
              </View>
            </Press>
          );
        })}
      </View>
      <Section title="Your levels">
        <Text tone="soft" style={{ marginBottom: space.m }}>Seven ladders for your body. Each one goes from foundation to elite, one proven step at a time.</Text>
        <View style={{ gap: space.m }}>{library.ladders.filter((l) => l.kind === 'body').map((l) => <LadderCard key={l.id} ladder={l} history={history} />)}</View>
      </Section>
    </>
  );
}

function Skills({ history }: { history: History }) {
  const { library, sets } = history;
  const practised = new Set(sets.map((s) => s.step_id));
  // Own skills always show. Tricks from the library join them after the first practice.
  // Combos have a view of their own.
  const others = library.all.filter((e) => e.skill && !e.ladder && !e.parts && (e.own || practised.has(e.id)));
  return (
    <>
      <Text tone="soft" style={{ marginVertical: space.l }}>Skills grow from clean, recorded practice. Open one to see your next step.</Text>
      <View style={{ gap: space.m }}>{library.ladders.filter((l) => l.kind === 'skill').map((l) => <LadderCard key={l.id} ladder={l} history={history} />)}</View>
      <Section title="More skills" card={others.length > 0}>
        {others.length ? others.map((e, i) => <Row key={e.id} left={<Thumb move={e.move} />} title={e.title} detail={e.own ? 'Made by you' : undefined} value={stageOf(e, sets)} last={i === others.length - 1} onPress={() => router.push(`/exercise/${e.id}`)} />)
          : <Text tone="soft">Add any trick you want to learn. You choose what counts as consistent and as mastered.</Text>}
      </Section>
      <Button kind="quiet" icon="plus" style={{ marginTop: space.l }} title="Add a skill" onPress={() => router.push('/exercise/edit?category=skating&skill=1')} />
      <View style={{ flexDirection: 'row', marginTop: space.s }}>
        <Button kind="text" style={{ flex: 1 }} title="Skate tricks" onPress={() => router.push('/category/skating')} />
        <Button kind="text" style={{ flex: 1 }} title="Spins" onPress={() => router.push('/category/spins')} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m, marginTop: space.l },
  tile: { flexBasis: '40%', flexGrow: 1 },
  tileInner: { overflow: 'hidden' },
  stage: { height: 104, alignItems: 'center', justifyContent: 'flex-end' },
});
