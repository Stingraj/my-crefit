import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CameraSet } from '@/components/CameraSet';
import { Stopwatch } from '@/components/Stopwatch';
import { getRepo } from '@/db';
import { getSetting, setSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, Choice, goBack, Screen, Stepper, Stroke, Text } from '@/design/ui';
import { canCount } from '@/device/PoseCamera';
import { TESTS, type Result, type TestId } from '@/domain/bodyCheck';
import type { CameraMove } from '@/domain/repCount';
import { confirm } from '@/lib/confirm';
import { Mo } from '@/mo/Mo';

type Draft = { step: number; results: Result[] };
const DRAFT = 'body_check_draft';
/** The tests the camera can count. */
const FILMED: Partial<Record<TestId, CameraMove>> = { push_ups: 'pushup', plank: 'plank' };

export default function BodyCheckFlow() {
  const theme = useTheme();
  // Answers are kept while you go, so a phone call does not cost you the test.
  const [draft, setDraft] = useState<Draft>(() => getSetting<Draft>(DRAFT, { step: -1, results: [] }));
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const keep = (next: Draft) => { setDraft(next); void setSetting(DRAFT, next); };
  const leave = async () => {
    if (draft.step < 0 || await confirm('Leave the Body Check?', 'Your answers so far are kept. You can continue later.', 'Leave')) goBack();
  };

  const answer = async (result: Result) => {
    const results = [...draft.results.filter((r) => r.test !== result.test), result];
    if (draft.step < TESTS.length - 1) { keep({ step: draft.step + 1, results }); return; }
    setSaving(true);
    setFailed(false);
    try {
      const id = await (await getRepo()).saveBodyCheck(results);
      await setSetting(DRAFT, null);
      router.replace(`/body-check/${id}`);
    } catch {
      setSaving(false);
      setFailed(true);
    }
  };

  if (draft.step < 0) {
    return (
      <Screen onBack={goBack} title="Body Check" footer={<Button title="Start the first test" onPress={() => keep({ step: 0, results: [] })} />}>
        <View style={{ alignItems: 'center', marginVertical: space.l, borderRadius: radius.l, overflow: 'hidden', backgroundColor: theme.sun }}><Mo move="overheadSquat" mood="focus" width={280} height={220} label="Mo doing an overhead squat" /></View>
        <Card style={{ gap: space.m }}>
          <Text>Eleven short tests of strength, balance and movement. They take about eight minutes, plus an optional kilometre outside.</Text>
          <Text>You do each test and enter the result yourself. I turn it into a starting level for eight areas and find the two that hold you back most.</Text>
          <Text>Warm up for a few minutes first. Clear some floor space, and stay near a wall for balance.</Text>
          <Text tone="soft">This is a training guide, not a medical test. It never scores how you look. Stop any test that hurts.</Text>
        </Card>
      </Screen>
    );
  }

  const test = TESTS[draft.step]!;
  return (
    <TestScreen key={test.id} index={draft.step} saving={saving} failed={failed} previous={draft.results.find((r) => r.test === test.id)}
      onAnswer={(r) => void answer(r)} onBack={() => (draft.step === 0 ? void leave() : keep({ ...draft, step: draft.step - 1 }))} onLeave={() => void leave()} />
  );
}

function TestScreen({ index, previous, saving, failed, onAnswer, onBack, onLeave }: {
  index: number; previous?: Result; saving: boolean; failed: boolean; onAnswer: (r: Result) => void; onBack: () => void; onLeave: () => void;
}) {
  const theme = useTheme();
  const test = TESTS[index]!;
  const start: Record<string, number | null> = { choice: null, seconds: 0, reps: 0, time: 420, many: 0 };
  const [value, setValue] = useState<number | null>(previous?.value ?? start[test.input] ?? null);
  const send = (v: number | null, pain = false) => onAnswer({ test: test.id as TestId, value: v, pain });
  const last = index === TESTS.length - 1;
  const [camera, setCamera] = useState(false);
  const move = canCount() ? FILMED[test.id as TestId] : undefined;
  // The number comes back to this page, where it can be corrected before it is saved.
  if (camera && move) return <CameraSet move={move} title={test.title} onDone={async (n) => { setValue(test.input === 'seconds' ? Math.min(n, test.max) : n); setCamera(false); }} onClose={() => setCamera(false)} />;

  return (
    <Screen onBack={onBack} right={<Button kind="text" title="Leave" onPress={onLeave} />}
      footer={
        <>
          {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">Your Body Check wasn’t saved. Your answers are still here, so try again.</Text> : null}
          <Button title={last ? 'Save and see my levels' : 'Save and continue'} busy={saving} disabled={value === null} onPress={() => send(value)} />
          <View style={{ flexDirection: 'row' }}>
            {test.loads.length ? <Button kind="text" style={{ flex: 1 }} title="This hurts" onPress={() => send(null, true)} /> : null}
            {test.input !== 'many' ? <Button kind="text" style={{ flex: 1 }} title={test.optional ?? 'Skip this test'} onPress={() => send(null)} /> : null}
          </View>
        </>
      }>
      <Stroke value={(index + 1) / TESTS.length} label={`Test ${index + 1} of ${TESTS.length}`} />
      <View style={{ alignItems: 'center', marginTop: space.m, borderRadius: radius.l, overflow: 'hidden', backgroundColor: theme.sun }}><Mo move={test.move} mood="focus" width={280} height={test.input === 'choice' ? 150 : 180} label={`Mo showing: ${test.title}`} /></View>
      <Text kind="title" style={{ marginTop: space.m }}>{test.title}</Text>
      <Text style={{ marginTop: space.xs, marginBottom: space.l }}>{test.how}{test.cues.length ? ` ${test.cues.join('. ')}.` : ''}</Text>

      {test.input === 'choice' ? <Choice options={test.options} selected={value === null ? [] : [value]} onToggle={setValue} /> : null}
      {test.input === 'many' ? <Choice multi options={test.options} selected={test.options.filter((o) => (value ?? 0) & o.value).map((o) => o.value)} onToggle={(bit) => setValue((value ?? 0) ^ bit)} /> : null}
      {test.input === 'reps' ? <Stepper big label={test.title} unit="clean reps" value={value ?? 0} max={300} onChange={(n) => setValue(Math.round(n))} /> : null}
      {test.input === 'seconds' ? <Stopwatch value={value ?? 0} max={test.max} onChange={setValue} /> : null}
      {move ? <Button kind="quiet" icon="camera" style={{ marginTop: space.l }} title="Use the camera (beta)" onPress={() => setCamera(true)} /> : null}
      {test.input === 'time' ? (
        <View style={{ gap: space.l }}>
          <Stepper label="minutes" unit="minutes" value={Math.floor((value ?? 0) / 60)} min={2} max={30} onChange={(m) => setValue(Math.round(m) * 60 + ((value ?? 0) % 60))} />
          <Stepper label="seconds" unit="seconds" value={(value ?? 0) % 60} step={5} max={59} onChange={(s) => setValue(Math.floor((value ?? 0) / 60) * 60 + Math.round(s))} />
        </View>
      ) : null}
    </Screen>
  );
}
