import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { getRepo, useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Row, Screen, Text } from '@/design/ui';
import { describePlan, itemMinutes } from '@/domain/today';
import { readLibrary } from '@/lib/library';

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, retry } = useRepo(async (repo) => ({ workout: (await repo.workouts()).find((w) => w.id === id), library: await readLibrary(repo) }), id);
  if (!data) return <Waiting error={error} retry={retry} />;
  const { workout, library } = data;
  if (!workout) return <Screen onBack={goBack} title="Not found"><Text>This workout was deleted.</Text></Screen>;
  const plan = workout.plan.filter((p) => library.find(p.step_id));
  const minutes = Math.max(5, Math.round(plan.reduce((n, p) => n + itemMinutes(p, library), 0) / 5) * 5);

  const start = async () => {
    const session = await (await getRepo()).startSession(workout.title, plan);
    router.push(`/session/${session}`);
  };
  return (
    <Screen onBack={goBack} footer={<Button title="Start workout" disabled={!plan.length} onPress={() => void start()} />}>
      <View style={{ alignItems: 'center' }}><Athlete move={plan[0] ? library.find(plan[0].step_id)!.move : 'stand'} height={170} /></View>
      <Text kind="title" style={{ marginTop: space.l }}>{workout.title}</Text>
      <Text tone="soft">About {minutes} minutes</Text>
      <View style={{ marginTop: space.l }}>
        {plan.map((p, i) => { const e = library.find(p.step_id)!; return <Row key={p.step_id} title={e.title} detail={describePlan(e, p)} last={i === plan.length - 1} onPress={() => router.push(`/exercise/${e.id}`)} />; })}
      </View>
      <Button kind="quiet" style={{ marginTop: space.xl }} title="Edit workout" onPress={() => router.push(`/workout/edit?id=${workout.id}`)} />
    </Screen>
  );
}
