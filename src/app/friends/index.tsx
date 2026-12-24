import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ActivityCard, Failed, Loading, Nothing, PersonRow } from '@/components/friends/parts';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Icon, Row, Screen, Section, Segments, Text } from '@/design/ui';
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

const FindButton = ({ kind = 'quiet' }: { kind?: 'quiet' | 'primary' }) => <Button kind={kind} icon="search" style={{ marginTop: space.l }} title="Find a friend" onPress={() => router.push('/friends/find')} />;

function Feed() {
  const { social } = useFriends();
  const today = useToday();
  const [count, setCount] = useState(FEED_PAGE);
  const { data, error, reload } = useServer(() => social.feed({ count }), count);
  if (!data) return <Loading error={error} retry={() => void reload()} />;
  if (!data.length) return <Nothing title="Nothing shared yet" text="What you and the people you follow share shows up here. To share something, open a finished session."><FindButton kind="primary" /></Nothing>;
  return (
    <View style={{ marginTop: space.l, gap: space.m }}>
      {data.map((activity) => <ActivityCard key={activity.id} activity={activity} today={today} />)}
      {error ? <><Text tone="error" center accessibilityLiveRegion="polite">This couldn’t be loaded. Check your connection.</Text><Button kind="text" title="Try again" onPress={() => void reload()} /></> : data.length >= count ? <Button kind="text" title="Show older" onPress={() => setCount(count + FEED_PAGE)} /> : null}
    </View>
  );
}

function Week() {
  const theme = useTheme();
  const { social, me } = useFriends();
  const today = useToday();
  const { data, error, reload } = useServer(() => social.leaderboard(today), today);
  if (!data) return <Loading error={error} retry={() => void reload()} />;
  const text = (days: number, minutes: number) => `${days} ${days === 1 ? 'day' : 'days'}, ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  return (
    <View style={{ marginTop: space.l }}>
      <Text tone="soft">Monday to Sunday. Training days count first, then minutes. Only shared sessions count.</Text>
      <Card style={{ marginTop: space.l, paddingVertical: space.xs }}>
        {data.map((p, i) => (
          <Row key={p.user_id} last={i === data.length - 1} title={p.user_id === me.user_id ? `${p.name} (you)` : p.name} detail={text(p.days, p.minutes)}
            left={<Text kind="figure" style={{ minWidth: 36 }} accessibilityLabel={`Place ${p.place}`}>{p.place}</Text>} right={p.place === 1 && p.days ? <Icon name="trophy" color={theme.hue.train.text} /> : undefined} />
        ))}
      </Card>
      {data.length === 1 ? <><Text tone="soft" style={{ marginTop: space.l }}>Follow someone to compare your weeks.</Text><FindButton /></> : null}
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
            <Card key={p.user_id} style={{ marginBottom: space.m, paddingTop: space.xs }}>
              <PersonRow person={p} last />
              <View style={{ flexDirection: 'row', gap: space.s }}>
                <Button style={{ flex: 1 }} title="Approve" accessibilityHint={`${p.name} will see what you share`} disabled={busy} onPress={() => change(() => social.accept(p.user_id))} />
                <Button style={{ flex: 1 }} kind="quiet" title="Decline" accessibilityHint={`${p.name} isn’t told`} disabled={busy} onPress={() => change(() => social.remove(p.user_id))} />
              </View>
            </Card>
          ))}
        </Section>
      ) : null}
      {none ? <Nothing text="Nobody here yet. Give a friend your username, or ask for theirs." /> : null}
      {data.following.length ? <Section title="You follow" card>{data.following.map((p, i) => <PersonRow key={p.user_id} person={p} value={p.status === 'pending' ? 'Not approved yet' : undefined} last={isLast(data.following, i)} />)}</Section> : null}
      {data.followers.length ? <Section title="Your followers" card>{data.followers.map((p, i) => <PersonRow key={p.user_id} person={p} last={isLast(data.followers, i)} />)}</Section> : null}
      <Section title="How friends see you" card><Row title={me.name} detail={`@${me.username}`} onPress={() => router.push('/friends/me')} last /></Section>
      {data.blocked.length ? (
        <Section title="Blocked" card>
          {data.blocked.map((p) => (
            <View key={p.user_id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: space.xs }}>
              <View style={{ flex: 1 }}><Text kind="strong">{p.name}</Text><Text kind="small" tone="soft">@{p.username}</Text></View>
              <Button kind="text" title="Report" accessibilityHint={`Reports ${p.name}, with what they wrote to you`} onPress={() => router.push({ pathname: '/friends/report', params: { kind: 'person', id: p.user_id, person: p.user_id, name: p.name } })} />
              <Button kind="text" title="Unblock" accessibilityHint={`${p.name} can find you again and ask to follow you`} disabled={busy} onPress={() => change(() => social.unblock(p.user_id))} />
            </View>
          ))}
        </Section>
      ) : null}
    </View>
  );
}
