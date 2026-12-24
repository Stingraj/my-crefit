import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import type Svg from 'react-native-svg';

import { PICTURE, SharePicture } from '@/components/SharePicture';
import { Waiting } from '@/components/State';
import { useRepo, type Session } from '@/db';
import { useTheme } from '@/design/theme';
import { line, radius, space } from '@/design/tokens';
import { Button, goBack, Screen, Text } from '@/design/ui';
import { tripsOf, WORDS, type Trip } from '@/domain/outings';
import { HIDDEN_METRES, shareable } from '@/domain/route';
import { KINDS, type Kind } from '@/domain/track';
import { useSession } from '@/lib/history';
import { shareImage } from '@/lib/shareImage';

export default function ShareScreen() {
  const { id, kind: asked } = useLocalSearchParams<{ id: string; kind?: string }>();
  const { data, error, retry } = useSession(id);
  if (!data) return <Waiting error={error} retry={retry} />;
  const kind = KINDS.find((k) => k === asked) ?? 'run';
  const trip = tripsOf(kind, data).find((t) => t.session.id === id);
  if (!data.session || !trip) return <Screen onBack={goBack} title="Share as image"><Text>This session was deleted.</Text></Screen>;
  return <Preview kind={kind} session={data.session} trip={trip} />;
}

/** Shows the picture first, so nobody shares something they haven't seen. */
function Preview({ kind, session, trip }: { kind: Kind; session: Session; trip: Trip }) {
  const { data: routes, error, retry } = useRepo(async (repo) => (await Promise.all(trip.recordings.map((id) => repo.route(id)))).flatMap((route) => (route ? [route] : [])), trip.recordings.join());
  const theme = useTheme();
  const picture = useRef<Svg>(null);
  const [width, setWidth] = useState(0);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  if (!routes) return <Waiting error={error} retry={retry} />;

  const share = async () => {
    if (!picture.current) return;
    setState('busy');
    try { await shareImage(picture.current, PICTURE); setState('idle'); } catch { setState('failed'); }
  };
  const one = WORDS[kind].one;
  return (
    <Screen onBack={goBack} title="Share as image"
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The picture wasn’t shared. Check that your phone has free space, then try again.</Text> : null}
          <Button title="Share" icon="share" busy={state === 'busy'} onPress={() => void share()} />
        </>
      }>
      <Text tone="soft">
        {shareable(routes).length ? `At least ${HIDDEN_METRES} m around your start and finish is left out, also where you passed it again. Other places still show, even your home if you only passed it.`
          : routes.length ? `Without the places near your start and finish, too little of this route is left to draw. The picture shows only the numbers.`
            : `No route is saved for this ${one}, so the picture shows only the numbers.`}
      </Text>
      <View accessible accessibilityRole="image" accessibilityLabel={`Picture of ${session.title}`} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ marginTop: space.l, borderRadius: radius.m, borderWidth: line.hair, borderColor: theme.track, overflow: 'hidden' }}>
        {width ? <SharePicture ref={picture} kind={kind} title={session.title} day={session.day} trip={trip} routes={routes} width={width} /> : null}
      </View>
    </Screen>
  );
}
