import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getRepo } from '@/db';
import { Rings } from '@/design/Rings';
import { useTheme } from '@/design/theme';
import { radius, space, type Topic } from '@/design/tokens';
import { Card, Icon, Press, Text, type IconName } from '@/design/ui';
import type { Day } from '@/domain/dates';
import { addUp, latestWeight, mealsOn, slotAt, targetOf } from '@/domain/food';
import { sleepMinutes } from '@/domain/sleep';
import { sessionMinutes, type History } from '@/domain/today';

const GLASS = 250;

type Measure = { topic: Topic; name: string; value: string; goal: string; part: number | null; go: () => void };

/** Training, water, sleep and food of one day in one place. A line opens its page, a button adds something at once. */
export function DayCard({ history }: { history: History }) {
  const theme = useTheme();
  const { profile, today } = history;
  const night = history.nights.find((n) => n.day === today);
  const slept = night ? sleepMinutes(night.bed_time, night.wake_time) : null;
  const saved = history.water.find((w) => w.day === today)?.ml ?? 0;
  // A glass counts the moment it is tapped. The saved number takes over as soon as it has caught up.
  const [tapped, setTapped] = useState<{ day: Day; ml: number } | null>(null);
  if (tapped && (tapped.day !== today || saved >= tapped.ml)) setTapped(null);
  const water = Math.max(saved, tapped?.day === today ? tapped.ml : 0);
  const drink = () => {
    setTapped((t) => ({ day: today, ml: Math.max(saved, t?.day === today ? t.ml : 0) + GLASS }));
    getRepo().then((r) => r.addWater(GLASS)).catch(() => setTapped(null));
  };
  const trained = history.sessions.filter((s) => s.day === today).reduce((n, s) => n + sessionMinutes(s, history.sets), 0);
  const eaten = addUp(mealsOn(history.meals, today));
  const target = targetOf(profile, latestWeight(history.weights), today);
  const number = (n: number) => n.toLocaleString('en-IN');

  const measures: Measure[] = [
    { topic: 'train', name: 'Training', value: String(trained), goal: `of ${profile.minutes_per_day} min`, part: trained / profile.minutes_per_day, go: () => router.push('/progress?metric=training') },
    { topic: 'food', name: 'Food', value: number(eaten.kcal), goal: target ? `of ${number(target.kcal)} kcal` : 'kcal', part: target ? eaten.kcal / target.kcal : null, go: () => router.push('/food') },
    { topic: 'water', name: 'Water', value: String(Number((water / 1000).toFixed(2))), goal: `of ${profile.water_target_ml / 1000} litres`, part: water / profile.water_target_ml, go: () => router.push('/progress?metric=water') },
    { topic: 'sleep', name: 'Sleep', value: slept === null ? '–' : String(Number((slept / 60).toFixed(1))), goal: `of ${profile.sleep_goal_min / 60} hours`, part: (slept ?? 0) / profile.sleep_goal_min, go: () => router.push('/sleep') },
  ];
  // Without a target there is nothing to fill a ring with.
  const rings = measures.flatMap((m) => (m.part === null ? [] : [{ key: m.topic, value: m.part, color: theme.hue[m.topic].main }]));

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <Rings size={140} width={12} gap={4} rings={rings} label={measures.map((m) => `${m.name}: ${m.value} ${m.goal}`).join('. ')} />
        <View style={{ flex: 1 }}>
          {measures.map((m) => (
            <Press key={m.topic} label={`${m.name}: ${m.value} ${m.goal}`} onPress={m.go} inner={styles.line}>
              <View style={styles.name}><View style={[styles.dot, { backgroundColor: theme.hue[m.topic].main }]} /><Text kind="small" tone="soft">{m.name}</Text></View>
              <Text kind="heading" style={{ lineHeight: 23 }}>{m.value}<Text kind="small" tone="soft"> {m.goal}</Text></Text>
            </Press>
          ))}
        </View>
      </View>
      <View style={styles.adds}>
        <Add topic="water" icon="drop" title="Glass" label="Glass, add 250 millilitres of water" onPress={drink} />
        <Add topic="food" icon="food" title="Meal" label="Add a meal" onPress={() => router.push({ pathname: '/food/add', params: { slot: slotAt(new Date().getHours()) } })} />
        <Add topic="sleep" icon="moon" title="Night" label={night ? 'Change last night' : 'Log last night'} onPress={() => router.push('/sleep')} />
      </View>
    </Card>
  );
}

function Add({ topic, icon, title, label, onPress }: { topic: Topic; icon: IconName; title: string; label: string; onPress: () => void }) {
  const theme = useTheme();
  const hue = theme.hue[topic];
  return (
    <Press label={label} onPress={onPress} face={hue.tint} edge={hue.main} round={radius.m} style={{ flex: 1 }} inner={styles.add}>
      <Icon name={icon} size={20} color={hue.text} width={2.4} />
      <Text kind="strong" style={{ color: hue.text, flexShrink: 1 }} numberOfLines={1}>{title}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: space.m, gap: space.l },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.l },
  line: { minHeight: 48, justifyContent: 'center' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  adds: { flexDirection: 'row', gap: space.s },
  add: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: space.s },
});
