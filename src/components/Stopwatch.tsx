import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useId, useRef, useState } from 'react';
import { AppState, View } from 'react-native';

import { space } from '@/design/tokens';
import { Button, Stepper, Stroke, tap, Text } from '@/design/ui';
import { clock } from '@/domain/dates';

const COUNT_IN = 3;

/**
 * Times a hold. It counts from the clock, not from ticks, so it stays right when
 * the phone is busy. After stopping, the number can be corrected by hand.
 */
export function Stopwatch({ value, onChange, max = 3600, target }: { value: number; onChange: (seconds: number) => void; max?: number; target?: number }) {
  const long = (target ?? 0) >= 600; // Nobody counts a run in seconds.
  const [phase, setPhase] = useState<'ready' | 'count' | 'run'>('ready');
  const [now, setNow] = useState(0);
  const startedAt = useRef(0);
  const reached = useRef(false);

  const stop = (seconds: number) => { setPhase('ready'); onChange(Math.min(max, Math.round(seconds))); tap('success'); };
  const finish = useRef(stop);
  useEffect(() => { finish.current = stop; });

  useEffect(() => {
    if (phase === 'ready') return;
    const update = () => {
      const passed = (Date.now() - startedAt.current) / 1000;
      if (phase === 'count') {
        if (passed < COUNT_IN) { setNow(COUNT_IN - passed); return; }
        startedAt.current = Date.now();
        reached.current = false;
        setNow(0);
        setPhase('run');
        tap('success');
        return;
      }
      setNow(passed);
      if (target && !reached.current && passed >= target) { reached.current = true; tap('success'); }
      if (passed >= max) finish.current(max);
    };
    const timer = setInterval(update, 100);
    const app = AppState.addEventListener('change', update);
    return () => { clearInterval(timer); app.remove(); };
  }, [phase, target, max]);

  if (phase === 'ready') {
    return (
      <View style={{ gap: space.l }}>
        {long ? <Stepper big label="minutes" unit="minutes" value={Math.round((value / 60) * 10) / 10} max={max / 60} onChange={(n) => onChange(Math.round(n * 60))} />
          : <Stepper big label="seconds" unit="seconds" value={value} max={max} onChange={(n) => onChange(Math.round(n))} />}
        <Button kind="quiet" title={value > 0 ? 'Time it again' : 'Start timer'} onPress={() => { startedAt.current = Date.now(); setNow(COUNT_IN); setPhase('count'); }} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.l }}>
      <Awake />
      <View>
        <Text kind="count" center accessibilityRole="timer">{phase === 'count' ? Math.ceil(now) : long || now >= 60 ? clock(Math.floor(now)) : Math.floor(now)}</Text>
        <Text kind="label" tone="soft" center>{phase === 'count' ? (long ? 'Get ready' : 'Get into position') : target ? (now >= target ? long ? 'Target reached' : 'Target reached. Keep going if it is clean' : `Target: ${clock(target)}`) : 'seconds'}</Text>
      </View>
      <Stroke value={phase === 'count' ? 0 : now / (target ?? max)} />
      <Button kind="quiet" title={phase === 'count' ? 'Cancel' : 'Stop'} onPress={() => (phase === 'count' ? setPhase('ready') : stop(now))} />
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
