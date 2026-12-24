import { router } from 'expo-router';
import { View } from 'react-native';

import { Row } from '@/design/ui';
import { describeActivity, type Activity } from '@/domain/activities';
import type { History } from '@/domain/today';
import { useShapes } from '@/lib/history';

import { Thumb } from './Hero';
import { RouteShape } from './Outdoor';

/** Finished sessions as a list. What was recorded with GPS shows the shape of its route, everything else its first exercise. */
export function Activities({ list, history }: { list: readonly Activity[]; history: Pick<History, 'library' | 'today'> }) {
  const shapes = useShapes();
  return (
    <View>
      {list.map((a, i) => {
        const shape = a.ids.map((id) => shapes[id]).find(Boolean);
        const step = history.library.find(a.steps[0]!);
        return (
          <Row key={a.session.id} title={a.session.title} {...describeActivity(a, history.today)} last={i === list.length - 1} onPress={() => router.push(`/session/${a.session.id}`)}
            left={a.kind !== 'workout' && a.kind !== 'mixed' ? <RouteShape kind={a.kind} shape={shape} /> : <Thumb move={step?.move ?? 'idle'} size={48} />} />
        );
      })}
    </View>
  );
}
