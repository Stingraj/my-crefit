import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Icon, Row, tap, Text } from '@/design/ui';
import { dayLabel, type Day } from '@/domain/dates';
import type { SharedCopy } from '@/domain/share';
import type { Activity, Person } from '@/social/api';
import { explain, useAction, useFriends } from '@/social/useSocial';

/** While a Friends screen reads from the server, or when that failed. */
export function Loading({ error, retry }: { error: Error | null; retry: () => void }) {
  const theme = useTheme();
  if (!error) return <ActivityIndicator style={{ marginTop: space.xxxl }} color={theme.ink} accessibilityLabel="Loading" />;
  return (
    <View style={{ marginTop: space.xl, gap: space.l }}>
      <Text accessibilityLiveRegion="polite">{explain(error)}</Text>
      <Button kind="quiet" title="Try again" onPress={retry} />
    </View>
  );
}

export const Failed = ({ text }: { text: string | null }) => (text ? <Text kind="small" tone="error" style={{ marginTop: space.s }} accessibilityLiveRegion="assertive">{text}</Text> : null);

/** The first letter of someone's name. */
function Initial({ name }: { name: string }) {
  const theme = useTheme();
  return <View aria-hidden style={[styles.initial, { backgroundColor: theme.fill }]}><Text kind="strong" maxFontSizeMultiplier={1}>{[...name.trim()][0]?.toUpperCase()}</Text></View>;
}

export function PersonRow({ person, detail, value, last }: { person: Person; detail?: string; value?: string; last?: boolean }) {
  const { me } = useFriends();
  return (
    <Row left={<Initial name={person.name} />} title={person.user_id === me.user_id ? `${person.name} (you)` : person.name} detail={detail ?? `@${person.username}`} value={value} last={last}
      onPress={() => router.push(`/friends/person/${person.username}`)} />
  );
}

const minutesText = (minutes: number) => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;

/** Everything a follower sees of a session. The preview before sharing draws the same thing. */
export function ActivityBody({ activity, today, most = Infinity }: { activity: SharedCopy; today: Day; most?: number }) {
  const hidden = activity.results.length - most;
  return (
    <View style={{ gap: space.s }}>
      <View>
        <Text kind="heading">{activity.title}</Text>
        <Text tone="soft">{dayLabel(activity.day, today)}, {minutesText(activity.minutes)}</Text>
      </View>
      {activity.results.slice(0, most).map((r, i) => (
        <View key={i}>
          {activity.results.length === 1 && r.title === activity.title ? null : <Text>{r.title}</Text>}
          <Text kind="small" tone="soft">{r.detail}{r.best ? ', new best' : ''}</Text>
        </View>
      ))}
      {hidden > 0 ? <Text kind="small" tone="soft">{hidden} more</Text> : null}
    </View>
  );
}

/** Give or take back kudos. Your own activity only shows the number. */
export function Kudos({ activity }: { activity: Activity }) {
  const theme = useTheme();
  const { social, me } = useFriends();
  const { busy, failed, act } = useAction();
  // What you just tapped, until the next answer from the server.
  const [tapped, setTapped] = useState<{ on: Activity; mine: boolean } | null>(null);
  const mine = tapped?.on === activity ? tapped.mine : activity.mine;
  const count = activity.kudos + Number(mine) - Number(activity.mine);
  if (activity.user_id === me.user_id) return <View style={styles.action}><Icon name="heart" size={22} color={theme.soft} /><Text kind="label" tone="soft">{count} kudos</Text></View>;
  const toggle = async () => {
    setTapped({ on: activity, mine: !mine });
    if (!await act(() => social.kudos(activity.id, !mine))) setTapped(null);
  };
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${mine ? 'Take back your kudos' : 'Give kudos'}, ${count} so far`} disabled={busy} onPress={() => { tap(mine ? 'light' : 'success'); void toggle(); }}
        style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
        <Icon name="heart" size={22} fill={mine ? theme.accent : 'none'} color={mine ? theme.accent : theme.ink} />
        <Text kind="label">{count} kudos</Text>
      </Pressable>
      <Failed text={failed} />
    </View>
  );
}

export function ActivityCard({ activity, today, person = true }: { activity: Activity; today: Day; person?: boolean }) {
  const theme = useTheme();
  const open = () => { tap(); router.push(`/friends/activity/${activity.id}`); };
  const comments = `${activity.comments} ${activity.comments === 1 ? 'comment' : 'comments'}`;
  return (
    <View style={[styles.card, { borderBottomColor: theme.track }]}>
      {person ? <PersonRow person={activity.person} last /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${activity.title}, ${dayLabel(activity.day, today)}, ${minutesText(activity.minutes)}`} onPress={open} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <ActivityBody activity={activity} today={today} most={3} />
      </Pressable>
      <View style={styles.actions}>
        <Kudos activity={activity} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${comments} on ${activity.title}`} onPress={open} style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
          <Icon name="comment" size={22} /><Text kind="label">{comments}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  initial: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  card: { paddingVertical: space.m, borderBottomWidth: line.hair },
  actions: { flexDirection: 'row', gap: space.xl, marginTop: space.xs },
  action: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 48 },
});
