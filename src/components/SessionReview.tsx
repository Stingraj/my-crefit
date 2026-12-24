import { router } from 'expo-router';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import type { Library } from '@/content/library';
import { getRepo, useRepo, type Outing, type Session, type TrainingSet } from '@/db';
import { space } from '@/design/tokens';
import { Button, Choice, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { newRecords, tripsOf, WORDS } from '@/domain/outings';
import { sessionMinutes, sessionReview } from '@/domain/today';
import type { Kind } from '@/domain/track';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';

import { ShareSection } from './friends/ShareSection';
import { OutdoorReview } from './Outdoor';

const FEELINGS = [{ value: 'easy', label: 'Easy' }, { value: 'right', label: 'Just right' }, { value: 'hard', label: 'Hard' }];
const KINDS: readonly Kind[] = ['run', 'skate'];

/** What one finished session changed, worked out from its saved sets. */
export function SessionReview({ session, sets, library, sessions, outings }: { session: Session; sets: TrainingSet[]; library: Library; sessions: Session[]; outings: Outing[] }) {
  const today = useToday();
  const { data: shapes } = useRepo((repo) => repo.shapes());
  const fresh = session.day === today;
  const review = sessionReview(session, sets, library);
  const outdoor = KINDS.flatMap((kind) => {
    const trips = tripsOf(kind, { sessions, sets, library, outings });
    const trip = trips.find((t) => t.session.id === session.id && (t.metres > 0 || t.recording));
    return trip ? [{ kind, trip, trips }] : [];
  });
  const routes = outdoor.flatMap(({ trip }) => (trip.recording ? [trip.recording] : []));
  const records = review.filter((r) => r.record).length;
  const faster = outdoor.flatMap(({ kind, trip, trips }) => newRecords(kind, trip, trips));
  const only = outdoor.length === 1 ? WORDS[outdoor[0]!.kind] : null;
  const saved = !fresh ? session.title : only && review.every((r) => library.find(r.id)?.category === only.category) ? `${only.title} saved` : 'Session saved';
  const minutes = sessionMinutes(session, sets);

  const remove = async () => {
    if (!await confirm('Delete this session?', 'Its sets disappear, and your records are worked out again without them. If you shared it, followers can’t see it any more.', 'Delete')) return;
    await (await getRepo()).deleteSession(session.id);
    goBack();
  };

  const removeRoute = async () => {
    if (!await confirm('Delete this route?', 'The line on the map is deleted for good. Distance, time and records stay.', 'Delete')) return;
    const repo = await getRepo();
    for (const id of routes) await repo.deleteRoutes(id);
  };
  const mapped = routes.some((id) => shapes?.[id]);

  return (
    <Screen onBack={goBack} footer={<Button title="Done" onPress={() => (fresh ? router.dismissTo('/') : goBack())} />}>
      {mapped ? null : <View style={{ alignItems: 'center' }}><Athlete move={fresh ? 'celebrate' : 'stand'} height={180} /></View>}
      <Text kind="title" style={{ marginTop: mapped ? 0 : space.l }}>{faster.length === 1 ? `New record: ${faster[0]!.title.toLowerCase()}` : faster.length ? `${faster.length} new records` : records ? `${records} new ${records === 1 ? 'best' : 'bests'}` : saved}</Text>
      <Text tone="soft">{fresh || records || faster.length ? `${session.title}, ` : ''}{describeDay(session.day, today)}, {minutes} {minutes === 1 ? 'minute' : 'minutes'}</Text>
      {outdoor.map((o) => <View key={o.kind} style={{ marginTop: space.l }}><OutdoorReview {...o} /></View>)}
      <View style={{ marginTop: space.l }}>{review.map((r, i) => <Row key={r.id} title={r.title} detail={r.detail} last={i === review.length - 1} onPress={library.find(r.id) ? () => router.push(`/exercise/${r.id}`) : undefined} />)}</View>
      <Section title="How did it feel?">
        <Choice columns={3} options={FEELINGS} selected={session.feeling ? [session.feeling] : []} onToggle={(feeling) => void getRepo().then((r) => r.rateSession(session.id, feeling))} />
      </Section>
      <ShareSection id={session.id} />
      <Button kind="quiet" style={{ marginTop: space.xl }} title="Edit this session" onPress={() => router.push(`/log?id=${session.id}`)} />
      {mapped ? <Button kind="danger" title="Delete only the route" onPress={() => void removeRoute()} /> : null}
      <Button kind="danger" title="Delete this session" onPress={() => void remove()} />
    </Screen>
  );
}
