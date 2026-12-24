import { PoseCameraView, requestCameraPermission, type PoseFailure } from '@yosefsabag/mediapipe-pose';
import { useEffect, useRef, useState } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';

import { bodyFrom, type Body } from '@/domain/repCount';

/** Whether this device can count with its camera. */
export const canCount = () => true;

export type CameraProblem = 'denied' | 'camera' | 'model';
type Props = { front: boolean; color: string; style?: StyleProp<ViewStyle>; onBody: (body: Body | null, at: number) => void; onReady: () => void; onProblem: (problem: CameraProblem) => void };

/** Often enough for the fastest rep, and easy on the battery. */
const PICTURES_A_SECOND = 15;

/**
 * The camera with the skeleton it finds. Every picture is looked at on the phone and forgotten at once:
 * nothing is recorded, saved or sent. The small model counted the test videos as well as the full one.
 */
export function PoseCamera({ front, color, style, onBody, onReady, onProblem }: Props) {
  const [allowed, setAllowed] = useState(false);
  // Some phones can't run the model on their graphics chip. Those use the processor.
  const [slow, setSlow] = useState(false);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    requestCameraPermission().then((answer) => { if (answer === 'granted') { setAllowed(true); onReady(); } else onProblem('denied'); }, () => onProblem('camera'));
  }, [onProblem, onReady]);

  const failed = ({ reason }: PoseFailure) => {
    if (reason === 'cameraPermission') onProblem('denied');
    else if (reason === 'modelLoad' || reason === 'inferenceRuntime') { if (slow) onProblem('model'); else setSlow(true); }
    else if (reason !== 'unreadableEvent') onProblem('camera');
  };
  if (!allowed) return <View style={style} />;
  return (
    <PoseCameraView key={`${front}-${slow}`} style={style} isCameraRunning cameraFacing={front ? 'front' : 'back'} poseModel="lite" poseDelegate={slow ? 'cpu' : 'gpu'} poseFrameRate={PICTURES_A_SECOND} skeletonColor={color}
      onPoseFrame={(frame) => onBody(bodyFrom(frame.landmarks, frame.imageWidth, frame.imageHeight), frame.timestampMs)} onPoseFailure={failed} />
  );
}
