import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedProps, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/design/theme';

import { MOVES, type Move, type MoveName } from './moves';
import { BAR_HEIGHT, blend, bodyPath, HEAD_RADIUS, solve, STROKE } from './rig';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const WIDTH = 130;
const TOP = 128;

/** The part of the frame a move really uses, so a push-up is not drawn under a tall empty space. */
function cropOf(move: Move) {
  let left = Infinity, right = -Infinity, top = 0, low = 0;
  for (const t of [0, 0.5, 1]) {
    const j = solve(blend(move.from, move.to, t), move.anchor, move.x ?? 0, (move.jump ?? 0) * t);
    for (const [name, [x, y]] of Object.entries(j) as [string, [number, number]][]) {
      if (name === 'tip' && move.prop !== 'sword') continue;
      const r = name === 'head' ? HEAD_RADIUS : STROKE / 2;
      left = Math.min(left, x - r); right = Math.max(right, x + r); top = Math.max(top, y + r); low = Math.min(low, y - r);
    }
  }
  if (move.prop === 'bar') { left = Math.min(left, -36); right = Math.max(right, 36); }
  if (move.prop === 'wall') { right = Math.max(right, 28); top = Math.max(top, 118); }
  if (move.prop === 'box') right = Math.max(right, 54);
  const zoom = Math.min(1.3, Math.max(1, WIDTH / (right - left + 8)), TOP / top);
  return { x: left - 4, y: -top - 3, width: right - left + 8, height: top - low + 6, zoom: Math.max(1, zoom) };
}

/**
 * The athlete, performing one move. `height` is what a standing athlete with raised
 * arms would need; lower moves take less room. `full` keeps the whole frame.
 */
export const Athlete = memo(function Athlete({ move: name, height, label, full }: { move: MoveName; height: number; label?: string; full?: boolean }) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const move: Move = MOVES[name];
  const t = useSharedValue<number>(move.still ?? 0);
  const box = full ? { x: -WIDTH / 2, y: 4 - TOP, width: WIDTH, height: TOP, zoom: 1 } : cropOf(move);
  const scale = (height / TOP) * box.zoom;

  useEffect(() => {
    if (reduced) { t.set(move.still ?? 0); return; }
    t.set(0);
    // Spins and runs keep going round. Everything else moves there and back.
    const spins = name === 'spin';
    t.set(withRepeat(withTiming(1, { duration: move.tempo, easing: spins ? Easing.linear : Easing.inOut(Easing.quad) }), -1, !spins));
    return () => cancelAnimation(t);
  }, [move, name, reduced, t]);

  const { from, to, anchor, x = 0, jump = 0, prop = 'none' } = move;
  const body = useAnimatedProps(() => ({ d: bodyPath(solve(blend(from, to, t.get()), anchor, x, jump * t.get())) }));
  const head = useAnimatedProps(() => {
    const j = solve(blend(from, to, t.get()), anchor, x, jump * t.get());
    return { cx: j.head[0]!, cy: -j.head[1]! };
  });
  const gear = useAnimatedProps(() => {
    const j = solve(blend(from, to, t.get()), anchor, x, jump * t.get());
    if (prop === 'sword') return { d: `M${j.wristB[0]} ${-j.wristB[1]!}L${j.tip[0]} ${-j.tip[1]!}` };
    if (prop === 'board') return { d: `M${j.ankleA[0]! - 15} ${-j.ankleA[1]! + 4}Q${j.ankleA[0]! - 11} ${-j.ankleA[1]! + 7} ${j.ankleA[0]! - 7} ${-j.ankleA[1]! + 7}L${j.ankleB[0]! + 7} ${-j.ankleB[1]! + 7}Q${j.ankleB[0]! + 11} ${-j.ankleB[1]! + 7} ${j.ankleB[0]! + 15} ${-j.ankleB[1]! + 4}` };
    return { d: prop === 'bar' ? `M-34 ${-BAR_HEIGHT}H34` : prop === 'wall' ? 'M26 0V-116' : prop === 'box' ? 'M20 0V-26H52' : 'M0 0' };
  });

  return (
    <View accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} style={{ height: box.height * scale, width: box.width * scale }}>
      <Svg width="100%" height="100%" viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}>
        {prop !== 'none' ? <AnimatedPath animatedProps={gear} stroke={prop === 'board' ? theme.accent : theme.soft} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
        <AnimatedPath animatedProps={body} stroke={theme.ink} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <AnimatedCircle animatedProps={head} r={HEAD_RADIUS} fill={theme.accent} />
      </Svg>
    </View>
  );
});
