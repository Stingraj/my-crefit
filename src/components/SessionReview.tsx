import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { Library } from '@/content/library';
import { useRepo, type Outing, type Session, type TrainingSet } from '@/db';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Choice, goBack, Icon, Row, Screen, Section, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { trainedDays } from '@/domain/today';
import { distanceText, newRecords, tripsOf, WORDS, type Trip } from '@/domain/outings';
import { sessionMinutes, sessionReview, type Running } from '@/domain/today';
import { KINDS } from '@/domain/track';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';
import { keep } from '@/lib/keep';

import { Confetti } from './Confetti';
import { ShareSection } from './friends/ShareSection';
import { Hero, Thumb } from './Hero';
import { OutdoorReview, RouteTop } from './Outdoor';
import { RunCharts } from './RunCharts';
import { RunReview } from './RunReview';
import { Waiting } from './State';
import { WeekCard } from './Week';
import { Facts } from './workout';

const FEELINGS = [{ value: 'easy', label: 'Easy' }, { value: 'right', label: 'Just right' }, { value: 'hard', label: 'Hard' }];
/** Coming back to a session later is not the moment to celebrate again. */
const MOMENT = 20_000;

/** What one finished session changed, worked out from its saved sets. */
export function SessionReview({ session, sets, library, sessions, outings, running }: { session: Session; sets: TrainingSet[]; library: Library; sessions: Session[]; outings: Outing[]; running: Running }) {
  const theme = useTheme();
  const today = useToday();
  const fresh = session.day === today;
  const { data, error, retry } = useRepo(async (repo) => { const [shapes, profile] = await Promise.all([repo.shapes(), repo.profile()]); return { shapes, profile }; });
  const [justDone] = useState(() => !!session.finished_at && Date.now() - Date.parse(session.finished_at) < MOMENT);
  // The whole page comes at once, so no button moves under a finger.
  if (!data) return <Waiting error={error} retry={retry} />;
  const { shapes, profile } = data;
  const review = sessionReview(session, sets, library);
  const outdoor = KINDS.flatMap((kind) => {
    const trips = tripsOf(kind, { sessions, sets, library, outings });
    const trip = trips.find((t) => t.session.id === session.id && (t.metres > 0 || t.recordings.length > 0));
    return trip ? [{ kind, trip, trips }] : [];
  });
  const routesOf = (trip: Trip) => trip.recordings.filter((id) => shapes[id]);
  const routes = outdoor.flatMap(({ trip }) => routesOf(trip));
  const records = review.filter((r) => r.record).length;
  const firsts = review.filter((r) => r.first).length;
  const faster = outdoor.flatMap(({ kind, trip, trips }) => newRecords(kind, trip, trips));
  const only = outdoor.length === 1 ? WORDS[outdoor[0]!.kind] : null;
  const saved = !fresh ? session.title : only && review.every((r) => library.find(r.id)?.category === only.category) ? `${only.title} saved` : 'Session saved';
  const minutes = sessionMinutes(session, sets);
  const count = sets.filter((s) => s.session_id === session.id).length;

  const remove = async () => {
    if (!await confirm('Delete this session?', 'Its sets disappear, and your records are worked out again without them. If you shared it, followers can’t see it any more.', 'Delete')) return;
    if (await keep((r) => r.deleteSession(session.id))) goBack();
  };

  const removeRoute = async () => {
    if (!await confirm(routes.length > 1 ? 'Delete these routes?' : 'Delete this route?', 'The line on the map and the charts drawn from it are deleted for good. Distance, time and records stay.', 'Delete')) return;
    await keep(async (r) => { for (const id of routes) await r.deleteRoutes(id); });
  };
  // The way someone went is the picture of the day. Without it, Mo is.
  const mapped = outdoor.find(({ trip }) => routesOf(trip).length);
  const best = records + faster.length > 0;
  const run = outdoor.find((o) => o.kind === 'run');
  const shared = outdoor.filter(({ trip }) => trip.metres > 0);

  return (
    <Screen onBack={goBack} over={fresh && justDone ? <Confetti /> : undefined} footer={<Button title="Done" onPress={() => (fresh ? router.dismissTo('/') : goBack())} />}
      top={mapped ? <RouteTop ids={routesOf(mapped.trip)} label={`Map of your ${mapped.kind}, ${distanceText(mapped.trip.metres)}`} />
        : <Hero move={fresh ? (best ? 'flex' : 'cheer') : 'idle'} mood={fresh ? (best ? 'proud' : 'joy') : 'happy'} height={230} />}>
      <Text kind="title" style={{ marginTop: space.xl }}>{faster.length === 1 ? `New record: ${faster[0]!.title.toLowerCase()}` : faster.length ? `${faster.length} new records` : records ? `${records} new ${records === 1 ? 'best' : 'bests'}` : saved}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, marginBottom: space.s }}>
        <Text tone="soft" style={{ flex: 1, minWidth: 0 }}>{fresh || best ? `${session.title}, ` : ''}{describeDay(session.day, today)}</Text>
        <Button kind="text" title="Rename" onPress={() => router.push(`/session/rename?id=${session.id}`)} />
      </View>
      {outdoor.length ? outdoor.map((o) => <OutdoorReview key={o.kind} {...o} />)
        : <Facts items={[{ label: 'Time', value: String(minutes), unit: 'min' }, { label: 'Sets', value: String(count) },
          records ? { label: records === 1 ? 'New best' : 'New bests', value: String(records) } : firsts ? { label: firsts === 1 ? 'First record' : 'First records', value: String(firsts) } : { label: 'Exercises', value: String(review.length) }]} />}
      <Section title="How did it feel?">
        <Choice columns={3} options={FEELINGS} selected={session.feeling ? [session.feeling] : []} onToggle={(feeling) => void keep((r) => r.rateSession(session.id, feeling))} />
      </Section>
      {fresh && profile ? <Section title="Your week"><WeekCard days={trainedDays(sets, library)} today={today} goal={profile.days_per_week} /></Section> : null}
      {run ? <RunCharts outings={run.trip.outings} /> : null}
      <Section title="What you did" card>
        {review.map((r, i) => {
          const step = library.find(r.id);
          return <Row key={r.id} title={r.title} detail={r.detail} left={step ? <Thumb move={step.move} /> : undefined} right={r.record ? <Icon name="trophy" color={theme.hue.train.text} /> : undefined} last={i === review.length - 1} onPress={step ? () => router.push(`/exercise/${r.id}`) : undefined} />;
        })}
      </Section>
      <RunReview session={session} sets={sets} library={library} sessions={sessions} running={running} today={today} />
      <ShareSection id={session.id} />
      {shared.map(({ kind }, i) => <Button key={kind} kind="quiet" style={{ marginTop: i ? space.s : space.xl }} icon="share" title={shared.length > 1 ? `Share the ${WORDS[kind].one} as image` : 'Share as image'} onPress={() => router.push(`/session/share?id=${session.id}&kind=${kind}`)} />)}
      <Button kind="quiet" style={{ marginTop: shared.length ? space.s : space.xl }} icon="edit" title="Edit this session" onPress={() => router.push(`/log?id=${session.id}`)} />
      {mapped ? <Button kind="danger" style={{ marginTop: space.s }} title={routes.length > 1 ? 'Delete only the routes' : 'Delete only the route'} onPress={() => void removeRoute()} /> : null}
      <Button kind="danger" style={{ marginTop: mapped ? 0 : space.s }} title="Delete this session" onPress={() => void remove()} />
    </Screen>
  );
}
