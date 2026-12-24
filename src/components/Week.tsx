import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Card, Icon, Text } from '@/design/ui';
import { weekLine, weekOf, weekStreak, type Day } from '@/domain/dates';

/** This week's training days, from what was really recorded. */
export function WeekCard({ days, today, goal }: { days: readonly Day[]; today: Day; goal: number }) {
  const theme = useTheme();
  const week = weekOf(today);
  const done = week.filter((d) => days.includes(d)).length;
  const streak = weekStreak(days, today, goal);
  return (
    <Card>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text kind="heading">{done} of {goal} training days</Text>
          <Text kind="small" tone="soft">{weekLine(done, goal, streak)}</Text>
        </View>
        <Icon name="flame" size={30} color={done >= goal || streak ? theme.accent : theme.soft} filled={done >= goal || !!streak} />
      </View>
      {/* The line above says the same in words. */}
      <View style={styles.week} aria-hidden>
        {week.map((d, i) => {
          const on = days.includes(d);
          return (
            <View key={d} style={{ alignItems: 'center', gap: 5 }}>
              <View style={[styles.day, { backgroundColor: on ? theme.accent : theme.fill, borderColor: d === today ? theme.ink : 'transparent' }]}>{on ? <Icon name="check" size={18} color={theme.onAccent} width={3.4} /> : null}</View>
              <Text kind="small" tone={d === today ? 'ink' : 'soft'}>{'MTWTFSS'[i]}</Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.m },
  day: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
