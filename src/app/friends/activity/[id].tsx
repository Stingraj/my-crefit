import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActivityBody, Failed, Kudos, Loading, PersonRow } from '@/components/friends/parts';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Card, Field, goBack, Screen, Section, Text } from '@/design/ui';
import { dayLabel, toDay } from '@/domain/dates';
import { confirm } from '@/lib/confirm';
import { useToday } from '@/lib/history';
import type { Comment } from '@/social/api';
import { useAction, useFriends, useServer } from '@/social/useSocial';

export default function ActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { social, me } = useFriends();
  const today = useToday();
  const [body, setBody] = useState('');
  const { busy, failed, act } = useAction();
  const { data, error, reload } = useServer(async () => {
    const [activity, comments] = await Promise.all([social.activity(id), social.comments(id)]);
    return { activity, comments };
  });
  if (!data) return <Screen onBack={goBack}><Loading error={error} retry={() => void reload()} /></Screen>;
  const { activity, comments } = data;
  if (!activity) return <Screen onBack={goBack} title="Not available"><Text>This session isn’t shared with you.</Text></Screen>;

  const own = activity.user_id === me.user_id;
  const send = () => act(async () => { await social.comment(id, body); setBody(''); await reload(); });
  const remove = async (comment: Comment) => {
    if (await confirm('Delete this comment?', 'It can’t be brought back.', 'Delete')) await act(async () => { await social.deleteComment(comment.id); await reload(); });
  };
  return (
    <Screen onBack={goBack}>
      <Card style={{ paddingTop: space.xs }}>
        <PersonRow person={activity.person} last />
        <ActivityBody activity={activity} today={today} />
        <View style={{ marginTop: space.m, alignItems: 'flex-start' }}><Kudos activity={activity} /></View>
      </Card>

      <Section title="Comments">
        {comments.length ? <Card style={styles.comments}>{comments.map((c, i) => (
          <View key={c.id} style={[styles.comment, i > 0 && { borderTopWidth: line.hair, borderTopColor: theme.track }]}>
            <Text kind="label">{c.person?.name ?? 'Someone'}<Text kind="small" tone="soft">{`  ${dayLabel(toDay(new Date(c.created_at)), today)}`}</Text></Text>
            <Text>{c.body}</Text>
            <View style={styles.actions}>
              {own || c.user_id === me.user_id ? <Button kind="text" title="Delete" accessibilityHint={`Deletes “${c.body}”`} disabled={busy} onPress={() => void remove(c)} /> : null}
              {c.user_id !== me.user_id && c.person ? <Button kind="text" title="Report" accessibilityHint={`Reports “${c.body}”`} onPress={() => router.push({ pathname: '/friends/report', params: { kind: 'comment', id: c.id, person: c.user_id, name: c.person!.name } })} /> : null}
            </View>
          </View>
        ))}</Card> : null}
        <View style={{ gap: space.m }}>
          <Field label="Write a comment" value={body} onChangeText={setBody} multiline maxLength={500} />
          <Failed text={failed} />
          <Button title="Send comment" busy={busy} disabled={!body.trim()} onPress={() => void send()} />
        </View>
      </Section>
      {own ? <Button kind="quiet" style={{ marginTop: space.xl }} title="Open my session" accessibilityHint="Edit it or stop sharing it" onPress={() => router.push(`/session/${id}`)} />
        : <Button kind="text" style={{ marginTop: space.xl }} title="Report this session" onPress={() => router.push({ pathname: '/friends/report', params: { kind: 'activity', id, person: activity.user_id, name: activity.person.name } })} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  comments: { paddingVertical: space.xs, marginBottom: space.l },
  comment: { paddingTop: space.m },
  // Buttons have padding of their own, so this lines their text up with the comment.
  actions: { flexDirection: 'row', gap: space.s, marginLeft: -space.m },
});
