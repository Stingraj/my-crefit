import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { CATEGORIES, type CategoryId } from '@/content/library';
import { LEVELS } from '@/content/path';
import { space } from '@/design/tokens';
import { Button, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { bestOf, formatBest } from '@/domain/evidence';
import { allProgress, ladderName } from '@/domain/today';
import { useHistory } from '@/lib/history';

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: CategoryId }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const category = CATEGORIES.find((c) => c.id === id);
  if (!category) return <Screen onBack={goBack} title="Not found"><Text>There is no category at this address.</Text></Screen>;
  const { library, sets } = history;
  const progress = allProgress(history);
  const ladders = library.ladders.filter((l) => library.find(l.steps[0].id)?.category === id);
  const exercises = library.all.filter((e) => e.category === id && !e.ladder).sort((a, b) => Number(!!b.own) - Number(!!a.own) || a.level - b.level);
  const tricks = id === 'skating' || id === 'spins';

  return (
    <Screen onBack={goBack}>
      <View style={{ alignItems: 'center' }}><Athlete move={category.move} height={170} /></View>
      <Text kind="title" style={{ marginTop: space.l }}>{category.title}</Text>
      <Text tone="soft">{category.summary}</Text>

      {id === 'running' ? <View style={{ marginTop: space.l }}><Row title="Plans and goals" detail="Running plan, weekly goal, challenges, badges and shoes" last onPress={() => router.push('/running')} /></View> : null}

      {ladders.length ? (
        <Section title="Your path">
          {ladders.map((ladder, i) => {
            const { current } = progress[ladder.id];
            return <Row key={ladder.id} title={ladderName(history, ladder.id)} detail={ladder.steps[current].title} value={LEVELS[current]} last={i === ladders.length - 1} onPress={() => router.push(`/ladder/${ladder.id}`)} />;
          })}
        </Section>
      ) : null}

      <Section title={tricks ? 'Tricks' : ladders.length ? 'More exercises' : 'Exercises'}>
        {exercises.map((e, i) => {
          const best = bestOf(e, sets);
          return <Row key={e.id} title={e.title} detail={e.own ? 'Made by you' : LEVELS[e.level]} value={best ? formatBest(e, best) : undefined} last={i === exercises.length - 1} onPress={() => router.push(`/exercise/${e.id}`)} />;
        })}
        <Button kind="quiet" style={{ marginTop: space.l }} title={tricks ? 'Add your own trick' : 'Create an exercise'} onPress={() => router.push(tricks ? `/exercise/edit?category=${id}&skill=1` : `/exercise/edit?category=${id}`)} />
      </Section>
    </Screen>
  );
}
