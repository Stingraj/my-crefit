import { useEffect, useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import type { Body, JointName } from '@/domain/repCount';

/**
 * A browser has no body model here, so the app doesn't offer the camera in it.
 * The automated walkthroughs switch this on and play back joints that the model found in real videos.
 */
type Test = { width: number; height: number; denied?: boolean };
const test = () => (globalThis as { motionPoseTest?: Test }).motionPoseTest;
export const canCount = () => !!test();

export type CameraProblem = 'denied' | 'camera' | 'model';
type Props = { front: boolean; color: string; style?: StyleProp<ViewStyle>; onBody: (body: Body | null, at: number) => void; onReady: () => void; onProblem: (problem: CameraProblem) => void };

const BONES: readonly [JointName, JointName][] = [
  ['leftShoulder', 'rightShoulder'], ['leftHip', 'rightHip'], ['leftShoulder', 'leftHip'], ['rightShoulder', 'rightHip'], ['leftShoulder', 'leftElbow'], ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'], ['rightElbow', 'rightWrist'], ['leftHip', 'leftKnee'], ['leftKnee', 'leftAnkle'], ['rightHip', 'rightKnee'], ['rightKnee', 'rightAnkle'],
];

export function PoseCamera({ color, style, onBody, onReady, onProblem }: Props) {
  const [body, setBody] = useState<Body | null>(null);
  const size = test();
  const denied = !!size?.denied;
  useEffect(() => { if (denied) onProblem('denied'); else onReady(); }, [denied, onProblem, onReady]);
  useEffect(() => {
    const listen = (event: Event) => { const { body: next, at } = (event as CustomEvent<{ body: Body | null; at: number }>).detail; setBody(next); onBody(next, at); };
    const breakDown = () => onProblem('camera');
    globalThis.addEventListener('motion-pose', listen);
    globalThis.addEventListener('motion-pose-broken', breakDown);
    return () => { globalThis.removeEventListener('motion-pose', listen); globalThis.removeEventListener('motion-pose-broken', breakDown); };
  }, [onBody, onProblem]);
  return (
    <View style={style}>
      {body && size ? (
        <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="xMidYMid meet">
          {BONES.map(([a, b]) => <Line key={a + b} x1={body[a].x} y1={body[a].y} x2={body[b].x} y2={body[b].y} stroke={color} strokeWidth={size.width / 120} strokeLinecap="round" />)}
        </Svg>
      ) : null}
    </View>
  );
}
