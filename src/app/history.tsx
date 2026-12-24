import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Segments } from '@/components/Segments';
import { Waiting } from '@/components/State';
import { space } from '@/design/tokens';
import { Button, goBack, IconButton, Row, Screen, Section, Text } from '@/design/ui';
import { activities, compareText, describeActivity, kmText, sumUp, timeText, type Filter } from '@/domain/activities';
import { clock, dayLabel } from '@/domain/dates';
import { DISTANCES, formatKm, runRecords, type RunRecord } from '@/domain/runs';
import { datesOf, rangeOf, stretchBefore, type Period } from '@/domain/stats';
import type { History } from '@/domain/today';
import { useHistory } from '@/lib/history';

const PAGE = 20;
const PERIODS = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }] as const;
const FILTERS = [{ value: 'all', label: 'All' }, { value: 'run', label: 'Runs' }, { value: 'skate', label: 'Skates' }, { value: 'workout', label: 'Workouts' }] as const;
const NOUNS: Record<Filter, [string, string]> = { all: ['session', 'sessions'], run: ['run', 'runs'], skate: ['skate session', 'skate sessions'], workout: ['workout', 'workouts'] };

/** Everything that was recorded, by week, month or year. All numbers are worked out from the saved entries. */
export default function HistoryScreen() {
  const { filter: asked } = useLocalSearchParams<{ filter?: Filter }>();
  const { data: history, error, retry } = useHistory();
  const [period, setPeriod] = useState<Period>('month');
  const [back, setBack] = useState(0);
  const [filter, setFilter] = useState<Filter>(FILTERS.some((f) => f.value === asked) ? asked! : 'all');
  const [shown, setShown] = useState(PAGE);
  if (!history) return <Waiting error={error} retry={retry} />;

  const { today, sessions } = history;
  const range = rangeOf(period, today, back);
  const before = stretchBefore(period, today, back);
  const list = activities(history, filter, range.from, range.to);
  const sum = sumUp(list);
  const then = sumUp(activities(history, filter, before.from, before.to));
  const first = sessions.reduce((day, s) => (s.day < day ? s.day : day), today);
  const [one, many] = NOUNS[filter];
  const count = `${sum.count} ${sum.count === 1 ? one : many}`;
  // Runs are about distance, everything else is about time.
  const [main, rest] = filter === 'run' && sum.metres ? [kmText(sum.metres), [count, timeText(sum.seconds)]] : [timeText(sum.seconds), [count, sum.metres ? kmText(sum.metres) : '']];

  const choose = (change: () => void) => { change(); setShown(PAGE); };
  return (
    <Screen onBack={goBack} title="History">
      <Segments options={PERIODS} value={period} onChange={(next) => choose(() => { setPeriod(next); setBack(0); })} />
      <View style={styles.period}>
        {range.from > first ? <IconButton icon="back" label={`The ${period} before`} filled onPress={() => choose(() => setBack(back + 1))} /> : <View style={styles.gap} />}
        <View style={styles.name} accessibilityLiveRegion="polite">
          <Text kind="heading" center>{range.name}</Text>
          {datesOf(period, range) !== range.name ? <Text kind="small" tone="soft" center>{datesOf(period, range)}</Text> : null}
        </View>
        {back ? <IconButton icon="next" label={`The ${period} after`} filled onPress={() => choose(() => setBack(back - 1))} /> : <View style={styles.gap} />}
      </View>
      <Segments options={FILTERS} value={filter} onChange={(next) => choose(() => setFilter(next))} />

      <View style={styles.total}>
        {sum.count ? (
          <>
            <Text kind="figure">{main}</Text>
            <Text tone="soft">{rest.filter(Boolean).join(', ')}</Text>
          </>
        ) : <Text kind="heading">{`No ${many}`}</Text>}
        {sum.count || then.count ? <Text tone="soft">{compareText(filter, sum, then, period, back)}</Text> : null}
      </View>

      {list.slice(0, shown).map((a, i, all) => (
        <Row key={a.session.id} title={a.session.title} {...describeActivity(a, today)} last={i === all.length - 1} onPress={() => router.push(`/session/${a.session.id}`)} />
      ))}
      {list.length > shown ? <Button kind="text" title="Show more" onPress={() => setShown(shown + PAGE)} /> : null}

      {filter === 'all' || filter === 'run' ? <Records history={history} /> : null}
      <Button kind="quiet" style={{ marginTop: space.xl }} title="Log a past workout" onPress={() => router.push('/log')} />
    </Screen>
  );
}

/** Longest run and best times of all time. Each one opens the run it came from. */
function Records({ history }: { history: History }) {
  const { longest, best } = runRecords(history);
  const rows: { title: string; record: RunRecord | null; value: (n: number) => string }[] = [
    { title: 'Longest run', record: longest, value: formatKm },
    ...DISTANCES.map((d) => ({ title: `Best ${Number(d) / 1000} km`, record: best[d], value: clock })),
  ];
  if (!rows.some((r) => r.record)) return null;
  return (
    <Section title="Running records">
      <Text tone="soft">Of all time, from your saved runs.</Text>
      {rows.map(({ title, record, value }, i) => (
        <Row key={title} title={title} detail={record ? dayLabel(record.day, history.today) : undefined} value={record ? value(record.value) : 'Not yet'} last={i === rows.length - 1} onPress={record ? () => router.push(record.open as Href) : undefined} />
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  period: { flexDirection: 'row', alignItems: 'center', gap: space.m, marginVertical: space.l },
  name: { flex: 1 },
  gap: { width: 48 },
  total: { marginTop: space.l, marginBottom: space.s, gap: 2 },
});
