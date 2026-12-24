import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExercisePicker } from '@/components/ExercisePicker';
import { Hero } from '@/components/Hero';
import { Figure } from '@/components/Outdoor';
import { HealthNote } from '@/components/HealthNote';
import { Notice, Waiting } from '@/components/State';
import { areasOf, type Exercise } from '@/content/library';
import { useRepo, type Track } from '@/db';
import { useTheme } from '@/design/theme';
import { gutter, radius, space } from '@/design/tokens';
import { Button, Card, Choice, goBack, Icon, IconButton, Screen, Section, Segments, Stroke, tap, Text, Toggle } from '@/design/ui';
import { useSetting } from '@/db/settings';
import { access, ask, watch, type Access, type Spot } from '@/device/tracking';
import { clock } from '@/domain/dates';
import { allProgress, describePlan, planItem, type History } from '@/domain/today';
import { formatAmount, km } from '@/domain/evidence';
import { kmh, outdoorKind, pace, WORDS } from '@/domain/outings';
import { logStep, runToday } from '@/domain/runPlan';
import { countedSeconds, hasSignal, isAway, isResting, KINDS, speedNow, topSpeed, usesSpeed, type Kind } from '@/domain/track';
import { targetFor } from '@/domain/workouts';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { keep } from '@/lib/keep';
import { discardRecording, finishRecording, pauseRecording, resumeRecording, startRecording, useTrace } from '@/lib/recording';
import { RouteMap } from '@/map/RouteMap';

/** Records a run, walk, ride or skate with GPS. Leaving this screen does not stop it. */
export default function TrackScreen() {
  const params = useLocalSearchParams<{ kind?: Kind; step?: string; session?: string }>();
  const { data: history, error, retry } = useHistory();
  const { data: track } = useRepo((repo) => repo.track());
  const [closing, setClosing] = useState(false);
  if (!history || track === undefined || closing) return <Waiting error={error} retry={retry} />;
  const progress = allProgress(history);
  const day = runToday(history);
  const current = (kind: Kind) => {
    if (kind === 'run' && day) return history.library.find(logStep(day));
    const id = WORDS[kind].ladder; // Walks and rides have no path with steps.
    return id ? history.library.find(progress[id].ladder.steps[progress[id].current].id) : null;
  };
  if (track) return <Recording key={track.id} track={track} history={history} trick={current('skate')!} onClosing={setClosing} />;
  return <Ready first={KINDS.find((k) => k === params.kind) ?? 'run'} history={history} current={current} fixed={params.step} session={params.session ?? null} />;
}

function Ready({ first, history, current, fixed, session }: { first: Kind; history: History; current: (kind: Kind) => Exercise | null; fixed?: string; session: string | null }) {
  const [kind, setKind] = useState(first);
  // On a skateboard you stand still between tricks, and that is part of the session.
  const [autoPause, setAutoPause] = useSetting(`autoPause:${kind}`, kind !== 'skate');
  const [voice, setVoice] = useSetting('voice', true);
  const [state, setState] = useState<Access | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { one } = WORDS[kind];
  const { library } = history;
  const ladderStep = current(kind);
  const asked = fixed ? library.find(fixed) : null; // An old link can name an exercise that is gone, or one that GPS can’t record.
  const choices = asked && outdoorKind(asked) ? [asked] : library.all.filter((e) => outdoorKind(e) === kind && !e.deleted && (!e.ladder || e.id === ladderStep?.id)).sort((a, b) => Number(!!b.ladder) - Number(!!a.ladder));
  const [picked, setPicked] = useState('');
  const step = (choices.find((e) => e.id === picked) ?? choices.find((e) => e.id === ladderStep?.id) ?? choices[0]!).id;

  // Someone may come back from the phone's settings with a different answer.
  useEffect(() => {
    let over = false;
    const look = () => void access().then((now) => { if (!over) setState((was) => (now === 'ask' && was === 'denied' ? was : now)); }, () => { if (!over) setState('ask'); });
    look();
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') look(); });
    return () => { over = true; app.remove(); };
  }, []);
  useEffect(() => (state === 'ok' ? watch(setSpot) : undefined), [state]);

  const allow = async () => { setBusy(true); try { setState(await ask()); } finally { setBusy(false); } };
  const start = async () => {
    setBusy(true);
    setFailed(false);
    try { await startRecording(kind, step, session, autoPause); tap('success'); } catch { setFailed(true); setBusy(false); }
  };
  const good = spot?.accuracy != null && spot.accuracy <= 20;

  return (
    <Screen onBack={goBack}
      top={state === 'ok' ? <View style={[styles.preview, { height: Math.min(width * 0.8, 340), backgroundColor: theme.fill }]}><RouteMap legs={[]} here={spot} label="Map of where you are" /></View> : <Hero move={kind} mood="happy" height={220} />}
      footer={(
        <>
          {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">GPS didn’t start, so nothing is being recorded. Try again.</Text> : null}
          {state === 'ok' ? <Button icon="play" title={`Start ${one}`} busy={busy} onPress={() => void start()} /> : state === 'ask' ? <Button title="Allow location" busy={busy} onPress={() => void allow()} /> : null}
          {state && state !== 'ok' ? <Button kind="text" title="Type it in by hand" onPress={() => (session ? goBack() : router.replace('/log'))} /> : null}
        </>
      )}>
      <Text kind="title" style={{ marginTop: space.xl, marginBottom: space.s }}>Start a {one}</Text>
      {fixed ? null : <View style={{ marginBottom: space.l }}><Segments options={KINDS.map((k) => ({ value: k, label: WORDS[k].title }))} value={kind} onChange={setKind} /></View>}
      {state === 'ok' ? (
        <Text accessibilityLiveRegion="polite">
          {!spot ? 'Finding GPS. This works best outside, with a clear view of the sky.'
            : good ? `GPS is ready, accurate to ${Math.round(spot.accuracy!)} metres.`
              : `GPS is only accurate to ${Math.round(spot.accuracy ?? 0)} metres so far. Wait a moment outside, or the start may be missing.`}
        </Text>
      ) : null}
      <HealthNote exercise={library.find(step)!} history={history} />
      {state === 'ask' ? (
        <View style={{ gap: space.m }}>
          <Text>MOTION needs your location to measure distance, pace and route.</Text>
          <Text>It records only between Start and Finish. Until then, it only shows where you are on this screen.</Text>
          <Text>Recording goes on when you lock the screen or open another app. Your phone shows a sign while it does.</Text>
          <Text>Your route stays on this phone. You can delete it at any time in your profile. The map service sees which area is on the screen, but not your name or your route.</Text>
        </View>
      ) : null}
      {state === 'denied' ? <Notice text="MOTION may not use your location. Allow it in your phone’s settings, then come back here." /> : null}
      {state === 'approximate' ? <Notice text="MOTION only gets your approximate location, which can be kilometres off. Turn on precise location in your phone’s settings, then come back here." /> : null}
      {state === 'off' ? <Notice text="Location is turned off on this phone. Turn it on, then come back here." /> : null}

      {choices.length > 1 && state === 'ok' ? (
        <Section title="What are you doing?">
          <Choice options={choices.map((e) => ({ value: e.id, label: e.title, detail: goalText(e, targetFor(e, history)) }))} selected={[step]} onToggle={setPicked} />
        </Section>
      ) : null}
      {state === 'ok' ? (
        <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
          <Toggle title="Auto-pause" detail="Time stops while you stand still" value={autoPause} onChange={setAutoPause} />
          <Toggle title="Voice" detail={`Says your time and ${usesSpeed(kind) ? 'speed' : 'pace'} every kilometre`} value={voice} onChange={setVoice} last />
        </Card>
      ) : null}
    </Screen>
  );
}

/** What to aim for now. A long goal is reached in steps. */
const goalText = (e: Exercise, amount: number) => (amount < e.rule.amount ? `For now up to ${formatAmount(e, amount)}. The goal is ${formatAmount(e, e.rule.amount)}` : `Target: ${describePlan(e, planItem(e))}`);

const time = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

const BLOCKED = {
  ask: 'MOTION may no longer use your location, so the distance stands still. Allow it in your phone’s settings.',
  denied: 'MOTION may no longer use your location, so the distance stands still. Allow it in your phone’s settings.',
  approximate: 'MOTION only gets your approximate location, so the distance stands still. Turn on precise location in your phone’s settings.',
  off: 'Location was turned off on this phone, so the distance stands still. Turn it on again.',
} as const;

/** Why no position can arrive while recording. Looks every few seconds, because it can change in the middle of a run. */
function useBlocked(on: boolean): Exclude<Access, 'ok'> | null {
  const [state, setState] = useState<Access>('ok');
  useEffect(() => {
    if (!on) return undefined;
    let over = false;
    const look = () => void access().then((now) => { if (!over) setState(now); }, () => undefined);
    look();
    const timer = setInterval(look, 4000);
    return () => { over = true; clearInterval(timer); };
  }, [on]);
  return on && state !== 'ok' ? state : null;
}

function Recording({ track, history, trick, onClosing }: { track: Track; history: History; trick: Exercise; onClosing: (closing: boolean) => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const live = useTrace(track);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const { data: guided } = useRepo(async (repo) => (track.session_id ? repo.session(track.session_id) : null), track.session_id ?? '');
  const { library } = history;
  const { kind, legs } = track;
  const { title: Word, one } = WORDS[kind];
  const step = library.find(track.step_id);
  const on = legs.at(-1)?.ended_at === null;

  const blocked = useBlocked(on);

  if (!live) return <Waiting />;
  const { trace, now, drawn } = live;
  const seconds = countedSeconds(trace, legs, now);
  const speed = speedNow(trace, legs, now);
  const signal = hasSignal(trace, legs, now);
  const average = pace(trace.metres, seconds);
  const top = kind === 'skate' ? topSpeed(trace) : null;
  const resting = isResting(trace, legs);
  // A planned run has its own distance or time.
  const planned = guided?.plan.find((p) => p.step_id === track.step_id);
  const aim = step ? planned?.amount ?? targetFor(step, history) : 0;
  const target = step?.measure === 'distance' ? trace.metres / aim : step?.measure === 'hold' ? seconds / aim : null;

  const attempt = async (work: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setProblem('');
    try { await work(); } catch { setProblem(message); }
    setBusy(false);
  };
  const drop = async () => {
    onClosing(true);
    try { await discardRecording(); goBack(); } catch { onClosing(false); setProblem('This didn’t work. Try again.'); }
  };
  const discard = async () => {
    if (await confirm(`Discard this ${one}?`, 'Its route, time and distance are deleted for good.', 'Discard')) await drop();
  };
  const finish = async () => {
    // Without a distance there is nothing true to save for a run that is measured in metres.
    if (trace.metres < 10 && step?.measure !== 'hold') {
      if (await confirm('GPS measured no distance', `There is nothing to save. Discard this ${one}? You can type it in by hand under Train.`, 'Discard')) await drop();
      return;
    }
    onClosing(true);
    try {
      const id = await finishRecording(step?.title ?? Word);
      tap('success');
      if (id === track.session_id) router.dismissTo(`/session/${id}`);
      else router.replace(`/session/${id}?done=1`);
    } catch { onClosing(false); setProblem('This wasn’t saved. Nothing is lost. Try again.'); }
  };

  if (picking) {
    return <ExercisePicker library={library} title="Which trick?" only={(e) => (e.category === 'skating' || (e.category === 'combos' && areasOf(e).includes('skateboard'))) && e.measure === 'attempts'} onClose={() => setPicking(false)} onPick={(e) => { setChosen(e.id); setPicking(false); }} />;
  }
  const last = trace.points.at(-1);
  const notice = track.stopped_at && !on ? `Recording stopped at ${time(track.stopped_at)}, because your phone closed MOTION. Resume to go on, or finish.`
    : !on ? 'Paused. Moving now isn’t counted.'
      : blocked ? BLOCKED[blocked]
      : isAway(trace) ? `Too fast for a ${one}. This part isn’t counted, neither its distance nor its time.`
      : resting ? 'Paused by itself. Move on and your time runs again.'
      : signal ? ''
        : trace.signal[legs.length - 1] ? 'No GPS signal. Time goes on, and the distance continues when the signal is back.' : 'Finding GPS. Your time is running.';
  const tried = library.find(chosen ?? track.tries.at(-1)?.step_id ?? '') ?? trick;
  const tries = track.tries.find((t) => t.step_id === tried.id);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={styles.map}>
        <RouteMap legs={drawn} here={last} covered={radius.l} label={`Map of your ${one} so far`}>
          <View style={[styles.back, { top: insets.top + space.xs }]}><IconButton filled icon="back" label="Go back. Recording goes on" onPress={goBack} /></View>
        </RouteMap>
      </View>
      <ScrollView style={[styles.panel, { backgroundColor: theme.background }]} contentContainerStyle={styles.inside} showsVerticalScrollIndicator={false}>
        {notice ? <Text kind="label" center tone={(track.stopped_at && !on) || (blocked && on) ? 'error' : 'soft'} accessibilityLiveRegion="polite">{notice}</Text> : null}
        {blocked && on && Platform.OS !== 'web' ? <Button kind="quiet" title="Open the phone’s settings" onPress={() => void Linking.openSettings()} /> : null}
        <View accessible accessibilityLabel={`${km(trace.metres).toFixed(2)} kilometres`}>
          <Text kind="count" center adjustsFontSizeToFit numberOfLines={1}>{km(trace.metres).toFixed(2)}</Text>
          <Text kind="label" tone="soft" center>kilometres</Text>
        </View>
        {target !== null && step ? <Stroke value={target} label={`${step.title}, target ${formatAmount(step, aim)}`} /> : null}
        {planned?.note ? <Text center>{planned.note}</Text> : null}
        <View style={styles.figures}>
          <Figure value={clock(Math.floor(seconds))} label="time" />
          {!usesSpeed(kind) ? (
            <>
              <Figure value={speed && speed > 0.5 ? clock(1000 / speed) : '–'} label="per km now" />
              <Figure value={average ? clock(average) : '–'} label="per km average" />
            </>
          ) : (
            <>
              <Figure value={speed === null ? '–' : (speed * 3.6).toFixed(1)} label="km/h now" />
              {kind === 'ride' ? <Figure value={average ? (3600 / average).toFixed(1) : '–'} label="km/h average" /> : <Figure value={top ? (top * 3.6).toFixed(1) : '–'} label="top km/h" />}
            </>
          )}
        </View>
        {kind === 'skate' ? (
          <View style={{ gap: space.s }}>
            <View style={styles.trick}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Trick: ${tried.title}. Change it`} hitSlop={8} onPress={() => setPicking(true)} style={styles.trickName}>
                <Text kind="strong">{tried.title}</Text>
                <Icon name="next" size={18} color={theme.soft} />
              </Pressable>
              <Text tone="soft" accessibilityLiveRegion="polite">{tries ? `${tries.successes} of ${tries.attempts} clean` : 'No tries yet'}</Text>
            </View>
            <View style={styles.pair}>
              <Button kind="quiet" style={{ flex: 1 }} icon="close" title="Missed" onPress={() => void keep((r) => r.addTry(tried.id, false))} />
              <Button kind="quiet" style={{ flex: 1 }} icon="check" title="Clean" onPress={() => void keep((r) => r.addTry(tried.id, true))} />
            </View>
            {tries ? <Button kind="text" title="Undo the last try" onPress={() => void keep((r) => r.undoTry(tried.id))} /> : null}
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.l) }]}>
        {problem ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">{problem}</Text> : null}
        {on ? <Button icon="pause" title="Pause" busy={busy} onPress={() => void attempt(pauseRecording, 'This didn’t work. Try again.')} /> : (
          <>
            <View style={styles.pair}>
              <Button kind="quiet" style={{ flex: 1 }} title="Resume" busy={busy} onPress={() => void attempt(resumeRecording, 'GPS didn’t start again. Check that location is on and that MOTION may use it, then try again.')} />
              <Button style={{ flex: 1.4 }} title={`Finish ${one}`} disabled={busy} onPress={() => void finish()} />
            </View>
            <Button kind="danger" title={`Discard this ${one}`} disabled={busy} onPress={() => void discard()} />
          </>
        )}
      </View>
    </View>
  );
}

const column = { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: gutter } as const;
const styles = StyleSheet.create({
  preview: { overflow: 'hidden', borderBottomLeftRadius: 40, borderBottomRightRadius: 40 },
  map: { flex: 1, minHeight: 150 },
  back: { position: 'absolute', left: gutter },
  // The panel lies over the lower edge of the map like a sheet.
  panel: { flexGrow: 0, flexShrink: 1, marginTop: -radius.l, borderTopLeftRadius: radius.l, borderTopRightRadius: radius.l },
  inside: { ...column, paddingTop: space.xl, paddingBottom: space.s, gap: space.l },
  figures: { flexDirection: 'row', gap: space.m },
  trick: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m },
  trickName: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  pair: { flexDirection: 'row', gap: space.s },
  footer: { ...column, paddingTop: space.m, gap: space.xs },
});
