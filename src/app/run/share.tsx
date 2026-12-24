import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import type Svg from 'react-native-svg';

import { PICTURE, RunPicture } from '@/components/RunPicture';
import { Waiting } from '@/components/State';
import { useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Screen, Text } from '@/design/ui';
import { HIDDEN_METRES, trimEnds } from '@/domain/route';
import { shareImage } from '@/lib/shareImage';

/** Shows the picture first, so nobody shares something they haven't seen. */
export default function ShareRun() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: run, error, retry } = useRepo((repo) => repo.run(id), id);
  const picture = useRef<Svg>(null);
  const [width, setWidth] = useState(0);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  if (run === undefined) return <Waiting error={error} retry={retry} />;
  if (!run) return <Screen onBack={goBack} title="Run"><Text>This run was deleted.</Text></Screen>;

  const share = async () => {
    if (!picture.current) return;
    setState('busy');
    try { await shareImage(picture.current, PICTURE, 'motion-run.png'); setState('idle'); } catch { setState('failed'); }
  };
  const shown = trimEnds(run.points, HIDDEN_METRES).length > 0;
  return (
    <Screen onBack={goBack} title="Share as image"
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The picture wasn’t shared. Check that your phone has free space, then try again.</Text> : null}
          <Button title="Share" busy={state === 'busy'} onPress={() => void share()} />
        </>
      }>
      <Text tone="soft">
        {shown ? `The first and last ${HIDDEN_METRES} m of your route are left out, so nobody sees where you started or stopped. If you pass that place in between, it still shows.`
          : `This run is too short to leave out ${HIDDEN_METRES} m at both ends, so the picture has no route.`}
      </Text>
      <View accessible accessibilityRole="image" accessibilityLabel={`Picture of ${run.title}`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ marginTop: space.l, borderRadius: 16, overflow: 'hidden' }}>
        {width ? <RunPicture ref={picture} run={run} width={width} /> : null}
      </View>
    </Screen>
  );
}
