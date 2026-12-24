import { router, useLocalSearchParams, type Href } from 'expo-router';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { Waiting } from '@/components/State';
import { Trips } from '@/components/Trips';
import { CATEGORIES, type CategoryId } from '@/content/library';
import { LEVELS } from '@/content/path';
import { space } from '@/design/tokens';
import { Button, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { dayLabel } from '@/domain/dates';
import { bestOf, formatBest } from '@/domain/evidence';
import { outdoorRecords, tripsOf, WORDS } from '@/domain/outings';
import { allProgress, ladderName, type History } from '@/domain/today';
import type { Kind } from '@/domain/track';
import { useHistory } from '@/lib/history';
import { useOutings } from '@/lib/outings';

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

      {id === 'running' ? <Outdoors kind="run" history={history} /> : id === 'skating' ? <Outdoors kind="skate" history={history} /> : null}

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

const LATEST = 3;

/** Starting with GPS, and what came out of it so far. */
function Outdoors({ kind, history }: { kind: Kind; history: History }) {
  const { data: saved } = useOutings();
  const { one, many } = WORDS[kind];
  const trips = saved ? tripsOf(kind, { ...history, outings: saved.outings }) : [];
  const records = outdoorRecords(kind, trips, history.checks);
  return (
    <>
      <Button style={{ marginTop: space.l }} title={`Start a ${one}`} onPress={() => router.push(`/track?kind=${kind}`)} />
      {records.length ? (
        <Section title="Records">
          {records.map((r, i) => <Row key={r.title} title={r.title} detail={dayLabel(r.day, history.today)} value={r.value} last={i === records.length - 1} onPress={() => router.push(r.open as Href)} />)}
        </Section>
      ) : null}
      {trips.length ? (
        <Section title={`Latest ${many}`}>
          <Trips kind={kind} trips={trips.slice(0, LATEST)} shapes={saved?.shapes ?? {}} today={history.today} />
          {trips.length > LATEST ? <Button kind="quiet" style={{ marginTop: space.s }} title={`See all ${trips.length} ${many}`} onPress={() => router.push(`/outings/${kind}`)} /> : null}
        </Section>
      ) : null}
    </>
  );
}
