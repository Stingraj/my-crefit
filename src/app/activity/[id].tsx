import { router, useLocalSearchParams } from 'expo-router';

import { Hero } from '@/components/Hero';
import { paceFact, sportOf } from '@/components/recording';
import { Waiting } from '@/components/State';
import { Facts } from '@/components/workout';
import { getRepo, useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, goBack, Screen, Text } from '@/design/ui';
import { clock, dayLabel } from '@/domain/dates';
import { distanceText } from '@/domain/track';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';

/** What one recorded activity was. */
export default function ActivityPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday();
  const { data: activity, error, retry } = useRepo((repo) => repo.activity(id), id);
  if (activity === undefined) return <Waiting error={error} retry={retry} />;
  if (!activity) return <Screen onBack={goBack} title="This activity is gone"><Text tone="soft">It was deleted, on this phone or on another one.</Text></Screen>;

  const { sport, metres, moving_seconds, lost_seconds } = activity;
  const fresh = activity.day === today;
  const lost = Math.max(1, Math.round(lost_seconds / 60));
  const time = new Date(activity.started_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const remove = async () => {
    if (!await confirm(`Delete this ${sport}?`, 'Its totals disappear from your account too, and its route is removed from this phone. This can’t be undone.', 'Delete')) return;
    goBack();
    await (await getRepo()).deleteActivity(id);
  };

  return (
    <Screen onBack={goBack} footer={<Button title="Done" onPress={() => router.dismissTo('/')} />}
      top={<Hero move={fresh ? 'cheer' : 'idle'} mood={fresh ? 'joy' : 'happy'} height={230} />}>
      <Text kind="title" style={{ marginTop: space.xl }}>{fresh ? `${sportOf(sport).label} saved` : sportOf(sport).label}</Text>
      <Text tone="soft" style={{ marginBottom: space.l }}>{dayLabel(activity.day, today)}, {time}</Text>
      <Facts items={[{ label: 'Distance', value: distanceText(metres), unit: 'km' }, { label: 'Time', value: clock(moving_seconds) }, paceFact(sport, metres, moving_seconds * 1000)]} />
      {lost_seconds ? <Text tone="soft" style={{ marginTop: space.l }}>GPS was gone for {lost} {lost === 1 ? 'minute' : 'minutes'}. That part isn’t counted.</Text> : null}
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>Pauses aren’t counted. Your route stays on this phone.</Text>
      <Button kind="danger" style={{ marginTop: space.xl }} title={`Delete this ${sport}`} onPress={() => void remove()} />
    </Screen>
  );
}
