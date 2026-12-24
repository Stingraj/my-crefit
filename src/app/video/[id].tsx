import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Player } from '@/components/VideoPlayer';
import { Waiting } from '@/components/State';
import { useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Screen, Text } from '@/design/ui';
import { dayLabel } from '@/domain/dates';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';
import { readLibrary } from '@/lib/library';
import { removeVideo, shareVideo, videoExists, videoUri } from '@/lib/videos';

export default function VideoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday();
  const [failed, setFailed] = useState<string | null>(null);
  const { data, error, retry } = useRepo(async (repo) => ({ video: (await repo.videos()).find((v) => v.id === id) ?? null, library: await readLibrary(repo) }), id);
  if (!data) return <Waiting error={error} retry={retry} />;
  const { video, library } = data;
  if (!video) return <Screen onBack={goBack} title="Not found"><Text>This video was deleted.</Text></Screen>;

  const remove = async () => {
    if (!await confirm('Delete this video?', 'It is only on this phone, so it can’t be restored. Your recorded tries stay.', 'Delete')) return;
    try { await removeVideo(video); goBack(); } catch { setFailed('The video wasn’t deleted. Try again.'); }
  };
  return (
    <Screen onBack={goBack} title={library.find(video.step_id)?.title ?? 'Practice video'}>
      <Text tone="soft">{dayLabel(video.day, today)}. Only on this phone.</Text>
      <View style={{ marginTop: space.l }}>
        {videoExists(video) ? <Player uri={videoUri(video)} /> : <Text>The video file is missing. You can delete this entry.</Text>}
      </View>
      {failed ? <Text kind="small" tone="error" style={{ marginTop: space.m }} accessibilityLiveRegion="polite">{failed}</Text> : null}
      <Button kind="quiet" style={{ marginTop: space.l }} title="Share a copy" onPress={() => void shareVideo(video).catch(() => setFailed('Sharing didn’t work. Try again.'))} />
      <Button kind="danger" title="Delete video" onPress={() => void remove()} />
    </Screen>
  );
}
