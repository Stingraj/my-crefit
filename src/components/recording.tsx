import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Activity } from '@/db';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Badge, Icon, Press, Row, Text, type IconName } from '@/design/ui';
import { clock, dayLabel, type Day } from '@/domain/dates';
import { distanceText, metresOf, paceText, QUIET, speedText, timeOf, usesSpeed, WEAK, type Sport } from '@/domain/track';
import type { MoveName } from '@/mo/Mo';
import { useRecorder } from '@/record';

import { PlayButton } from './workout';

export const SPORTS: { value: Sport; label: string; icon: IconName; move: MoveName }[] = [
  { value: 'run', label: 'Run', icon: 'run', move: 'run' }, { value: 'walk', label: 'Walk', icon: 'walk', move: 'wave' },
  { value: 'ride', label: 'Ride', icon: 'ride', move: 'cheer' }, { value: 'skate', label: 'Skate', icon: 'skate', move: 'skate' },
];
export const sportOf = (sport: Sport) => SPORTS.find((s) => s.value === sport)!;

/** The current time, a few times a second while something is running. */
export function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

/** Pace for feet, speed for wheels. */
export const paceFact = (sport: Sport, metres: number, ms: number) => (usesSpeed(sport)
  ? { label: 'Speed', value: speedText(metres, ms), unit: 'km/h' } : { label: 'Pace', value: paceText(metres, ms), unit: '/km' });

export type Signal = { level: 'none' | 'weak' | 'fair' | 'good'; text: string };
export function signalOf(heard: { at: number; accuracy: number | null } | null, now: number): Signal {
  if (!heard || now - heard.at > QUIET) return { level: 'none', text: 'Looking for GPS' };
  const accuracy = heard.accuracy ?? 0;
  return accuracy > WEAK ? { level: 'weak', text: 'GPS is weak here' } : accuracy > 20 ? { level: 'fair', text: 'GPS is fair' } : { level: 'good', text: 'GPS is good' };
}

export function SignalLine({ signal, onStage }: { signal: Signal; onStage?: boolean }) {
  const theme = useTheme();
  const color = signal.level === 'good' ? theme.hue.food.main : signal.level === 'fair' ? theme.amber : theme.accent;
  return (
    <View style={styles.signal}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text kind="label" tone={onStage ? 'onStageSoft' : 'soft'} accessibilityLiveRegion="polite">{signal.text}</Text>
    </View>
  );
}

/** Takes the place of today's plan while an activity isn't finished. */
export function RecordingCard({ otherwise }: { otherwise: ReactNode }) {
  const theme = useTheme();
  const { activity, track } = useRecorder();
  const now = useNow(track?.state === 'recording');
  if (!activity || !track) return otherwise;
  const title = `Continue your ${activity.sport}`;
  const detail = `${distanceText(metresOf(track))} km, ${clock(timeOf(track, now) / 1000)}`;
  return (
    <Press label={`${title}. ${detail}`} onPress={() => router.push('/record')} face={theme.stage} edge={theme.accentEdge} round={radius.l} inner={styles.card}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text kind="label" tone="onStageSoft">{track.state === 'paused' ? 'Paused' : 'Recording now'}</Text>
        <Text kind="heading" tone="onStage" style={{ fontSize: 23, lineHeight: 28 }}>{title}</Text>
        <View style={styles.signal}><Icon name={sportOf(activity.sport).icon} size={16} color={theme.onStageSoft} /><Text kind="label" tone="onStageSoft">{detail}</Text></View>
      </View>
      <PlayButton />
    </Press>
  );
}

export function ActivityRow({ activity, today, last }: { activity: Activity; today: Day; last?: boolean }) {
  const { sport, metres, moving_seconds } = activity;
  const pace = paceFact(sport, metres, moving_seconds * 1000);
  return <Row left={<Badge icon={sportOf(sport).icon} topic="train" />} title={`${distanceText(metres)} km ${sport}`} detail={`${dayLabel(activity.day, today)}, ${clock(moving_seconds)}, ${pace.value} ${pace.unit}`} onPress={() => router.push(`/activity/${activity.id}`)} last={last} />;
}

const styles = StyleSheet.create({
  signal: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  dot: { width: 10, height: 10, borderRadius: 5 },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.l, padding: space.l },
});
