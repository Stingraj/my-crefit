import { PoseCameraView, usePoseCamera } from '@yosefsabag/mediapipe-pose';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Awake } from '@/components/Stopwatch';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Row, Text } from '@/design/ui';

import { Notice } from '@/components/State';

const REASONS: Record<string, string> = {
  modelLoad: 'The body-tracking model didn’t load.', cameraRuntime: 'The camera stopped working.', cameraConfiguration: 'This camera can’t be used for tracking.',
  inferenceRuntime: 'Body tracking stopped.', nativeViewInitialization: 'The camera view didn’t open.', unreadableEvent: 'Body tracking sent data the app can’t read.',
};

/** Shows the live camera with the joints it finds. Nothing is recorded, and no reps are counted. */
export function PoseCheck() {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.m }}>
      <Text tone="soft">Stand your phone up and step back until your whole body is in view. Video is analysed on this phone and is not saved.</Text>
      {open ? <Live onClose={() => setOpen(false)} /> : <Button kind="quiet" title="Open camera check" onPress={() => setOpen(true)} />}
    </View>
  );
}

function Live({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const camera = usePoseCamera({ isCameraRunning: true, cameraFacing: facing, poseModel: 'lite', skeletonColor: theme.accent });
  const { askForCamera } = camera;
  const asked = useRef(false);
  useEffect(() => { if (!asked.current) { asked.current = true; void askForCamera(); } }, [askForCamera]);

  const frames = useRef(0);
  const [rate, setRate] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => { setRate(frames.current); frames.current = 0; }, 1000);
    return () => clearInterval(timer);
  }, []);

  if (camera.permission === 'denied') return <><Notice text="MOTION may not use the camera. Allow it in your phone’s settings, then open this check again." /><Button kind="text" title="Close" onPress={onClose} /></>;
  if (camera.failure) return <><Text tone="error">{REASONS[camera.failure.reason] ?? 'The camera check stopped.'} Close it and try again.</Text><Button kind="quiet" title="Close camera check" onPress={onClose} /></>;
  if (camera.permission !== 'granted') return <Text>Waiting for permission to use the camera.</Text>;

  const seen = camera.frame ? Object.values(camera.frame.landmarks).filter((p) => p && p.visibility > 0.5).length : 0;
  return (
    <View style={{ gap: space.m }}>
      <Awake />
      <View style={styles.frame}>
        <PoseCameraView {...camera} style={StyleSheet.absoluteFill} onPoseFrame={(frame) => { frames.current++; camera.readFrame(frame); }} onPoseFailure={camera.readFailure} />
      </View>
      <View>
        <Row title="Joints in view" value={`${seen} of 33`} />
        <Row title="Readings a second" value={String(rate)} last />
      </View>
      <Button kind="quiet" title={facing === 'front' ? 'Use the back camera' : 'Use the front camera'} onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))} />
      <Button title="Close camera check" onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({ frame: { aspectRatio: 3 / 4, borderRadius: 16, overflow: 'hidden' } });
