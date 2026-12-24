import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, Icon, Press, Row, Text } from '@/design/ui';
import { dayLabel, type Day } from '@/domain/dates';
import type { SharedCopy } from '@/domain/share';
import { MoFace, type Mood } from '@/mo/Mo';
import type { Activity, Person } from '@/social/api';
import { explain, useAction, useFriends } from '@/social/useSocial';

/** Mo with a few words, where there is nothing else to show. */
export function Nothing({ mood = 'happy', title, text, children }: { mood?: Mood; title?: string; text: string; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.nothing}>
      <MoFace mood={mood} size={96} background={theme.sun} />
      {title ? <Text kind="heading" center>{title}</Text> : null}
      <Text tone="soft" center accessibilityLiveRegion="polite">{text}</Text>
      {children}
    </View>
  );
}

/** While a Friends screen reads from the server, or when that failed. */
export function Loading({ error, retry }: { error: Error | null; retry: () => void }) {
  const theme = useTheme();
  if (!error) return <ActivityIndicator style={{ marginTop: space.xxxl }} color={theme.ink} accessibilityLabel="Loading" />;
  return <Nothing mood="worried" text={explain(error)}><Button kind="quiet" title="Try again" onPress={retry} /></Nothing>;
}

export const Failed = ({ text }: { text: string | null }) => (text ? <Text kind="small" tone="error" style={{ marginTop: space.s }} accessibilityLiveRegion="assertive">{text}</Text> : null);

/** The first letter of someone's name. */
function Initial({ name }: { name: string }) {
  const theme = useTheme();
  return <View aria-hidden style={[styles.initial, { backgroundColor: theme.hue.train.tint }]}><Text kind="heading" maxFontSizeMultiplier={1} style={{ color: theme.hue.train.text }}>{[...name.trim()][0]?.toUpperCase()}</Text></View>;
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
  const theme = useTheme();
  const hidden = activity.results.length - most;
  return (
    <View style={{ gap: space.s }}>
      <View>
        <Text kind="heading">{activity.title}</Text>
        <Text tone="soft">{dayLabel(activity.day, today)}, {minutesText(activity.minutes)}</Text>
      </View>
      {activity.results.slice(0, most).map((r, i) => (
        <View key={i} style={styles.result}>
          <View style={{ flex: 1 }}>
            {activity.results.length === 1 && r.title === activity.title ? null : <Text kind="strong">{r.title}</Text>}
            <Text kind="small" tone="soft">{r.detail}{r.best ? ', new best' : ''}</Text>
          </View>
          {r.best ? <Icon name="trophy" size={22} color={theme.hue.train.text} /> : null}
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
  if (activity.user_id === me.user_id) return <View style={styles.action}><Icon name="heart" size={20} color={theme.soft} /><Text kind="label" tone="soft">{count} kudos</Text></View>;
  const toggle = async () => {
    setTapped({ on: activity, mine: !mine });
    if (!await act(() => social.kudos(activity.id, !mine))) setTapped(null);
  };
  return (
    <View>
      <Press label={`${mine ? 'Take back your kudos' : 'Give kudos'}, ${count} so far`} disabled={busy} onPress={() => void toggle()} round={radius.pill} face={mine ? theme.hue.train.tint : theme.fill} inner={styles.pill}>
        <Icon name="heart" size={20} filled={mine} color={mine ? theme.accent : theme.ink} />
        <Text kind="label" style={mine ? { color: theme.hue.train.text } : null}>{count} kudos</Text>
      </Press>
      <Failed text={failed} />
    </View>
  );
}

export function ActivityCard({ activity, today, person = true }: { activity: Activity; today: Day; person?: boolean }) {
  const theme = useTheme();
  const open = () => router.push(`/friends/activity/${activity.id}`);
  const comments = `${activity.comments} ${activity.comments === 1 ? 'comment' : 'comments'}`;
  return (
    <Card style={person ? styles.card : undefined}>
      {person ? <PersonRow person={activity.person} last /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={[`${activity.title}, ${dayLabel(activity.day, today)}, ${minutesText(activity.minutes)}`, ...activity.results.slice(0, 3).map((r) => `${r.title}, ${r.detail}${r.best ? ', new best' : ''}`), ...(activity.results.length > 3 ? [`${activity.results.length - 3} more`] : [])].join('. ')} onPress={open} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <ActivityBody activity={activity} today={today} most={3} />
      </Pressable>
      <View style={styles.actions}>
        <Kudos activity={activity} />
        <Press label={`${comments} on ${activity.title}`} onPress={open} round={radius.pill} face={theme.fill} inner={styles.pill}>
          <Icon name="comment" size={20} /><Text kind="label">{comments}</Text>
        </Press>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  nothing: { alignItems: 'center', gap: space.m, paddingVertical: space.xxl },
  initial: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  card: { paddingTop: space.xs },
  result: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: space.m },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: space.l },
});
