import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useId, useRef, useState } from 'react';
import { AppState, useWindowDimensions, View } from 'react-native';

import { ClockRing } from '@/design/Rings';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Stepper, Stroke, tap, Text } from '@/design/ui';
import { clock } from '@/domain/dates';
import { hush, say } from '@/lib/voice';

/** Long enough to put the phone down and get into a handstand or onto a bar. */
const COUNT_IN = 5;
/** Below this, "halfway" and "almost there" would talk over each other. */
const WORTH_SAYING = 20;

/**
 * Times a hold: counts you in, then up. It counts from the clock, not from ticks, so it stays right when the phone is busy.
 * With the voice on, it also says when to go, when half is done and when the target is reached.
 */
function useHold({ target, max, onStop }: { target?: number; max: number; onStop: (seconds: number) => void }) {
  const [phase, setPhase] = useState<'ready' | 'count' | 'run'>('ready');
  const [now, setNow] = useState(0);
  const startedAt = useRef(0);
  const told = useRef({ half: false, target: false });

  const stop = (seconds: number) => { setPhase('ready'); hush(); tap('success'); onStop(Math.min(max, Math.round(seconds))); };
  const finish = useRef(stop);
  useEffect(() => { finish.current = stop; });

  useEffect(() => {
    if (phase === 'ready') return;
    const update = () => {
      const passed = (Date.now() - startedAt.current) / 1000;
      if (phase === 'count') {
        if (passed < COUNT_IN) { setNow(COUNT_IN - passed); return; }
        startedAt.current = Date.now();
        told.current = { half: false, target: false };
        setNow(0);
        setPhase('run');
        tap('success');
        say('Go');
        return;
      }
      setNow(passed);
      if (target && target >= WORTH_SAYING && !told.current.half && passed >= target / 2 && passed < target) { told.current.half = true; say('Halfway'); }
      if (target && !told.current.target && passed >= target) { told.current.target = true; tap('success'); say('Target reached. Stop when you like.'); }
      if (passed >= max) finish.current(max);
    };
    const timer = setInterval(update, 100);
    const app = AppState.addEventListener('change', update);
    return () => { clearInterval(timer); app.remove(); };
  }, [phase, target, max]);

  return {
    phase, now,
    start: () => { startedAt.current = Date.now(); setNow(COUNT_IN); setPhase('count'); say('Get into position'); },
    cancel: () => { setPhase('ready'); hush(); },
    stop: () => stop(now),
  };
}

/** Times something and leaves the number to be corrected by hand. */
export function Stopwatch({ value, onChange, max = 3600, target }: { value: number; onChange: (seconds: number) => void; max?: number; target?: number }) {
  const long = (target ?? 0) >= 600; // Nobody counts a run in seconds.
  const { phase, now, start, cancel, stop } = useHold({ target, max, onStop: onChange });
  if (phase === 'ready') {
    return (
      <View style={{ gap: space.l }}>
        {long ? <Stepper big label="minutes" unit="minutes" value={Math.round((value / 60) * 10) / 10} max={max / 60} onChange={(n) => onChange(Math.round(n * 60))} />
          : <Stepper big label="seconds" unit="seconds" value={value} max={max} onChange={(n) => onChange(Math.round(n))} />}
        <Button kind="quiet" title={value > 0 ? 'Time it again' : 'Start timer'} onPress={start} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.l }}>
      <Awake />
      <View>
        <Text kind="count" center accessibilityRole="timer">{phase === 'count' ? Math.ceil(now) : long || now >= 60 ? clock(Math.floor(now)) : Math.floor(now)}</Text>
        <Text kind="label" tone="soft" center>{phase === 'count' ? (long ? 'Get ready' : 'Get into position') : target ? (now >= target ? 'Target reached' : `Target: ${clock(target)}`) : 'seconds'}</Text>
      </View>
      <Stroke value={phase === 'count' ? 0 : now / (target ?? max)} />
      <Button kind="quiet" title={phase === 'count' ? 'Cancel' : 'Stop'} onPress={phase === 'count' ? cancel : stop} />
    </View>
  );
}

/** On a short phone, pictures and rings shrink so the button stays on the screen. */
export const useShort = () => useWindowDimensions().height < 700;
/** How large the ring around a time is. */
export const ringSize = (short: boolean) => (short ? 132 : 184);

/** One timed set in two taps: start, then stop and save. The ring fills up to the target. */
export function Hold({ target, max, title, busy, onDone, onType }: { target: number; max: number; title: string; busy: boolean; onDone: (seconds: number) => void; onType: () => void }) {
  const theme = useTheme();
  const { phase, now, start, cancel, stop } = useHold({ target, max, onStop: (seconds) => onDone(Math.max(1, seconds)) });
  const short = useShort();
  const ring = ringSize(short);
  const reached = phase === 'run' && now >= target;
  const shown = phase === 'ready' ? target : phase === 'count' ? Math.ceil(now) : Math.floor(now);
  return (
    <View style={{ gap: space.l }}>
      {phase === 'ready' ? null : <Awake />}
      <View style={{ alignSelf: 'center' }}>
        <ClockRing key={phase} from={reached ? 1 : 0} to={phase === 'run' ? 1 : 0} ms={target * 1000} size={ring} color={reached ? theme.hue.food.main : undefined}>
          <Text kind={short ? 'title' : 'big'} center accessibilityRole="timer" tone={phase === 'ready' ? 'soft' : 'ink'}>{shown >= 60 && phase !== 'count' ? clock(shown) : shown}</Text>
          <Text kind="small" tone="soft" center style={{ maxWidth: ring - 48 }}>{phase === 'ready' ? (target >= 60 ? 'minutes' : 'seconds') : phase === 'count' ? 'Get into position' : reached ? 'Target reached' : `of ${target >= 60 ? clock(target) : `${target} seconds`}`}</Text>
        </ClockRing>
      </View>
      {phase === 'ready' ? (
        <View>
          <Button title={title} icon="play" busy={busy} onPress={start} />
          <Button kind="text" title="Type it in instead" onPress={onType} />
        </View>
      ) : phase === 'count' ? <Button kind="quiet" title="Cancel" onPress={cancel} /> : <Button title="Stop and save" onPress={stop} />}
    </View>
  );
}

/** Keeps the screen on while something is being timed. */
export function Awake() {
  const tag = useId();
  useEffect(() => {
    // Some browsers refuse this. Training goes on, the screen just dims as usual.
    const on = activateKeepAwakeAsync(tag).then(() => true, () => false);
    return () => { void on.then((held) => (held ? deactivateKeepAwake(tag) : undefined)).catch(() => undefined); };
  }, [tag]);
  return null;
}
