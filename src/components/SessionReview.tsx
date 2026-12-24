import { router } from 'expo-router';

import type { Library } from '@/content/library';
import { getRepo, type Session, type TrainingSet } from '@/db';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Choice, goBack, Icon, Row, Screen, Section, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { sessionMinutes, sessionReview } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';

import { Hero, Thumb } from './Hero';
import { Facts } from './workout';

const FEELINGS = [{ value: 'easy', label: 'Easy' }, { value: 'right', label: 'Just right' }, { value: 'hard', label: 'Hard' }];

/** What one finished session changed, worked out from its saved sets. */
export function SessionReview({ session, sets, library }: { session: Session; sets: TrainingSet[]; library: Library }) {
  const theme = useTheme();
  const today = useToday();
  const review = sessionReview(session, sets, library);
  const records = review.filter((r) => r.record).length;
  const minutes = sessionMinutes(session, sets);
  const count = sets.filter((s) => s.session_id === session.id).length;
  const fresh = session.day === today;

  const remove = async () => {
    if (!await confirm('Delete this session?', 'Its sets disappear, and your records are worked out again without them.', 'Delete')) return;
    await (await getRepo()).deleteSession(session.id);
    goBack();
  };

  return (
    <Screen onBack={goBack} footer={<Button title="Done" onPress={() => (fresh ? router.dismissTo('/') : goBack())} />}
      top={<Hero move={fresh ? (records ? 'flex' : 'cheer') : 'idle'} mood={fresh ? (records ? 'proud' : 'joy') : 'happy'} height={230} />}>
      <Text kind="title" style={{ marginTop: space.xl }}>{records ? `${records} new ${records === 1 ? 'best' : 'bests'}` : fresh ? 'Session saved' : session.title}</Text>
      <Text tone="soft" style={{ marginBottom: space.l }}>{fresh || records ? `${session.title}, ` : ''}{describeDay(session.day, today)}</Text>
      <Facts items={[{ label: 'Time', value: String(minutes), unit: 'min' }, { label: 'Sets', value: String(count) }, { label: 'New bests', value: String(records) }]} />
      <Section title="What you did" card>
        {review.map((r, i) => {
          const step = library.find(r.id);
          return <Row key={r.id} title={r.title} detail={r.detail} left={step ? <Thumb move={step.move} /> : undefined} right={r.record ? <Icon name="trophy" color={theme.hue.train.text} /> : undefined} last={i === review.length - 1} onPress={step ? () => router.push(`/exercise/${r.id}`) : undefined} />;
        })}
      </Section>
      <Section title="How did it feel?">
        <Choice columns={3} options={FEELINGS} selected={session.feeling ? [session.feeling] : []} onToggle={(feeling) => void getRepo().then((r) => r.rateSession(session.id, feeling))} />
      </Section>
      <Button kind="quiet" style={{ marginTop: space.xl }} icon="edit" title="Edit this session" onPress={() => router.push(`/log?id=${session.id}`)} />
      <Button kind="danger" style={{ marginTop: space.s }} title="Delete this session" onPress={() => void remove()} />
    </Screen>
  );
}
