import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';

import { ActivityRow, paceFact, SignalLine, signalOf, SPORTS, sportOf, useNow } from '@/components/recording';
import { Waiting } from '@/components/State';
import { Awake } from '@/components/Stopwatch';
import { useRepo, type Activity } from '@/db';
import { useSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, goBack, Screen, Section, Segments, Text, Toggle } from '@/design/ui';
import { clock } from '@/domain/dates';
import { distanceText, metresOf, timeOf, type Position, type Sport, type Track } from '@/domain/track';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';
import { Mo } from '@/mo/Mo';
import { recorder, useRecorder, VOICE } from '@/record';
import { gps, watch } from '@/record/gps';
import type { Access, Snapshot } from '@/record/recorder';

const PROBLEMS: Record<NonNullable<Snapshot['problem']>, string> = {
  denied: 'MOTION may not use your location, so it can’t measure distance. Allow it in the settings, then come back.',
  rough: 'MOTION only gets your approximate place. Turn on “precise location” in the settings, then come back.',
  off: 'Location is turned off on this phone. Turn it on, then come back.',
  failed: 'GPS didn’t start. Try again. If it keeps happening, restart your phone.',
};

export default function Record() {
  const { loaded, activity, track, heard, problem } = useRecorder();
  if (!loaded) return <Waiting />;
  return activity && track ? <Going activity={activity} track={track} heard={heard} problem={problem} /> : <Ready problem={problem} />;
}

/** Whether GPS may be used, and how good it is before the start. */
function useGps() {
  const [access, setAccess] = useState<Access | null>(null);
  const [fix, setFix] = useState<Position | null>(null);
  const check = useCallback((ask: boolean) => gps.access(ask).then(setAccess, () => setAccess('off')), []);
  useEffect(() => {
    void check(false);
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') void check(false); });
    return () => app.remove();
  }, [check]);
  useEffect(() => (access === 'ok' ? watch(setFix) : undefined), [access]);
  return { access, fix, ask: () => check(true) };
}

function Ready({ problem }: { problem: Snapshot['problem'] }) {
  const theme = useTheme();
  const today = useToday();
  const [sport, setSport] = useSetting<Sport>('record_sport', 'run');
  const [autoPause, setAutoPause] = useSetting(`record_auto_pause_${sport}`, sport !== 'skate');
  const [voice, setVoice] = useSetting(VOICE, true);
  const { access, fix, ask } = useGps();
  const [busy, setBusy] = useState(false);
  const now = useNow(access === 'ok');
  const { data: past = [] } = useRepo((repo) => repo.activities(5));
  const wrong = access && access !== 'ok' && access !== 'ask' ? access : access === 'ok' && problem === 'failed' ? problem : null;
  const signal = signalOf(fix, now);

  const start = async () => { setBusy(true); try { await recorder.start(sport, autoPause); } finally { setBusy(false); } };

  return (
    <Screen onBack={goBack} title="Record"
      footer={wrong && wrong !== 'failed' ? <Button title="Try again" onPress={() => void ask()} /> : access === 'ask' ? <Button title="Allow location" onPress={() => void ask()} /> : <Button icon="play" title={`Start ${sport}`} busy={busy || !access} onPress={() => void start()} />}>
      <Segments options={SPORTS} value={sport} onChange={setSport} />
      <View style={styles.hero}>
        <View style={[styles.sun, { backgroundColor: theme.sun }]} />
        <Mo move={sportOf(sport).move} width={200} height={170} />
      </View>
      {wrong ? <Problem kind={wrong} /> : access === 'ask' ? <Text>MOTION needs your location to measure distance. It is only used while you record, and your route stays on this phone.</Text>
        : <SignalLine signal={signal.level === 'none' ? { ...signal, text: 'Looking for GPS. This works best outside' } : signal} />}
      <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
        <Toggle title="Auto-pause" detail={sport === 'skate' ? 'Off is better for tricks, because you stand still in between' : 'Pauses when you stand still'} value={autoPause} onChange={setAutoPause} />
        <Toggle title="Voice" detail="Says your time and pace every kilometre" value={voice} onChange={setVoice} last />
      </Card>
      {Platform.OS === 'web' ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>Keep this page open and the screen on. A browser can’t record in your pocket; the phone app can.</Text> : null}
      {past.length ? <Section title="Your last activities" card>{past.map((a, i) => <ActivityRow key={a.id} activity={a} today={today} last={i === past.length - 1} />)}</Section> : null}
    </Screen>
  );
}

function Problem({ kind }: { kind: NonNullable<Snapshot['problem']> }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: space.xs }}>
      <Text tone="error">{PROBLEMS[kind]}</Text>
      {kind === 'failed' || Platform.OS === 'web' ? null : <Button kind="text" title="Open settings" onPress={() => void Linking.openSettings()} />}
    </View>
  );
}

function Going({ activity, track, heard, problem }: { activity: Activity; track: Track; heard: Snapshot['heard']; problem: Snapshot['problem'] }) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const { sport } = activity;
  const paused = track.state === 'paused';
  const now = useNow(!paused);
  const metres = metresOf(track);
  const ms = timeOf(track, now);
  const pace = paceFact(sport, metres, track.movingMs);
  const signal = signalOf(heard, now);
  const lost = Math.round(track.lostMs / 60_000);

  const act = async (work: () => Promise<unknown>) => { setBusy(true); try { await work(); } finally { setBusy(false); } };
  const finish = () => act(async () => { const id = await recorder.finish(); if (id) router.replace(`/activity/${id}`); });
  const discard = async () => { if (await confirm(`Throw this ${sport} away?`, 'Its time, distance and route are deleted. This can’t be undone.', 'Throw away')) await act(recorder.discard); };

  return (
    <Screen onBack={goBack} footer={paused ? (
      <>
        <Button icon="play" title="Resume" disabled={busy} onPress={() => void act(recorder.resume)} />
        <Button kind="quiet" icon="flag" title="Finish" busy={busy} onPress={() => void finish()} />
      </>
    ) : <Button icon="pause" title="Pause" disabled={busy} onPress={() => void act(recorder.pause)} />}>
      {Platform.OS === 'web' ? <Awake /> : null}
      <View style={[styles.stage, { backgroundColor: theme.stage }]}>
        <Text kind="heading" tone="onStage" center accessibilityLiveRegion="polite">{paused ? 'Paused' : track.state === 'still' ? 'Paused by itself. Move to go on' : sportOf(sport).label}</Text>
        <View accessible accessibilityLabel={`Distance: ${distanceText(metres)} kilometres`}>
          <Text kind="count" tone="onStage" center style={styles.number}>{distanceText(metres)}</Text>
          <Text kind="label" tone="onStageSoft" center>kilometres</Text>
        </View>
        <View style={styles.pair}>
          <Number label="Time" value={clock(Math.floor(ms / 1000))} />
          <Number {...pace} />
        </View>
        {paused ? null : <View style={{ alignItems: 'center' }}><SignalLine onStage signal={signal} /></View>}
      </View>
      <View style={{ gap: space.m, marginTop: space.l }}>
        {problem ? <Problem kind={problem} /> : null}
        {track.state === 'recording' && signal.level === 'none' && !problem ? <Text tone="soft">Time and distance wait until GPS is back.</Text> : null}
        {track.lostMs ? <Text accessibilityLiveRegion="polite">GPS was gone for {lost ? `${lost} ${lost === 1 ? 'minute' : 'minutes'}` : 'a while'}. That part isn’t counted.</Text> : null}
        {paused ? <Button kind="danger" title={`Throw this ${sport} away`} onPress={() => void discard()} /> : null}
      </View>
    </Screen>
  );
}

function Number({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value} ${unit ?? ''}`} style={{ flex: 1 }}>
      <Text kind="label" tone="onStageSoft" center>{label}{unit ? `, ${unit}` : ''}</Text>
      <Text kind="big" tone="onStage" center style={styles.number} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginVertical: space.m, overflow: 'hidden' },
  sun: { position: 'absolute', bottom: -70, width: 210, height: 210, borderRadius: 105 },
  stage: { borderRadius: radius.l, paddingVertical: space.xl, paddingHorizontal: space.l, gap: space.xl, marginTop: space.s },
  pair: { flexDirection: 'row', gap: space.m },
  // Digits of one width, so the numbers don't jump while they count.
  number: { fontVariant: ['tabular-nums'] },
});
