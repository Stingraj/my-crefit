import * as Speech from 'expo-speech';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PARTS } from '@/components/questions';
import { SessionReview } from '@/components/SessionReview';
import { Waiting } from '@/components/State';
import { Awake, Stopwatch } from '@/components/Stopwatch';
import { findExercise } from '@/content/exercises';
import type { Step } from '@/content/path';
import { getRepo, useRepo, type PlanItem, type Session, type TrainingSet } from '@/db';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, Choice, goBack, IconButton, Row, Screen, Section, Stepper, Stroke, tap, Text } from '@/design/ui';
import { clock } from '@/domain/dates';
import { amountOf, beats, formatAmount, recordOf, type BestSet } from '@/domain/evidence';
import { confirm } from '@/lib/confirm';
import { Mo, type Mood, type MoveName } from '@/mo/Mo';

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, retry } = useRepo(async (repo) => ({ session: await repo.session(id), sets: await repo.sets() }), id);
  if (!data) return <Waiting error={error} retry={retry} />;
  if (!data.session) return <Screen onBack={goBack} title="Session"><Text>This session was deleted.</Text></Screen>;
  if (data.session.finished_at) return <SessionReview session={data.session} sets={data.sets} />;
  return <Player session={data.session} all={data.sets} />;
}

const setsFor = (sets: TrainingSet[], item: PlanItem) => sets.filter((s) => s.step_id === item.step_id);
const needed = (item: PlanItem) => (findExercise(item.step_id)?.step.perSide ? item.sets * 2 : item.sets);

function Player({ session, all }: { session: Session; all: TrainingSet[] }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const sets = all.filter((s) => s.session_id === session.id);
  // Open on the first exercise that still has sets to do.
  const [index, setIndex] = useState(() => Math.max(0, session.plan.findIndex((item) => setsFor(sets, item).length < needed(item))));
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [hurting, setHurting] = useState(false);
  const item = session.plan[index]!;
  const { step } = findExercise(item.step_id)!;
  const done = setsFor(sets, item);
  const last = index === session.plan.length - 1;
  const total = session.plan.reduce((n, p) => n + needed(p), 0);
  const count = session.plan.reduce((n, p) => n + Math.min(needed(p), setsFor(sets, p).length), 0);
  const old = recordOf(step, all.filter((s) => s.session_id !== session.id));
  const now = recordOf(step, all.filter((s) => s.session_id === session.id));
  const say = (r: BestSet) => formatAmount(step, r.amount) + (r.kg ? ` with ${r.kg} kg` : '');
  const record = now && (!old || beats(now, old)) ? `${old ? 'New record' : 'Your first record'}: ${say(now)}` : old ? `Record to beat: ${say(old)}` : 'No record yet. Your first set makes one.';
  // He cheers for a moment after every set.
  const [cheer, setCheer] = useState(false);
  useEffect(() => { if (!cheer) return; const t = setTimeout(() => setCheer(false), 2200); return () => clearTimeout(t); }, [cheer]);
  useEffect(() => () => { void Speech.stop(); }, [index]);

  const close = async () => {
    if (sets.length) { goBack(); return; } // Saved sets stay, and Today offers to continue.
    await (await getRepo()).deleteSession(session.id);
    goBack();
  };
  const move = () => { setRestUntil(null); setHurting(false); if (!last) setIndex(index + 1); };
  const finish = async () => {
    if (!sets.length) {
      if (await confirm('Nothing recorded yet', 'Close this session without saving it?', 'Close')) await close();
      return;
    }
    await (await getRepo()).finishSession(session.id, null);
    tap('success');
  };
  const save = async (values: Partial<Pick<TrainingSet, 'reps' | 'seconds' | 'metres' | 'attempts' | 'successes' | 'kg'>>) => {
    await (await getRepo()).addSet({ session_id: session.id, step_id: step.id, position: sets.length, reps: null, seconds: null, metres: null, attempts: null, successes: null, ...values });
    tap('success');
    setCheer(true);
    if (item.rest && done.length + 1 < needed(item)) setRestUntil(Date.now() + item.rest * 1000);
  };

  if (hurting) return <Hurting step={step} onBack={() => setHurting(false)} onDone={() => (last ? void finish() : move())} />;

  const enough = done.length >= needed(item);
  const move_: MoveName = cheer ? 'cheer' : restUntil ? 'idle' : step.move;
  const mood: Mood = cheer ? 'joy' : restUntil ? 'happy' : 'focus';
  return (
    <Screen
      onBack={() => void close()}
      right={<IconButton filled icon="speaker" label="Read the cues aloud" onPress={() => { void Speech.stop(); Speech.speak(`${step.title}. ${step.setup} ${step.cues.join(' ')}`, { language: 'en-IN' }); }} />}
      footer={enough || last ? <Button title={last ? 'Finish session' : 'Next exercise'} kind={enough ? 'primary' : 'quiet'} onPress={() => (last ? void finish() : move())} /> : <Button kind="text" title="Skip to the next exercise" onPress={move} />}
      top={
        <View style={[styles.hero, { backgroundColor: theme.sun, paddingTop: insets.top + space.l }]}>
          <Mo move={move_} mood={mood} width={Math.min(width, 380)} height={210} label={`Mo showing: ${step.title}`} />
        </View>
      }>
      <Awake />
      <View style={{ marginTop: space.l, flexDirection: 'row', gap: 4 }} accessible accessibilityRole="progressbar" accessibilityLabel={`${count} of ${total} sets done`} accessibilityValue={{ min: 0, max: total, now: count }}>
        {session.plan.map((p, i) => <View key={`${p.step_id}${i}`} style={{ flex: needed(p) }}><Stroke height={8} value={Math.min(1, setsFor(sets, p).length / needed(p))} /></View>)}
      </View>
      <Text kind="label" tone="soft" style={{ marginTop: space.m }}>Exercise {index + 1} of {session.plan.length}</Text>
      <Text kind="title">{step.title}</Text>
      <Text>{targetText(step, item)}</Text>
      <Text tone="soft">{record}</Text>

      <Card style={styles.work}>
        {restUntil ? <Rest key={restUntil} until={restUntil} seconds={item.rest} next={nextLabel(step, done.length)} onEnd={() => setRestUntil(null)} />
          : <Entry key={`${step.id}-${done.length}`} step={step} item={item} previous={done.at(-1)} lastKg={done.at(-1)?.kg ?? old?.kg ?? 0} label={enough ? (single(step) ? 'Save another run' : 'Save an extra set') : nextLabel(step, done.length)} onSave={save} />}
      </Card>

      {done.length ? (
        <Section title="Saved" card action={<Button kind="text" title={single(step) ? 'Remove last run' : 'Remove last set'} onPress={() => void getRepo().then((r) => r.deleteSet(done.at(-1)!.id))} />}>
          {done.map((set, i) => <Row key={set.id} title={step.perSide ? `Set ${Math.floor(i / 2) + 1}, ${i % 2 ? 'right' : 'left'} side` : `${single(step) ? 'Run' : 'Set'} ${i + 1}`} value={setText(step, set)} last={i === done.length - 1} />)}
        </Section>
      ) : null}

      <Section title="How to do it"><Card>
        <Text>{step.setup}</Text>
        <View style={{ gap: space.s, marginTop: space.m }}>{step.cues.map((cue) => <Text key={cue} kind="strong">{cue}</Text>)}</View>
        <Text style={{ marginTop: space.m }}>Most common mistake: {step.mistake.charAt(0).toLowerCase() + step.mistake.slice(1)}</Text>
        {step.caution ? <Text style={{ marginTop: space.m }} tone="error">{step.caution}</Text> : null}
      </Card></Section>
      <Section title="Adjust it">
        <Text>Easier: {step.easier.charAt(0).toLowerCase() + step.easier.slice(1)}</Text>
        <Text style={{ marginTop: space.s }}>Harder: {step.harder.charAt(0).toLowerCase() + step.harder.slice(1)}</Text>
        <Button kind="danger" style={{ marginTop: space.m }} title="Something hurts" onPress={() => { setRestUntil(null); setHurting(true); }} />
      </Section>
    </Screen>
  );
}

function targetText(step: Step, item: PlanItem): string {
  if (step.measure === 'attempts') return `Target: ${step.rule.amount} clean out of ${step.rule.tries} tries`;
  return `Target: ${item.sets > 1 ? `${item.sets} sets of ` : ''}${formatAmount(step, item.amount)}${step.perSide ? ' on each side' : ''}`;
}
/** Runs that are one long effort, not sets. */
const single = (step: Step) => step.move === 'run' && step.rule.sets === 1;
function nextLabel(step: Step, done: number): string {
  if (single(step)) return 'Save this run';
  if (step.measure === 'attempts') return 'Save these tries';
  return step.perSide ? `Save set ${Math.floor(done / 2) + 1}, ${done % 2 ? 'right' : 'left'} side` : `Save set ${done + 1}`;
}
export function setText(step: Step, set: TrainingSet): string {
  if (step.measure === 'attempts') return `${set.successes ?? 0} clean of ${set.attempts ?? 0}`;
  const time = step.measure === 'distance' && set.seconds ? ` in ${clock(set.seconds)}` : '';
  const way = step.measure === 'hold' && set.metres ? `, ${Number((set.metres / 1000).toFixed(2))} km` : '';
  return formatAmount(step, amountOf(step, set)) + (set.kg ? ` with ${set.kg} kg` : '') + time + way;
}

function Entry({ step, item, previous, lastKg, label, onSave }: { step: Step; item: PlanItem; previous?: TrainingSet; lastKg: number; label: string; onSave: (v: Partial<TrainingSet>) => Promise<void> }) {
  const long = step.measure === 'distance' && item.amount >= 1000;
  const [value, setValue] = useState(() => (step.measure === 'hold' ? 0 : step.measure === 'attempts' ? 0 : previous ? amountOf(step, previous) : item.amount));
  const [tries, setTries] = useState({ clean: 0, missed: 0 });
  const [seconds, setSeconds] = useState(0);
  const [metres, setMetres] = useState(0);
  const [kg, setKg] = useState(lastKg);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const save = async (values: Partial<TrainingSet>) => {
    setState('saving');
    try { await onSave(values); setState('idle'); } catch { setState('failed'); }
  };
  const total = tries.clean + tries.missed;
  const empty = step.measure === 'attempts' ? total === 0 : value <= 0;
  const values = (): Partial<TrainingSet> => step.measure === 'reps' ? { reps: value, kg: step.needs === 'weights' && kg ? kg : null } : step.measure === 'hold' ? { seconds: value, metres: metres || null }
    : step.measure === 'distance' ? { metres: Math.round(value), seconds: seconds || null } : { attempts: total, successes: tries.clean };

  return (
    <View style={{ gap: space.l }}>
      {step.measure === 'reps' ? <Stepper big label="reps" unit="clean reps" value={value} max={500} onChange={(n) => setValue(Math.round(n))} /> : null}
      {step.measure === 'reps' && step.needs === 'weights' ? <Stepper label="weight" unit="kg in all, 0 if you don’t know" value={kg} step={0.5} max={300} onChange={setKg} /> : null}
      {step.measure === 'hold' ? <Stopwatch value={value} onChange={setValue} target={item.amount} max={7200} /> : null}
      {step.measure === 'hold' && single(step) ? <Stepper label="distance" unit="kilometres, if you know it" value={metres / 1000} step={0.1} max={100} onChange={(km) => setMetres(Math.round(km * 1000))} /> : null}
      {step.measure === 'distance' ? (
        <>
          <Stepper label="distance" unit={long ? 'kilometres' : 'metres'} value={long ? value / 1000 : value} step={long ? 0.1 : 50} max={long ? 100 : 5000} onChange={(n) => setValue(long ? n * 1000 : n)} />
          <Stepper label="minutes" unit="minutes, if you timed it" value={Math.round((seconds / 60) * 10) / 10} step={long ? 1 : 0.1} max={600} onChange={(m) => setSeconds(Math.round(m * 60))} />
        </>
      ) : null}
      {step.measure === 'attempts' ? (
        <>
          <View>
            <Text kind="count" center accessibilityLiveRegion="polite">{tries.clean}</Text>
            <Text kind="label" tone="soft" center>clean out of {total} {total === 1 ? 'try' : 'tries'}</Text>
          </View>
          <View style={styles.pair}>
            <Button kind="quiet" style={{ flex: 1 }} title="Missed" onPress={() => setTries((t) => ({ ...t, missed: t.missed + 1 }))} />
            <Button kind="quiet" style={{ flex: 1 }} title="Clean" onPress={() => setTries((t) => ({ ...t, clean: t.clean + 1 }))} />
          </View>
          {total ? <Button kind="text" title="Start the count again" onPress={() => setTries({ clean: 0, missed: 0 })} /> : null}
        </>
      ) : null}
      {state === 'failed' ? <Text tone="error" kind="small" center accessibilityLiveRegion="assertive">This set wasn’t saved. Try again.</Text> : null}
      <Button title={label} disabled={empty} busy={state === 'saving'} onPress={() => void save(values())} />
    </View>
  );
}

function Rest({ until, seconds, next, onEnd }: { until: number; seconds: number; next: string; onEnd: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, (until - now) / 1000);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) { tap('success'); onEnd(); }
    }, 250);
    return () => clearInterval(timer);
  }, [until, onEnd]);
  return (
    <View style={{ gap: space.l }}>
      <View>
        <Text kind="count" center accessibilityRole="timer">{clock(Math.ceil(left))}</Text>
        <Text kind="label" tone="soft" center>Rest. Then: {next.replace(/^Save /, '')}</Text>
      </View>
      <Stroke value={1 - left / seconds} />
      <Button kind="quiet" title="Skip the rest" onPress={onEnd} />
    </View>
  );
}

function Hurting({ step, onBack, onDone }: { step: Step; onBack: () => void; onDone: () => void }) {
  const { data: profile } = useRepo((repo) => repo.profile());
  const [chosen, setChosen] = useState<(typeof PARTS)[number]['value'][]>([]);
  const save = async () => {
    if (chosen.length && profile) await (await getRepo()).saveProfile({ pain_areas: [...new Set([...profile.pain_areas, ...chosen])] });
    onDone();
  };
  return (
    <Screen onBack={onBack} title={`Stop ${step.title.toLowerCase()}`} footer={<Button title={chosen.length ? 'Save and skip this exercise' : 'Skip this exercise'} onPress={() => void save()} />}>
      <Text>Don’t train through pain. Tell me where it hurts and I’ll leave out exercises that load it, until you change that in your profile.</Text>
      <View style={{ marginVertical: space.xl }}><Choice multi columns={2} options={PARTS} selected={chosen} onToggle={(v) => setChosen((c) => (c.includes(v) ? c.filter((x) => x !== v) : [...c, v]))} /></View>
      <Text tone="soft">See a doctor if the pain is sharp, if there is swelling, or if it hasn’t improved after a few days. Get help right away for chest pain, fainting or trouble breathing.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden', paddingBottom: space.s },
  work: { marginTop: space.l, borderRadius: radius.l, paddingVertical: space.xl },
  pair: { flexDirection: 'row', gap: space.s },
});

