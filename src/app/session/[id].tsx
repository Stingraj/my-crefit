import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';

import { CameraSet } from '@/components/CameraSet';
import { ExercisePicker } from '@/components/ExercisePicker';
import { Hero, Thumb } from '@/components/Hero';
import { PARTS } from '@/components/questions';
import { SessionReview } from '@/components/SessionReview';
import { Waiting } from '@/components/State';
import { Awake, Hold, ringSize, Stopwatch, useShort } from '@/components/Stopwatch';
import { cameraMove } from '@/content/camera';
import type { Exercise, Library } from '@/content/library';
import { getRepo, useRepo, type PlanItem, type Session, type TrainingSet } from '@/db';
import { ClockRing } from '@/design/Rings';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Card, Choice, goBack, Icon, IconButton, Row, Screen, Section, Stepper, Stroke, tap, Text } from '@/design/ui';
import { canCount } from '@/device/PoseCamera';
import { clock } from '@/domain/dates';
import { amountOf, beats, bestOf, EMPTY_SET, formatAmount, formatBest, oddRun, setText } from '@/domain/evidence';
import { longestRun, outdoorKind } from '@/domain/outings';
import { describePlan, planItem } from '@/domain/today';
import { confirm, isRunRight } from '@/lib/confirm';
import { useSession } from '@/lib/history';
import { keep } from '@/lib/keep';
import { useBackButton } from '@/lib/leave';
import { hush, say, useVoice } from '@/lib/voice';
import type { Mood, MoveName } from '@/mo/Mo';
import { moodOf } from '@/mo/moves';

export default function SessionScreen() {
  const { id, done } = useLocalSearchParams<{ id: string; done?: string }>();
  const { data, error, retry } = useSession(id);
  // Finished while this screen was open, or a moment ago by the recorder, which says so.
  const [going, setGoing] = useState(false);
  if (data?.session && !data.session.finished_at && !going) setGoing(true);
  if (!data) return <Waiting error={error} retry={retry} />;
  if (!data.session) return <Screen onBack={goBack} title="Session"><Text>This session was deleted.</Text></Screen>;
  if (data.session.finished_at) return <SessionReview {...data} session={data.session} justDone={going || !!done} />;
  // An exercise made on another phone may not have arrived here yet.
  const plan = data.session.plan.filter((item) => data.library.find(item.step_id));
  if (!plan.length) return <Screen onBack={goBack} title={data.session.title}><Text>The exercises of this session aren’t on this phone yet. Connect to the internet and open it again.</Text></Screen>;
  return <Player session={{ ...data.session, plan }} sets={data.sets.filter((s) => s.session_id === id)} before={data.sets.filter((s) => s.session_id !== id)} library={data.library} />;
}

const setsFor = (sets: TrainingSet[], item: PlanItem) => sets.filter((s) => s.step_id === item.step_id);
/** A break between two sets: when it began or got longer, when it is over, and how long it is in all. */
type Pause = { from: number; until: number; seconds: number };
const MORE_REST = 15;
type Numbers = Partial<Pick<TrainingSet, 'reps' | 'seconds' | 'metres' | 'attempts' | 'successes' | 'weight_kg' | 'camera_count'>>;

function Player({ session, sets, before, library }: { session: Session; sets: TrainingSet[]; before: TrainingSet[]; library: Library }) {
  const needed = (item: PlanItem) => (library.find(item.step_id)!.perSide ? item.sets * 2 : item.sets);
  // Open on the first exercise that still has sets to do.
  const [wanted, setIndex] = useState(() => Math.max(0, session.plan.findIndex((item) => setsFor(sets, item).length < needed(item))));
  const [pause, setPause] = useState<Pause | null>(null);
  const [rested, setRested] = useState<number | null>(null);
  const [hurting, setHurting] = useState(false);
  /** The plan without what hurts, until it has arrived. The old one must not show up again, not even for a moment. */
  const [coming, setComing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  /** Which finished exercise gets one more set. */
  const [extra, setExtra] = useState<string | null>(null);
  /** What is known about a set before the camera counts it, such as its weight. */
  const [camera, setCamera] = useState<Numbers | null>(null);
  /** Tries the camera left out of a set, because they weren't full reps. */
  const [left, setLeft] = useState<{ step: string; sets: number; tries: number } | null>(null);
  const [voice, setVoice] = useVoice();
  const short = useShort();
  const [failed, setFailed] = useState(false);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const counted = useRef<Numbers | null>(null);
  // An exercise that was just added arrives a moment after it was chosen.
  const index = Math.min(wanted, session.plan.length - 1);
  const item = session.plan[index]!;
  const step = library.find(item.step_id)!;
  // A planned run goes by its name in the plan, such as an easy run of 20 minutes.
  const name = item.note ? session.title : step.title;
  const done = setsFor(sets, item);
  const lastTime = setsFor(before, item).at(-1);
  const last = index === session.plan.length - 1;
  const total = session.plan.reduce((n, p) => n + needed(p), 0);
  const count = session.plan.reduce((n, p) => n + Math.min(needed(p), setsFor(sets, p).length), 0);
  const old = bestOf(step, before);
  const now = bestOf(step, done);
  const record = now && (!old || beats(now, old)) ? `${old ? 'New record' : 'Your first record'}: ${formatBest(step, now)}` : old ? `Record to beat: ${formatBest(step, old)}` : 'No record yet. Your first set makes one.';
  // He cheers for a moment after every set.
  const [cheer, setCheer] = useState(false);
  useEffect(() => { if (!cheer) return; const t = setTimeout(() => setCheer(false), 2200); return () => clearTimeout(t); }, [cheer]);
  const intro = [`${name}.`, `${describePlan(step, item)}.`, item.note ?? step.setup, ...step.cues].filter(Boolean).join(' ');
  // In front of the camera the exercise is known, and only the count is said.
  const filming = useRef(false);
  useEffect(() => { filming.current = !!camera; });
  useEffect(() => { if (voice && !filming.current) say(intro); return hush; }, [voice, intro]);

  const save = async (values: Numbers) => {
    const work = getRepo().then((repo) => repo.addSet({ session_id: session.id, step_id: step.id, position: sets.length, ...EMPTY_SET, rest_seconds: rested, ...values }));
    saving.current = work;
    await work;
    counted.current = null;
    tap('success');
    setCheer(true);
    setRested(null);
    setExtra(null);
    if (item.rest && done.length + 1 < needed(item)) { setPause({ from: Date.now(), until: Date.now() + item.rest * 1000, seconds: item.rest }); say(`Saved. Rest for ${item.rest} seconds.`); }
    else if (done.length + 1 >= needed(item)) say(last ? 'Saved. That was the last exercise.' : 'Saved. This exercise is done.');
  };
  /** Runs before leaving an exercise: waits for a set that is still being written, and keeps tries that were counted but not saved. */
  const leave = (then: (recorded: number) => unknown) => async () => {
    try {
      await saving.current;
      if (counted.current) await save(counted.current);
      setFailed(false);
      await then((await (await getRepo()).sets(session.id)).length);
    } catch { setFailed(true); }
  };
  const close = leave(async (recorded) => {
    if (!recorded) await (await getRepo()).deleteSession(session.id); // Saved sets stay, and Today offers to continue.
    goBack();
  });
  const goTo = (next: number) => { setPause(null); setExtra(null); setRested(null); setHurting(false); setComing(null); setIndex(next); };
  const move = leave(() => { if (!last) goTo(index + 1); });
  const add = async (exercise: Exercise) => {
    const saved = await keep((r) => r.changePlan(session.id, [...session.plan, planItem(exercise)]), 'add');
    if (saved) { setAdding(false); goTo(session.plan.length); }
  };
  /** Ends this exercise and drops every other one that is still to do and loads what hurts. */
  const stopFor = (parts: readonly string[]) => leave(async (recorded) => {
    const saved = await (await getRepo()).sets(session.id);
    const drop = (p: PlanItem) => p === item || library.find(p.step_id)!.loads.some((l) => parts.includes(l));
    const open = (p: PlanItem) => setsFor(saved, p).length < needed(p);
    const plan = session.plan.flatMap((p) => { const n = setsFor(saved, p).length / (needed(p) / p.sets); return !open(p) || !drop(p) ? [p] : n ? [{ ...p, sets: Math.ceil(n) }] : []; });
    const next = plan.findIndex((p) => open(p) && !drop(session.plan.find((x) => x.step_id === p.step_id)!));
    if (next >= 0) { await (await getRepo()).changePlan(session.id, plan); goTo(next); setComing(JSON.stringify(plan)); return; }
    if (recorded) { await (await getRepo()).finishSession(session.id, null); return; }
    await (await getRepo()).deleteSession(session.id);
    goBack();
  })();
  const finish = leave(async (recorded) => {
    if (recorded) { await (await getRepo()).finishSession(session.id, null); tap('success'); return; }
    if (!await confirm('Nothing recorded yet', 'Close this session without saving it?', 'Close')) return;
    await (await getRepo()).deleteSession(session.id);
    goBack();
  });

  const removeLast = async () => {
    const what = single(step) ? 'run' : 'set';
    if (await confirm(`Remove the last ${what}?`, `${setText(step, done.at(-1)!)}. ${outdoorKind(step) ? 'A route that GPS recorded for it is deleted too.' : 'You can do it again.'}`, 'Remove')) await keep((r) => r.deleteSet(done.at(-1)!.id));
  };

  useBackButton(() => void close());

  if (adding) return <ExercisePicker library={library} title="Add an exercise" hide={session.plan.map((p) => p.step_id)} onClose={() => setAdding(false)} onPick={(e) => void add(e)} />;
  if (hurting || (coming && coming !== JSON.stringify(session.plan))) return <Hurting step={step} failed={failed} onBack={() => { setHurting(false); setComing(null); }} onDone={stopFor} />;

  const enough = done.length >= needed(item);
  const filmed = cameraMove(step);
  if (camera && filmed) {
    const counted = async (value: number, partial: number) => {
      await save({ ...camera, ...(step.measure === 'hold' ? { seconds: value } : { reps: value }), camera_count: value });
      setLeft({ step: step.id, sets: done.length + 1, tries: partial });
      setCamera(null);
    };
    return <CameraSet move={filmed} title={name} detail={enough ? 'Extra set' : setName(step, item, done.length)} target={item.amount} onDone={counted} onClose={() => setCamera(null)} />;
  }
  const missed = left?.step === step.id && left.sets === done.length ? left.tries : 0;
  const outdoor = outdoorKind(step);
  const shown: MoveName = cheer ? 'cheer' : pause ? 'idle' : step.move;
  const mood: Mood = cheer ? 'joy' : pause ? 'happy' : moodOf(step.move);
  return (
    <Screen
      onBack={() => void close()}
      top={<Hero move={shown} mood={mood} height={short ? 90 : 184} label={step.own ? undefined : `Mo showing: ${step.title}`} />}
      right={<IconButton filled on={voice} icon={voice ? 'speaker' : 'silent'} label="Coach voice" onPress={() => setVoice(!voice)} />}
      footer={
        <>
          {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">Your last entry wasn’t saved. Try again.</Text> : null}
          {enough || last ? <Button title={last ? 'Finish session' : 'Next exercise'} kind={enough ? 'primary' : 'quiet'} onPress={() => void (last ? finish() : move())} /> : <Button kind="text" title="Skip to the next exercise" onPress={() => void move()} />}
        </>
      }>
      <Awake />
      <View style={styles.parts} accessible accessibilityRole="progressbar" accessibilityLabel={`${count} of ${total} sets done`} accessibilityValue={{ min: 0, max: total, now: count }}>
        {session.plan.map((p) => <View key={p.step_id} style={{ flex: needed(p) }}><Stroke height={8} value={setsFor(sets, p).length / needed(p)} /></View>)}
      </View>
      <Text kind="label" tone="soft" style={{ marginTop: space.m }}>Exercise {index + 1} of {session.plan.length}</Text>
      <Text kind="title">{name}</Text>
      <Text>{targetText(step, item)}</Text>
      {item.note ? <Text style={{ marginTop: space.s }}>{item.note}</Text> : null}
      <Text tone="soft">{record}</Text>
      {lastTime ? <Text tone="soft">Last time: {setText(step, lastTime)}</Text> : null}

      <Card style={styles.work}>
        {outdoor && !enough ? (
          <View style={{ marginBottom: space.xl, gap: space.m }}>
            <Button title="Record it with GPS" icon={outdoor} onPress={() => void leave(() => router.push(`/track?kind=${outdoor}&step=${step.id}&session=${session.id}`))()} />
            <Text tone="soft" center>Or type it in afterwards:</Text>
          </View>
        ) : null}
        {pause ? <Rest key={pause.until} pause={pause} next={`${setName(step, item, done.length)}, ${formatAmount(step, item.amount)}`} onMore={() => setPause({ from: Date.now(), until: pause.until + MORE_REST * 1000, seconds: pause.seconds + MORE_REST })} onEnd={(seconds) => { setRested(seconds); setPause(null); }}>{done.length ? <Correct step={step} set={done.at(-1)!} missed={missed} /> : null}</Rest>
          : enough && extra !== step.id && !outdoor ? <Done step={step} item={item} set={done.at(-1)!} missed={missed} next={last ? null : session.plan[index + 1]!} library={library} onExtra={() => setExtra(step.id)} />
          : <Entry key={`${step.id}-${done.length}`} step={step} item={item} previous={done.at(-1)} weight={(done.at(-1) ?? lastTime)?.weight_kg ?? 0} title={single(step) ? null : enough ? 'Extra set' : setName(step, item, done.length)} label={enough ? (single(step) ? 'Save another run' : 'Save an extra set') : nextLabel(step, done.length)} counted={counted} quiet={!!outdoor} longest={longestRun([...before, ...sets], library)} onCamera={filmed && canCount() ? setCamera : undefined} onSave={save} />}
      </Card>

      {done.length ? (
        <Section title="Saved" card action={<Button kind="text" title={single(step) ? 'Remove last run' : 'Remove last set'} onPress={() => void removeLast()} />}>
          {done.map((set, i) => <Row key={set.id} title={step.perSide ? `Set ${Math.floor(i / 2) + 1}, ${i % 2 ? 'right' : 'left'} side` : `${single(step) ? 'Run' : 'Set'} ${i + 1}`} value={setText(step, set)} last={i === done.length - 1} />)}
        </Section>
      ) : null}

      {step.setup || step.cues.length ? (
        <Section title="How to do it"><Card>
          {step.setup && !item.note ? <Text>{step.setup}</Text> : null}
          {step.cues.length ? <View style={{ gap: space.s, marginTop: space.m }}>{step.cues.map((cue) => <Text key={cue} kind="strong">{cue}</Text>)}</View> : null}
          {step.mistake ? <Text style={{ marginTop: space.m }}>Most common mistake: {small(step.mistake)}</Text> : null}
          {step.caution ? <Text style={{ marginTop: space.m }} tone="error">{step.caution}</Text> : null}
        </Card></Section>
      ) : null}
      <Section title="Adjust it">
        {step.easier ? <Text>Easier: {small(step.easier)}</Text> : null}
        {step.harder ? <Text style={{ marginTop: space.s }}>Harder: {small(step.harder)}</Text> : null}
        <Button kind="quiet" icon="plus" style={{ marginTop: space.l }} title="Add an exercise" onPress={() => void leave(() => setAdding(true))()} />
        <Button kind="danger" style={{ marginTop: space.s }} title="Something hurts" onPress={() => { setPause(null); setHurting(true); }} />
      </Section>
    </Screen>
  );
}

const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const targetText = (step: Exercise, item: PlanItem) => `Target: ${step.measure === 'attempts' ? `${step.rule.amount} clean out of ${step.rule.tries} tries` : describePlan(step, item)}`;
/** Runs that are one long effort, not sets. */
const single = (step: Exercise) => step.move === 'run' && step.rule.sets === 1;
function nextLabel(step: Exercise, done: number): string {
  if (single(step)) return 'Save this run';
  if (step.measure === 'attempts') return 'Save these tries';
  return step.perSide ? `Save set ${Math.floor(done / 2) + 1}, ${done % 2 ? 'right' : 'left'} side` : `Save set ${done + 1}`;
}
/** Which set comes now, such as "Set 2 of 3, left side". */
function setName(step: Exercise, item: PlanItem, done: number): string {
  if (step.measure === 'attempts') return 'Your tries';
  return `Set ${Math.floor(done / (step.perSide ? 2 : 1)) + 1} of ${item.sets}${step.perSide ? `, ${done % 2 ? 'right' : 'left'} side` : ''}`;
}

function Entry({ step, item, previous, weight: startWeight, title, label, counted, quiet, longest, onCamera, onSave }: { step: Exercise; item: PlanItem; previous?: TrainingSet; weight: number; title: string | null; label: string; counted: RefObject<Numbers | null>; quiet?: boolean; /** The longest run so far, in metres. */ longest: number; /** Lets the camera count this set. */ onCamera?: (known: Numbers) => void; onSave: (v: Numbers) => Promise<void> }) {
  const long = step.measure === 'distance' && item.amount >= 1000;
  const [value, setValue] = useState(() => (step.measure === 'hold' ? 0 : step.measure === 'attempts' ? 0 : previous ? amountOf(step, previous) : item.amount));
  const [tries, setTries] = useState({ clean: 0, missed: 0 });
  const [seconds, setSeconds] = useState(0);
  const [metres, setMetres] = useState(0);
  const [weight, setWeight] = useState(startWeight);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  // Holds are timed. Someone who used another clock can type the seconds in.
  const [typing, setTyping] = useState(false);
  const timed = step.measure === 'hold' && !single(step) && !typing;
  const save = async (values: Numbers) => {
    if (!await isRunRight(oddRun(step, { metres: null, seconds: null, ...values }, longest))) return;
    setState('saving');
    try { await onSave(values); setState('idle'); } catch { setState('failed'); if (timed) setTyping(true); } // The time stays, ready to be saved again.
  };
  const total = tries.clean + tries.missed;
  // Every try was tapped by hand, so none may get lost when the exercise is left early.
  useEffect(() => {
    counted.current = total ? { attempts: total, successes: tries.clean } : null;
    return () => { counted.current = null; };
  }, [counted, total, tries.clean]);
  const empty = step.measure === 'attempts' ? total === 0 : value <= 0;
  const values = (): Numbers => ({ ...(step.weighted && { weight_kg: weight || null }), ...amounts() });
  const amounts = (): Numbers => step.measure === 'reps' ? { reps: value } : step.measure === 'hold' ? { seconds: value, metres: metres || null }
    : step.measure === 'distance' ? { metres: Math.round(value), seconds: seconds || null } : { attempts: total, successes: tries.clean };

  return (
    <View style={{ gap: space.l }}>
      {title ? <Text kind="heading" center>{title}</Text> : null}
      {step.measure === 'reps' ? <Stepper big label="reps" unit="clean reps" value={value} max={500} onChange={(n) => setValue(Math.round(n))} /> : null}
      {step.weighted ? <Stepper label="kilograms" unit="kilograms" value={weight} step={2.5} max={1000} onChange={setWeight} /> : null}
      {timed ? <Hold target={item.amount} max={7200} title={label.replace(/^Save/, 'Start')} busy={state === 'saving'} onType={() => { setValue(item.amount); setTyping(true); }} onDone={(seconds) => { setValue(seconds); void save({ ...(step.weighted && { weight_kg: weight || null }), seconds }); }} /> : null}
      {typing ? <Stepper big label="seconds" unit="seconds" value={value} max={7200} onChange={(n) => setValue(Math.round(n))} /> : null}
      {step.measure === 'hold' && single(step) ? <Stopwatch value={value} onChange={setValue} target={item.amount} max={7200} /> : null}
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
      {timed ? null : <Button kind={quiet ? 'quiet' : 'primary'} title={label} disabled={empty} busy={state === 'saving'} onPress={() => void save(values())} />}
      {typing ? <Button kind="text" title="Use the timer" onPress={() => setTyping(false)} /> : null}
      {onCamera ? <Button kind="quiet" icon="camera" title="Use the camera (beta)" onPress={() => onCamera({ ...(step.weighted && { weight_kg: weight || null }) })} /> : null}
    </View>
  );
}

/** A break with a ring that empties. The set before it can be corrected here, where there is time for it. */
function Rest({ pause, next, onMore, onEnd, children }: { pause: Pause; next: string; onMore: () => void; onEnd: (rested: number) => void; children: ReactNode }) {
  const short = useShort();
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((pause.until - now) / 1000));
  const end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  const said = useRef(Infinity);
  useEffect(() => {
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      if (at >= pause.until) { tap('success'); say(`Next: ${next}`); end.current(pause.seconds); return; }
      // The last three seconds can be felt, so nobody has to look at the phone.
      const seconds = Math.ceil((pause.until - at) / 1000);
      if (seconds <= 3 && seconds < said.current) { said.current = seconds; bump('tick'); }
    }, 200);
    return () => clearInterval(timer);
  }, [pause, next]);
  const total = pause.seconds * 1000;
  return (
    <View style={{ gap: space.m }}>
      <View style={{ alignSelf: 'center' }}>
        <ClockRing from={(pause.until - pause.from) / total} to={0} ms={pause.until - pause.from} size={ringSize(short)}>
          <Text kind={short ? 'title' : 'big'} center accessibilityRole="timer">{clock(left)}</Text>
          <Text kind="small" tone="soft" center>Rest</Text>
        </ClockRing>
      </View>
      <Text kind="strong" center>Next: {next}</Text>
      <View style={styles.pair}>
        <Button kind="quiet" small={short} style={{ flex: 1 }} title={`+${MORE_REST} s`} onPress={onMore} />
        <Button kind="quiet" small={short} style={{ flex: 2 }} title="Skip the rest" onPress={() => onEnd(Math.max(0, Math.round(pause.seconds - (pause.until - Date.now()) / 1000)))} />
      </View>
      {children}
    </View>
  );
}

/** Corrects the set that was just saved, for example by the seconds it took to reach the phone. */
function Correct({ step, set, missed }: { step: Exercise; set: TrainingSet; /** Tries the camera didn't count. */ missed: number }) {
  if (step.measure !== 'reps' && step.measure !== 'hold') return null;
  const by = (n: number) => () => void keep((r) => r.correctSet(set.id, step.measure === 'reps' ? { reps: n } : { seconds: n }));
  const unit = step.measure === 'reps' ? 'rep' : 'second';
  return (
    <View>
      <View style={styles.correct}>
        <IconButton icon="minus" label={`One ${unit} less`} onPress={by(-1)} />
        <Text kind="strong" center accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>Saved: {setText(step, set)}</Text>
        <IconButton icon="plus" label={`One ${unit} more`} onPress={by(1)} />
      </View>
      {set.camera_count === null ? null : <Text kind="small" tone="soft" center>{missed ? `${missed} more ${missed === 1 ? 'try wasn’t a full rep' : 'tries weren’t full reps'}. ` : ''}The camera counted this set. Correct it if it’s wrong.</Text>}
    </View>
  );
}

/** All sets of an exercise are saved. Shows what comes next, so the footer's button needs no thinking. */
function Done({ step, item, set, missed, next, library, onExtra }: { step: Exercise; item: PlanItem; set: TrainingSet; missed: number; next: PlanItem | null; library: Library; onExtra: () => void }) {
  const theme = useTheme();
  const coming = next ? library.find(next.step_id)! : null;
  return (
    <View style={{ gap: space.l }}>
      <View style={{ alignItems: 'center', gap: space.s }}>
        <View style={[styles.tick, { backgroundColor: theme.hue.food.tint }]}><Icon name="check" size={34} color={theme.hue.food.text} width={3} /></View>
        <Text kind="heading" center>{item.sets === 1 || step.measure === 'attempts' ? `${step.title} is done` : `All ${item.sets} sets done`}</Text>
      </View>
      <Correct step={step} set={set} missed={missed} />
      {next && coming ? (
        <View style={[styles.coming, { backgroundColor: theme.fill }]}>
          <Thumb move={coming.move} size={56} />
          <View style={{ flex: 1 }}><Text kind="small" tone="soft">Next</Text><Text kind="strong">{coming.title}</Text><Text kind="small" tone="soft">{describePlan(coming, next)}</Text></View>
        </View>
      ) : <Text center tone="soft">That was the last exercise.</Text>}
      <Button kind="text" title="Do an extra set" onPress={onExtra} />
    </View>
  );
}

function Hurting({ step, failed, onBack, onDone }: { step: Exercise; failed: boolean; onBack: () => void; onDone: (parts: readonly string[]) => Promise<void> }) {
  const { data: profile } = useRepo((repo) => repo.profile());
  useBackButton(onBack);
  const [chosen, setChosen] = useState<(typeof PARTS)[number]['value'][]>([]);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const save = async () => {
    setState('busy');
    try {
      if (chosen.length && profile) await (await getRepo()).saveProfile({ pain_areas: [...new Set([...profile.pain_areas, ...chosen])] });
      await onDone(chosen);
    } catch { setState('failed'); }
  };
  const wrong = failed || state === 'failed';
  return (
    <Screen onBack={onBack} title={`Stop ${step.title.toLowerCase()}`} footer={
      <>
        {wrong ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">That wasn’t saved. Try again.</Text> : null}
        <Button title={chosen.length ? 'Save and skip this exercise' : 'Skip this exercise'} busy={state === 'busy' && !wrong} disabled={!profile} onPress={() => void save()} />
      </>
    }>
      <Text>Don’t train through pain. Tell me where it hurts and I’ll leave out exercises that load it, until you change that in your profile.</Text>
      <View style={{ marginVertical: space.xl }}><Choice multi columns={2} options={PARTS} selected={chosen} onToggle={(v) => setChosen((c) => (c.includes(v) ? c.filter((x) => x !== v) : [...c, v]))} /></View>
      <Text tone="soft">See a doctor if the pain is sharp, if there is swelling, or if it hasn’t improved after a few days. Get help right away for chest pain, fainting or trouble breathing.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  parts: { flexDirection: 'row', gap: 4, marginTop: space.l },
  work: { marginTop: space.l, borderRadius: radius.l, paddingVertical: space.xl },
  pair: { flexDirection: 'row', gap: space.s },
  correct: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s },
  tick: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  coming: { flexDirection: 'row', alignItems: 'center', gap: space.m, borderRadius: radius.m, padding: space.m },
});

