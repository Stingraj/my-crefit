import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Notice } from '@/components/State';
import { Awake } from '@/components/Stopwatch';
import { FULL, PLACES } from '@/content/camera';
import { getSetting, setSetting, useSetting } from '@/db/settings';
import { useTheme } from '@/design/theme';
import { gutter, radius, space } from '@/design/tokens';
import { Button, Card, IconButton, Screen, tap, Text, Toggle } from '@/design/ui';
import { PoseCamera, type CameraProblem } from '@/device/PoseCamera';
import { clock } from '@/domain/dates';
import { type Body, callOut, type CameraMove, type Count, hintText, startCount, watch } from '@/domain/repCount';
import { confirm } from '@/lib/confirm';
import { useBackButton } from '@/lib/leave';
import { hush, say, useVoice } from '@/lib/voice';

type Props = {
  move: CameraMove;
  title: string;
  /** Such as "Set 2 of 3". */
  detail?: string;
  /** Reps, or seconds for a plank. Without one it is as many as possible. */
  target?: number;
  /** Saves what was counted. `partial` is how many tries were left out. */
  onDone: (value: number, partial: number) => Promise<void>;
  onClose: () => void;
};
const PLACED = 'camera_placed';
/** Loading the body model takes a few seconds. After this long, something is wrong. */
const SLOW = 15_000;
const valueOf = (count: Count) => (count.move === 'plank' ? count.seconds : count.reps);

/** One set that the camera counts: where to put the phone, then the live count. The set ends by itself when the position is left. */
export function CameraSet(props: Props) {
  // The guide comes up by itself once for each kind of exercise. After that it waits behind the question mark.
  const [guide, setGuide] = useState(() => !getSetting<CameraMove[]>(PLACED, []).includes(props.move));
  // A new number starts the count from zero.
  const [round, setRound] = useState(0);
  if (guide) {
    const open = () => { void setSetting(PLACED, [...new Set([...getSetting<CameraMove[]>(PLACED, []), props.move])]); setGuide(false); };
    return <Guide {...props} onOpen={open} />;
  }
  return <Live key={round} {...props} onGuide={() => setGuide(true)} onAgain={() => setRound((n) => n + 1)} />;
}

function Guide({ move, onOpen, onClose }: Props & { onOpen: () => void }) {
  const theme = useTheme();
  const [voice, setVoice] = useVoice();
  useBackButton(onClose);
  return (
    <Screen onBack={onClose} title={move === 'plank' ? 'Time it with the camera' : 'Count with the camera'}
      footer={<><Button title="Open the camera" icon="camera" onPress={onOpen} /><Button kind="text" title={move === 'plank' ? 'Use the timer instead' : 'Count it myself'} onPress={onClose} /></>}>
      <View style={{ gap: space.m, marginTop: space.s }}>
        {PLACES[move].map((place, i) => (
          <View key={place} style={styles.place}>
            <View style={[styles.number, { backgroundColor: theme.hue.train.tint }]}><Text kind="strong" style={{ color: theme.hue.train.text }}>{i + 1}</Text></View>
            <Text style={{ flex: 1 }}>{place}</Text>
          </View>
        ))}
      </View>
      <Card style={{ marginTop: space.xl, paddingVertical: space.xs }}>
        <Toggle title={move === 'plank' ? 'Tell me the time' : 'Count out loud'} detail="So you don’t have to look at the phone" value={voice} onChange={setVoice} last />
      </Card>
      <Text style={{ marginTop: space.xl }}>{FULL[move]} You can correct the number afterwards.</Text>
      <Text style={{ marginTop: space.m }}>This is a beta. It was tested with videos and not yet on real phones, so count along and keep an eye on the number.</Text>
      <Text tone="soft" style={{ marginTop: space.m }}>The picture is looked at on this phone and forgotten at once. Nothing is recorded or sent.</Text>
    </Screen>
  );
}

const PROBLEMS: Record<Exclude<CameraProblem, 'denied'>, string> = {
  camera: 'The camera didn’t start. Close other apps that use it, then try again. If it keeps happening, count this set yourself.',
  model: 'This phone can’t run the body tracking. Count this set yourself.',
};

function Live({ move, title, detail, target, onDone, onClose, onGuide, onAgain }: Props & { onGuide: () => void; onAgain: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [voice, setVoice] = useVoice();
  const [front, setFront] = useSetting('camera_front', true);
  const [shown, setShown] = useState(() => startCount(move));
  const count = useRef(shown);
  const said = useRef({ hint: -Infinity });
  const [state, setState] = useState<'live' | 'saving' | 'failed' | 'nothing'>('live');
  const [problem, setProblem] = useState<CameraProblem | null>(null);
  /** Waiting for permission, loading the model, or showing pictures. */
  const [camera, setCamera] = useState<'asking' | 'loading' | 'on'>('asking');
  const value = valueOf(shown);
  const plank = move === 'plank';
  const unit = plank ? 'seconds' : 'reps';

  const save = async (result: Count) => {
    if (!valueOf(result)) { setState('nothing'); return; }
    setState('saving');
    try { await onDone(valueOf(result), result.partial); } catch { setState('failed'); }
  };
  const finish = useRef(save);
  useEffect(() => { finish.current = save; });

  const onBody = useCallback((body: Body | null, at: number) => {
    setCamera('on');
    const before = count.current;
    if (before.stage === 'done') return;
    const now = watch(before, body, at);
    count.current = now;
    const call = callOut(before, now, target, at, said.current);
    if (call) { say(call.say); if (call.hint) said.current = { hint: at }; }
    if (now.reps !== before.reps || now.partial !== before.partial || now.seconds !== before.seconds || now.hint !== before.hint || now.stage !== before.stage) setShown(now);
    if (now.stage === 'done') void finish.current(now);
  }, [target]);
  /** Ends the count at once, so no picture that arrives while saving changes it. */
  const stop = () => { count.current = { ...count.current, stage: 'done' }; setShown(count.current); tap('success'); void save(count.current); };
  /** Asks first when reps would be lost. */
  const leave = async (then: () => void) => {
    if (state === 'saving') return;
    if (value && !await confirm(plank ? 'Leave without this time?' : value === 1 ? 'Leave without this rep?' : `Leave without these ${value} reps?`, plank || value === 1 ? 'It won’t be saved.' : 'They won’t be saved.', 'Leave')) return;
    hush();
    then();
  };
  useBackButton(() => void leave(onClose));
  const ready = useCallback(() => setCamera('loading'), []);
  /** When the camera breaks down in the middle of a set, what it counted until then is saved. */
  const broken = useCallback((what: CameraProblem) => {
    if (count.current.stage === 'done') return;
    if (!valueOf(count.current)) { setProblem(what); return; }
    count.current = { ...count.current, stage: 'done' };
    void finish.current(count.current);
  }, []);
  useEffect(() => { if (camera !== 'loading') return; const late = setTimeout(() => setProblem('camera'), SLOW); return () => clearTimeout(late); }, [camera]);

  if (problem || state === 'nothing') {
    const hopeless = problem === 'model';
    return (
      <Screen onBack={onClose} title={problem ? 'No camera' : plank ? 'No plank found' : 'No full rep counted'}
        footer={<>{hopeless ? null : <Button title="Try again" onPress={onAgain} />}<Button kind={hopeless ? 'primary' : 'text'} title={plank ? 'Use the timer instead' : 'Count it myself'} onPress={onClose} /></>}>
        {problem === 'denied' ? <Notice text="MOTION may not use the camera. Allow it in your phone’s settings, then come back here." /> : problem ? <Text>{PROBLEMS[problem]}</Text> : (
          <>
            <Text>{shown.partial ? `I saw ${shown.partial} ${shown.partial === 1 ? 'try' : 'tries'}, but none that was a full one.` : 'I didn’t see the exercise clearly.'} {FULL[move]}</Text>
            <Button kind="text" title="Where to put the phone" style={{ marginTop: space.l }} onPress={onGuide} />
          </>
        )}
      </Screen>
    );
  }

  const status = state === 'saving' ? 'Saving' : state === 'failed' ? 'That wasn’t saved' : camera !== 'on' ? 'Starting the camera' : shown.hint ? hintText(move, shown.hint) : shown.stage === 'waiting' ? 'Hold still for a moment' : target && value >= target ? 'Target reached' : plank ? 'Hold it' : 'Counting';
  const figure = plank && value >= 60 ? clock(value) : String(value);
  return (
    <View style={[styles.flex, { backgroundColor: theme.stage, paddingTop: insets.top }]}>
      <Awake />
      <View style={styles.bar}>
        <IconButton filled icon="close" label="Leave the camera" onPress={() => void leave(onClose)} />
        <View style={{ flex: 1 }}>
          <Text kind="strong" tone="onStage" numberOfLines={1}>{title}</Text>
          {detail ? <Text kind="small" tone="onStageSoft" numberOfLines={1}>{detail}</Text> : null}
        </View>
        <IconButton filled icon="help" label="Where to put the phone" onPress={() => void leave(onGuide)} />
        <IconButton filled icon="repeat" label={front ? 'Use the back camera' : 'Use the front camera'} onPress={() => setFront(!front)} />
        <IconButton filled on={voice} icon={voice ? 'speaker' : 'silent'} label="Coach voice" onPress={() => setVoice(!voice)} />
      </View>
      {/* The camera fills this from side to side. Taller than 16 to 9, it would cut off hands and feet. */}
      <PoseCamera front={front} color={theme.accent} style={[styles.picture, { maxHeight: (width * 16) / 9 }]} onBody={onBody} onReady={ready} onProblem={broken} />
      <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, space.l) }]}>
        {/* Large enough to read from two metres away. */}
        <Text kind="title" tone="onStage" numberOfLines={3} style={styles.status} accessibilityLiveRegion="polite">{status}</Text>
        <View style={styles.numbers}>
          <Text kind="count" tone="onStage" style={styles.figure} accessibilityLabel={`${value} ${unit}`}>{figure}</Text>
          <Text kind="heading" tone="onStageSoft" style={{ flexShrink: 1, paddingBottom: space.m }}>{!target ? (plank && value >= 60 ? 'minutes' : unit) : plank && target >= 60 ? `of ${clock(target)}` : `of ${target} ${unit}`}{shown.partial ? `, ${shown.partial} not counted` : ''}</Text>
        </View>
        {state === 'failed' ? <Button title="Save again" onPress={() => void save(count.current)} /> : <Button title={value ? 'Finish set' : 'Stop'} busy={state === 'saving'} onPress={stop} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  place: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  number: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: gutter, paddingVertical: space.s },
  picture: { flex: 1, width: '100%', overflow: 'hidden', borderRadius: radius.m, backgroundColor: '#000' },
  panel: { paddingHorizontal: gutter, paddingTop: space.m, marginTop: 'auto' },
  status: { fontSize: 28, lineHeight: 33, minHeight: 66 },
  numbers: { flexDirection: 'row', alignItems: 'flex-end', gap: space.m, marginBottom: space.s },
  figure: { fontSize: 104, lineHeight: 112 },
});
