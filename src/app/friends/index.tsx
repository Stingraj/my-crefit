import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ActivityCard, Failed, Loading, PersonRow } from '@/components/friends/parts';
import { Segments } from '@/components/Segments';
import { space } from '@/design/tokens';
import { Button, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { useToday } from '@/lib/history';
import { FEED_PAGE, type Person } from '@/social/api';
import { useAction, useFriends, useServer } from '@/social/useSocial';

const VIEWS = [{ value: 'feed', label: 'Feed' }, { value: 'week', label: 'This week' }, { value: 'people', label: 'People' }] as const;
type Tab = (typeof VIEWS)[number]['value'];

export default function Friends() {
  const { view: first } = useLocalSearchParams<{ view?: Tab }>();
  const [view, setView] = useState<Tab>(VIEWS.find((v) => v.value === first)?.value ?? 'feed');
  return (
    <Screen onBack={goBack} title="Friends">
      <Segments options={VIEWS} value={view} onChange={setView} />
      {view === 'feed' ? <Feed /> : view === 'week' ? <Week /> : <People />}
    </Screen>
  );
}

const FindButton = ({ kind = 'quiet' }: { kind?: 'quiet' | 'primary' }) => <Button kind={kind} style={{ marginTop: space.l }} title="Find a friend" onPress={() => router.push('/friends/find')} />;

function Feed() {
  const { social } = useFriends();
  const today = useToday();
  const [count, setCount] = useState(FEED_PAGE);
  const { data, error, reload } = useServer(() => social.feed({ count }), count);
  if (!data) return <Loading error={error} retry={() => void reload()} />;
  if (!data.length) {
    return (
      <View style={{ marginTop: space.xl }}>
        <Text kind="heading">Nothing shared yet</Text>
        <Text tone="soft">What you and the people you follow share shows up here. To share something, open a finished session.</Text>
        <FindButton kind="primary" />
      </View>
    );
  }
  return (
    <View>
      {data.map((activity) => <ActivityCard key={activity.id} activity={activity} today={today} />)}
      {data.length >= count ? <Button kind="text" title="Show older" onPress={() => setCount(count + FEED_PAGE)} /> : null}
    </View>
  );
}

function Week() {
  const { social, me } = useFriends();
  const today = useToday();
  const { data, error, reload } = useServer(() => social.leaderboard(today), today);
  if (!data) return <Loading error={error} retry={() => void reload()} />;
  const text = (days: number, minutes: number) => `${days} ${days === 1 ? 'day' : 'days'}, ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  return (
    <View style={{ marginTop: space.l }}>
      <Text tone="soft">Monday to Sunday. Training days count first, then minutes. Only shared sessions count.</Text>
      <View style={{ marginTop: space.s }}>
        {data.map((p, i) => (
          <Row key={p.user_id} last={i === data.length - 1} title={p.user_id === me.user_id ? `${p.name} (you)` : p.name} detail={text(p.days, p.minutes)}
            left={<Text kind="figure" style={{ minWidth: 36 }} accessibilityLabel={`Place ${p.place}`}>{p.place}</Text>} />
        ))}
      </View>
      {data.length === 1 ? <><Text tone="soft">Follow someone to compare your weeks.</Text><FindButton /></> : null}
    </View>
  );
}

function People() {
  const { social, me } = useFriends();
  const { data, error, reload } = useServer(async () => {
    const [people, blocked] = await Promise.all([social.people(), social.blocked()]);
    return { ...people, blocked };
  });
  const { busy, failed, act } = useAction();
  if (!data) return <Loading error={error} retry={() => void reload()} />;
  const change = (work: () => Promise<unknown>) => void act(async () => { await work(); await reload(); });
  const none = !data.requests.length && !data.following.length && !data.followers.length;
  const isLast = (list: Person[], i: number) => i === list.length - 1;
  return (
    <View>
      <FindButton />
      <Failed text={failed} />
      {data.requests.length ? (
        <Section title="Wants to follow you">
          {data.requests.map((p) => (
            <View key={p.user_id} style={{ marginBottom: space.m }}>
              <PersonRow person={p} last />
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button style={{ flex: 1 }} title="Approve" accessibilityHint={`${p.name} will see what you share`} disabled={busy} onPress={() => change(() => social.accept(p.user_id))} />
                <Button style={{ flex: 1 }} kind="quiet" title="Decline" accessibilityHint={`${p.name} isn’t told`} disabled={busy} onPress={() => change(() => social.remove(p.user_id))} />
              </View>
            </View>
          ))}
        </Section>
      ) : null}
      {none ? <Text tone="soft" style={{ marginTop: space.xl }}>Nobody here yet. Give a friend your username, or ask for theirs.</Text> : null}
      {data.following.length ? <Section title="You follow">{data.following.map((p, i) => <PersonRow key={p.user_id} person={p} value={p.status === 'pending' ? 'Not approved yet' : undefined} last={isLast(data.following, i)} />)}</Section> : null}
      {data.followers.length ? <Section title="Your followers">{data.followers.map((p, i) => <PersonRow key={p.user_id} person={p} last={isLast(data.followers, i)} />)}</Section> : null}
      <Section title="How friends see you"><Row title={me.name} detail={`@${me.username}`} onPress={() => router.push('/friends/me')} last /></Section>
      {data.blocked.length ? (
        <Section title="Blocked">
          {data.blocked.map((p) => (
            <View key={p.user_id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Text kind="strong">{p.name}</Text><Text kind="small" tone="soft">@{p.username}</Text></View>
              <Button kind="text" title="Unblock" accessibilityHint={`${p.name} can find you again and ask to follow you`} disabled={busy} onPress={() => change(() => social.unblock(p.user_id))} />
            </View>
          ))}
        </Section>
      ) : null}
    </View>
  );
}
