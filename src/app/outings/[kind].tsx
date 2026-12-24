import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Trips } from '@/components/Trips';
import { Waiting } from '@/components/State';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Screen, Text } from '@/design/ui';
import { distanceText, tripsOf, WORDS } from '@/domain/outings';
import { KINDS } from '@/domain/track';
import { useHistory } from '@/lib/history';
import { useOutings } from '@/lib/outings';

/** Every run, walk, ride or skate, newest first. */
export default function OutingsScreen() {
  const params = useLocalSearchParams<{ kind: string }>();
  const kind = KINDS.find((k) => k === params.kind) ?? 'run';
  const { data: history, error, retry } = useHistory();
  const { data: saved } = useOutings();
  const [shown, setShown] = useState(20);
  if (!history || !saved) return <Waiting error={error} retry={retry} />;
  const trips = tripsOf(kind, { ...history, outings: saved.outings });
  const { one, many } = WORDS[kind];
  const total = trips.reduce((n, t) => n + t.metres, 0);
  return (
    <Screen onBack={goBack} title={`Your ${many}`}>
      <Text tone="soft">{trips.length ? `${trips.length} ${trips.length === 1 ? one : many}${total ? `, ${distanceText(total)} in total` : ''}` : `No ${many} yet.`}</Text>
      {trips.length ? <Card style={{ marginTop: space.l, paddingVertical: space.xs }}><Trips kind={kind} trips={trips.slice(0, shown)} shapes={saved.shapes} today={history.today} /></Card> : null}
      {trips.length > shown ? <Button kind="text" title={`Show older ${many}`} onPress={() => setShown(shown + 30)} /> : null}
    </Screen>
  );
}
