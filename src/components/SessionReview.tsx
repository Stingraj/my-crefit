import { router } from 'expo-router';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { RunReview } from '@/components/RunReview';
import type { Library } from '@/content/library';
import { getRepo, type Session, type TrainingSet } from '@/db';
import { space } from '@/design/tokens';
import { Button, Choice, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { sessionMinutes, sessionReview, type Running } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';

const FEELINGS = [{ value: 'easy', label: 'Easy' }, { value: 'right', label: 'Just right' }, { value: 'hard', label: 'Hard' }];

/** What one finished session changed, worked out from its saved sets. */
export function SessionReview({ session, sets, library, sessions, running }: { session: Session; sets: TrainingSet[]; library: Library; sessions: Session[]; running: Running }) {
  const today = useToday();
  const review = sessionReview(session, sets, library);
  const records = review.filter((r) => r.record).length;
  const minutes = sessionMinutes(session, sets);
  const fresh = session.day === today;

  const remove = async () => {
    if (!await confirm('Delete this session?', 'Its sets disappear, and your records are worked out again without them.', 'Delete')) return;
    await (await getRepo()).deleteSession(session.id);
    goBack();
  };

  return (
    <Screen onBack={goBack} footer={<Button title="Done" onPress={() => (fresh ? router.dismissTo('/') : goBack())} />}>
      <View style={{ alignItems: 'center' }}><Athlete move={fresh ? 'celebrate' : 'stand'} height={180} /></View>
      <Text kind="title" style={{ marginTop: space.l }}>{records ? `${records} new ${records === 1 ? 'best' : 'bests'}` : fresh ? 'Session saved' : session.title}</Text>
      <Text tone="soft">{fresh || records ? `${session.title}, ` : ''}{describeDay(session.day, today)}, {minutes} {minutes === 1 ? 'minute' : 'minutes'}</Text>
      <View style={{ marginTop: space.l }}>{review.map((r, i) => <Row key={r.id} title={r.title} detail={r.detail} last={i === review.length - 1} onPress={library.find(r.id) ? () => router.push(`/exercise/${r.id}`) : undefined} />)}</View>
      <RunReview session={session} sets={sets} library={library} sessions={sessions} running={running} today={today} />
      <Section title="How did it feel?">
        <Choice columns={3} options={FEELINGS} selected={session.feeling ? [session.feeling] : []} onToggle={(feeling) => void getRepo().then((r) => r.rateSession(session.id, feeling))} />
      </Section>
      <Button kind="quiet" style={{ marginTop: space.xl }} title="Edit this session" onPress={() => router.push(`/log?id=${session.id}`)} />
      <Button kind="danger" title="Delete this session" onPress={() => void remove()} />
    </Screen>
  );
}
