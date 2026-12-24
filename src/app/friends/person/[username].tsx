import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ActivityCard, Failed, Loading } from '@/components/friends/parts';
import { space } from '@/design/tokens';
import { Button, Card, goBack, Screen, Section, Text } from '@/design/ui';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';
import { useAction, useFriends, useServer } from '@/social/useSocial';

export default function PersonScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { social, me } = useFriends();
  const today = useToday();
  const { busy, failed, act } = useAction();
  const [wait, setWait] = useState(false);
  const { data, error, reload } = useServer(async () => {
    const person = await social.find(username);
    return { person, shared: person ? await social.feed({ person: person.user_id }) : [] };
  });
  if (!data) return <Screen onBack={goBack}><Loading error={error} retry={() => void reload()} /></Screen>;
  const { person, shared } = data;
  if (!person) return <Screen onBack={goBack} title="Not found"><Text>Nobody has this username.</Text></Screen>;

  const { user_id: id, name } = person;
  const change = (work: () => Promise<unknown>) => void act(async () => { await work(); await reload(); });
  const leave = async () => { if (await confirm(`Stop following ${name}?`, 'To follow again, you have to ask again. Your kudos and comments there are deleted.', 'Stop following')) change(() => social.unfollow(id)); };
  const remove = async () => { if (await confirm(`Remove ${name} as a follower?`, 'They can’t see what you share any more, and their kudos and comments on it are deleted. They aren’t told.', 'Remove')) change(() => social.remove(id)); };
  const block = async () => {
    if (!await confirm(`Block ${name}?`, 'You stop following each other and can’t see each other anywhere in Friends. Kudos and comments between you are deleted. They aren’t told. If you report them later, the report still holds what they wrote to you.', 'Block')) return;
    if (await act(() => social.block(id))) router.dismissTo('/friends?view=people');
  };
  const cards = shared.map((activity) => <ActivityCard key={activity.id} activity={activity} today={today} person={false} />);
  const list = <View style={{ gap: space.m }}>{cards}</View>;

  if (id === me.user_id) {
    return (
      <Screen onBack={goBack} title={`${name} (you)`}>
        <Text tone="soft">@{person.username}</Text>
        <Button kind="quiet" style={{ marginTop: space.l }} title="Change name or username" onPress={() => router.push('/friends/me')} />
        <Section title="What you share">{cards.length ? list : <Text tone="soft">Nothing. Your sessions are private.</Text>}</Section>
      </Screen>
    );
  }
  return (
    <Screen onBack={goBack} title={name}>
      <Text tone="soft">@{person.username}{person.follower === 'accepted' ? ', follows you' : ''}</Text>
      <View style={{ marginTop: space.l, gap: space.s }}>
        {person.follower === 'pending' ? (
          <Card style={{ gap: space.m, marginBottom: space.l }}>
            <Text>{name} wants to follow you and see what you share.</Text>
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <Button style={{ flex: 1 }} title="Approve" disabled={busy} onPress={() => change(() => social.accept(id))} />
              <Button style={{ flex: 1 }} kind="quiet" title="Decline" disabled={busy} onPress={() => change(() => social.remove(id))} />
            </View>
          </Card>
        ) : null}
        {wait && person.status === null ? <Text tone="soft" accessibilityLiveRegion="polite">{name} said no to your last request. You can ask again after 30 days.</Text>
          : person.status === null ? <><Text tone="soft">You see what {name} shares after they approve you.</Text><Button kind={person.follower === 'pending' ? 'quiet' : 'primary'} title="Ask to follow" busy={busy} onPress={() => change(async () => setWait(await social.request(id) === 'wait'))} /></>
          : person.status === 'pending' ? <><Text tone="soft">Waiting for {name} to approve you.</Text><Button kind="quiet" title="Take back my request" busy={busy} onPress={() => change(() => social.unfollow(id))} /></>
            : <Button kind="quiet" title="Stop following" busy={busy} onPress={() => void leave()} />}
      </View>
      <Failed text={failed} />
      {person.status === 'accepted' ? <Section title="Shared sessions">{cards.length ? list : <Text tone="soft">Nothing shared yet.</Text>}</Section> : null}
      <View style={{ marginTop: space.xxl }}>
        {person.follower === 'accepted' ? <Button kind="text" title="Remove as follower" disabled={busy} onPress={() => void remove()} /> : null}
        <Button kind="text" title={`Report ${name}`} onPress={() => router.push({ pathname: '/friends/report', params: { kind: 'person', id, person: id, name } })} />
        <Button kind="danger" title={`Block ${name}`} disabled={busy} onPress={() => void block()} />
      </View>
    </Screen>
  );
}
