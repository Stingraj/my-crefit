import { router } from 'expo-router';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { LADDERS, LEVELS } from '@/content/path';
import { space } from '@/design/tokens';
import { Row, Screen, Text } from '@/design/ui';
import { allProgress } from '@/domain/today';
import { useHistory } from '@/lib/history';

export default function Train() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const progress = allProgress(history);
  const body = LADDERS.filter((l) => l.kind === 'body');
  return (
    <Screen inTabs title="Train">
      <Text tone="soft">Seven ladders for your body. Each one goes from foundation to elite, one proven step at a time.</Text>
      <View style={{ marginTop: space.l }}>
        {body.map((ladder, i) => {
          const p = progress[ladder.id];
          return <Row key={ladder.id} title={ladder.title} detail={ladder.steps[p.current].title} value={LEVELS[p.current]} last={i === body.length - 1} onPress={() => router.push(`/ladder/${ladder.id}`)} />;
        })}
      </View>
    </Screen>
  );
}
