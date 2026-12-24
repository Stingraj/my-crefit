import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Card, Row, Section, Text } from '@/design/ui';
import { dayLabel, type Day } from '@/domain/dates';
import { addVideo, recoverVideo, VIDEOS_WORK, type VideoResult } from '@/lib/videos';

const MESSAGES: Partial<Record<VideoResult, string>> = {
  'no-permission': 'MOTION can’t open the camera. Allow it in your phone’s settings, or choose a video you already have.',
  failed: 'The video wasn’t saved. Check that your phone has free space, then try again.',
};

/** Practice videos of one skill, kept only on this phone. */
export function Videos({ stepId, today }: { stepId: string; today: Day }) {
  const { data: videos } = useRepo((repo) => repo.videos(stepId), stepId);
  const [state, setState] = useState<VideoResult | 'busy' | null>(null);
  useEffect(() => { void recoverVideo(stepId).catch(() => undefined); }, [stepId]);
  const add = async (from: 'camera' | 'library') => { setState('busy'); setState(await addVideo(from, stepId)); };
  if (!VIDEOS_WORK) return <Section title="Videos"><Text tone="soft">You can film your practice in the phone app. Videos stay on the phone.</Text></Section>;
  const message = state && state !== 'busy' ? MESSAGES[state] : null;
  return (
    <Section title="Videos">
      {videos?.length ? <Card style={{ paddingVertical: space.xs }}>{videos.map((v, i) => (
        <Row key={v.id} title={dayLabel(v.day, today)} detail={new Date(v.created_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} last={i === videos.length - 1} onPress={() => router.push(`/video/${v.id}`)} />
      ))}</Card> : <Text tone="soft">Film a few tries and compare them later. Videos stay on this phone. They are never uploaded.</Text>}
      <View style={{ flexDirection: 'row', gap: space.s, marginTop: space.m }}>
        <Button kind="quiet" style={{ flex: 1 }} title="Film now" busy={state === 'busy'} onPress={() => void add('camera')} />
        <Button kind="quiet" style={{ flex: 1 }} title="Choose a video" disabled={state === 'busy'} onPress={() => void add('library')} />
      </View>
      {message ? <Text kind="small" tone="error" style={{ marginTop: space.s }} accessibilityLiveRegion="polite">{message}</Text> : null}
    </Section>
  );
}
