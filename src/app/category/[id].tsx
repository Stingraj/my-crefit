import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Activities } from '@/components/Activities';
import { Hero, Thumb } from '@/components/Hero';
import { LadderCard } from '@/components/LadderCard';
import { Waiting } from '@/components/State';
import { WorkoutCard } from '@/components/workout';
import { CATEGORIES, inCategory, type CategoryId } from '@/content/library';
import { LEVELS } from '@/content/path';
import { WORKOUTS } from '@/content/workouts';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { activities } from '@/domain/activities';
import { dayLabel } from '@/domain/dates';
import { bestOf, formatBest } from '@/domain/evidence';
import { outdoorRecords, tripsOf, WORDS } from '@/domain/outings';
import type { History } from '@/domain/today';
import { KINDS, type Kind } from '@/domain/track';
import { useHistory } from '@/lib/history';

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: CategoryId }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const category = CATEGORIES.find((c) => c.id === id);
  if (!category) return <Screen onBack={goBack} title="Not found"><Text>There is no category at this address.</Text></Screen>;
  const { library, sets } = history;
  const ladders = library.ladders.filter((l) => library.find(l.steps[0].id)?.category === id);
  const exercises = library.all.filter((e) => inCategory(e, id) && !e.ladder).sort((a, b) => Number(!!b.own) - Number(!!a.own) || a.level - b.level);
  const tricks = id === 'skating' || id === 'spins';
  const outdoors = KINDS.find((kind) => WORDS[kind].category === id);

  return (
    <Screen onBack={goBack} top={<Hero move={category.move} height={200} />}>
      <Text kind="title" style={{ marginTop: space.xl }}>{category.title}</Text>
      <Text tone="soft">{category.summary}</Text>

      {outdoors ? <Outdoors kind={outdoors} history={history} /> : null}
      {id === 'running' ? <Card style={{ marginTop: space.l, paddingVertical: space.xs }}><Row title="Plans and goals" detail="Running plan, weekly goal, challenges, badges and shoes" last onPress={() => router.push('/running')} /></Card> : null}

      {id === 'yoga' ? <Section title="Ready sessions"><View style={{ gap: space.m }}>{WORKOUTS.filter((w) => w.focus === 'Yoga').map((def) => <WorkoutCard key={def.id} def={def} history={history} />)}</View></Section> : null}

      {ladders.length ? <Section title="Your path"><View style={{ gap: space.m }}>{ladders.map((ladder) => <LadderCard key={ladder.id} ladder={ladder} history={history} />)}</View></Section> : null}

      <Section title={tricks ? 'Tricks' : id === 'yoga' ? 'Poses' : ladders.length ? 'More exercises' : 'Exercises'} card>
        {exercises.map((e, i) => {
          const best = bestOf(e, sets);
          return <Row key={e.id} left={<Thumb move={e.move} />} title={e.title} detail={e.own ? 'Made by you' : id === 'yoga' ? e.asana : LEVELS[e.level]} value={best ? formatBest(e, best) : undefined} last={i === exercises.length - 1} onPress={() => router.push(`/exercise/${e.id}`)} />;
        })}
      </Section>
      <Button kind="quiet" icon="plus" style={{ marginTop: space.l }} title={tricks ? 'Add your own trick' : id === 'combos' ? 'Make your own combo' : 'Create an exercise'} onPress={() => router.push(id === 'combos' ? '/combos/edit' : tricks ? `/exercise/edit?category=${id}&skill=1` : `/exercise/edit?category=${id}`)} />
    </Screen>
  );
}

const LATEST = 3;

/** Starting with GPS, and what came out of it so far. */
function Outdoors({ kind, history }: { kind: Kind; history: History }) {
  const { one, many } = WORDS[kind];
  const list = activities(history, kind, '0000-01-01', '9999-12-31');
  const records = outdoorRecords(kind, tripsOf(kind, history), history.checks);
  return (
    <>
      <Button icon={kind} style={{ marginTop: space.l }} title={`Start a ${one}`} onPress={() => router.push(`/track?kind=${kind}`)} />
      {records.length ? (
        <Section title="Records" card>
          {records.map((r, i) => <Row key={r.title} title={r.title} detail={dayLabel(r.day, history.today)} value={r.value} last={i === records.length - 1} onPress={() => router.push(r.open)} />)}
        </Section>
      ) : null}
      {list.length ? (
        <Section title={`Latest ${many}`} card>
          <Activities list={list.slice(0, LATEST)} history={history} />
          {list.length > LATEST ? <Button kind="text" title={`See all ${list.length} ${many}`} onPress={() => router.push(`/history?filter=${kind}&period=ever`)} /> : null}
        </Section>
      ) : null}
    </>
  );
}
