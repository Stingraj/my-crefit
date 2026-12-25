import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Image, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import type { WearId } from '@/content/wardrobe';
import type { MouthShape } from '@/domain/mouth';
import { useTheme } from '@/design/theme';
import { bump } from '@/design/touch';

import { MoView } from './MoView';
import type { MoveName } from './moves';
import { useOutfit } from './outfit';
import { FACES, PICTURES } from './pictures';
import { Stage, type Mood } from './stage';
import { WEAR_PICTURES } from './wearPictures';

export type { Mood, MoveName };
export type ViewProps = { stage: Stage; running: boolean; width: number; height: number; onFail: () => void; onReady: () => void };

type Props = {
  move?: MoveName; mood?: Mood; width: number; height: number;
  /** Moves his mouth. */
  talking?: boolean;
  /** The shape of his mouth at this moment, asked for with every picture. Better than `talking`, when the sounds are known. */
  mouth?: () => MouthShape | null;
  /** Keeps his eyes on you. */
  attentive?: boolean;
  /** Head and shoulders. */
  bust?: boolean;
  /** From the hips up. */
  near?: boolean;
  /** What a screen reader says. */
  label?: string;
  /** What he has on, instead of what the user chose. */
  wears?: readonly string[];
  /** Degrees he is turned round, 180 to show his back. */
  facing?: number;
  /** Tap him and drag him round. Off for small or decorative places. */
  playful?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/** Phones that could not start 3D once are not asked again until the app restarts. */
let works = true;

function useAwake() {
  const [awake, setAwake] = useState(AppState.currentState !== 'background');
  useEffect(() => { const on = AppState.addEventListener('change', (s) => setAwake(s === 'active')); return () => on.remove(); }, []);
  return awake;
}

/** Mo in live 3D. Where 3D is not available he is a picture of the same move. */
export function Mo({ move = 'idle', mood = 'happy', width, height, talking = false, mouth, attentive = false, bust = false, near = false, label = 'Mo, your coach', wears, facing = 0, playful = true, onPress, style }: Props) {
  const chosen = useOutfit();
  const outfit = wears ?? chosen;
  const focused = useIsFocused();
  const awake = useAwake();
  const still = useReducedMotion();
  const [failed, setFailed] = useState(!works);
  const [ready, setReady] = useState(false);
  const [stage] = useState(() => new Stage(move));

  useEffect(() => { stage.setMove(move); }, [stage, move]);
  useEffect(() => { stage.setMood(mood); }, [stage, mood]);
  useEffect(() => { stage.setWears(outfit); }, [stage, outfit]);
  useEffect(() => { stage.setFacing(facing); }, [stage, facing]);
  useEffect(() => { stage.setTalking(talking); }, [stage, talking]);
  useEffect(() => { stage.setView(bust, still, near); }, [stage, bust, still, near]);
  useEffect(() => { stage.lookAtYou(attentive); }, [stage, attentive]);
  useEffect(() => { stage.setMouth(mouth ?? null); }, [stage, mouth]);
  useEffect(() => () => stage.dispose(), [stage]);

  const press = () => { bump(); stage.poke(); onPress?.(); };
  const tap = Gesture.Tap().runOnJS(true).maxDuration(400).onEnd((_, ok) => { if (ok) press(); });
  const pan = Gesture.Pan().runOnJS(true).activeOffsetX([-10, 10]).failOffsetY([-12, 12])
    .onChange((e) => { stage.spinBy(e.changeX / 90); stage.watch((e.x / width) * 2 - 1, 1 - (e.y / height) * 2); })
    .onFinalize(() => stage.release());

  const picture = <Image source={PICTURES[move]} style={{ width, height, position: failed ? 'relative' : 'absolute' }} resizeMode="contain" accessible={false} />;
  const body = (
    <View
      style={[{ width, height }, style]}
      accessible accessibilityRole={playful || onPress ? 'button' : 'image'} accessibilityLabel={label}
      accessibilityActions={playful || onPress ? [{ name: 'activate' }] : undefined} onAccessibilityAction={press}
      {...((Platform.OS === 'web' && (playful || onPress) ? { tabIndex: 0, onKeyDown: (e: { key: string }) => { if (e.key === 'Enter') press(); } } : {}) as object)}
    >
      {failed || !ready ? picture : null}
      {failed ? null : <MoView stage={stage} running={focused && awake} width={width} height={height} onReady={() => setReady(true)} onFail={() => { works = false; setFailed(true); }} />}
    </View>
  );
  return playful || onPress ? <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>{body}</GestureDetector> : body;
}

/** A picture of Mo doing a move, for lists. */
export function MoPicture({ move, size, label, style }: { move: MoveName; size: number; label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ width: size, height: size }, style]} accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}>
      <Image source={PICTURES[move]} style={{ width: size, height: size }} resizeMode="contain" accessible={false} />
    </View>
  );
}

/** Mo with one thing on, close up. */
export function WearPicture({ id, size }: { id: WearId; size: number }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.24, overflow: 'hidden', backgroundColor: theme.sun }}>
      <Image source={WEAR_PICTURES[id]} style={{ width: size, height: size }} resizeMode="contain" accessible={false} />
    </View>
  );
}

/** Mo's face, for chat and the middle tab. */
export function MoFace({ mood = 'happy', size, background }: { mood?: Mood; size: number; background: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: background }}>
      <Image source={FACES[mood]} style={{ width: size, height: size }} resizeMode="cover" accessible={false} />
    </View>
  );
}
