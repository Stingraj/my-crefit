import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Activities } from '@/components/Activities';
import { Waiting } from '@/components/State';
import { space } from '@/design/tokens';
import { Button, Card, Chip, Chips, goBack, IconButton, Row, Screen, Section, Segments, Text } from '@/design/ui';
import { activities, byDistance, compareText, kmText, nounOf, partsIn, sumUp, timeText, type Filter } from '@/domain/activities';
import { dayLabel } from '@/domain/dates';
import { outdoorRecords, tripsOf, WORDS } from '@/domain/outings';
import { datesOf, rangeOf, stretchBefore, type Period } from '@/domain/stats';
import { useHistory } from '@/lib/history';

const PAGE = 20;
const PERIODS = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }, { value: 'ever', label: 'All time' }] as const;
type Span = (typeof PERIODS)[number]['value'];
const nameOf = (filter: Filter) => (filter === 'all' ? 'All' : filter === 'workout' ? 'Workouts' : `${WORDS[filter].title}s`);
const EVER = { from: '0000-01-01', to: '9999-12-31' };

/** Everything that was recorded, by week, month, year or all of it. All numbers are worked out from the saved entries. */
export default function HistoryScreen() {
  const asked = useLocalSearchParams<{ filter?: string; period?: string }>();
  const { data: history, error, retry } = useHistory();
  const [span, setSpan] = useState<Span>(() => PERIODS.find((p) => p.value === asked.period)?.value ?? 'month');
  const [back, setBack] = useState(0);
  const [chosen, setChosen] = useState<string>(asked.filter ?? 'all');
  const [shown, setShown] = useState(PAGE);
  if (!history) return <Waiting error={error} retry={retry} />;

  const { today, sessions } = history;
  const parts = partsIn(history);
  const filter: Filter = parts.find((p) => p === chosen) ?? 'all';
  const period: Period | null = span === 'ever' ? null : span;
  const range = period ? rangeOf(period, today, back) : EVER;
  const list = activities(history, filter, range.from, range.to);
  const sum = sumUp(list);
  const before = period && stretchBefore(period, today, back);
  const then = before && sumUp(activities(history, filter, before.from, before.to));
  const first = sessions.reduce((day, s) => (s.day < day ? s.day : day), today);
  const count = `${sum.count} ${nounOf(filter, sum.count)}`;
  const [main, rest] = byDistance(filter) && sum.metres ? [kmText(sum.metres), [count, timeText(sum.seconds)]] : [timeText(sum.seconds), [count, sum.metres ? kmText(sum.metres) : '']];
  const kind = filter === 'all' ? 'run' : filter === 'workout' ? null : filter;
  const records = kind ? outdoorRecords(kind, tripsOf(kind, history), history.checks) : [];
  const name = period ? rangeOf(period, today, back).name : '';
  const dates = period ? datesOf(period, range) : '';

  const choose = (change: () => void) => { change(); setShown(PAGE); };
  return (
    <Screen onBack={goBack} title="History">
      <Segments options={PERIODS} value={span} onChange={(next) => choose(() => { setSpan(next); setBack(0); })} />
      {period ? (
        <View style={styles.period}>
          {range.from > first ? <IconButton icon="back" label={`Earlier ${period}`} onPress={() => choose(() => setBack(back + 1))} /> : <View style={styles.gap} />}
          <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
            <Text kind="heading" center>{name}</Text>
            {dates !== name ? <Text kind="small" tone="soft" center>{dates}</Text> : null}
          </View>
          {back ? <IconButton icon="next" label={`Later ${period}`} onPress={() => choose(() => setBack(back - 1))} /> : <View style={styles.gap} />}
        </View>
      ) : <View style={{ height: space.l }} />}
      {parts.length > 1 ? <Chips>{(['all', ...parts] as const).map((f) => <Chip key={f} label={nameOf(f)} on={f === filter} onPress={() => choose(() => setChosen(f))} />)}</Chips> : null}

      <View style={styles.total} accessible accessibilityLiveRegion="polite">
        {sum.count ? (
          <>
            <Text kind="title">{main}</Text>
            <Text tone="soft">{rest.filter(Boolean).join(', ')}</Text>
          </>
        ) : <Text kind="heading">{sessions.length ? `No ${nounOf(filter, 0)} here` : 'Nothing saved yet'}</Text>}
        {period && then && (sum.count || then.count) ? <Text tone="soft">{compareText(filter, sum, then, period, back)}</Text> : null}
        {sessions.length ? null : <Text tone="soft">Your first session appears here. You can also type in one you already did.</Text>}
      </View>

      {list.length ? <Card style={{ paddingVertical: space.xs }}><Activities list={list.slice(0, shown)} history={history} /></Card> : null}
      {list.length > shown ? <Button kind="text" title="Show more" onPress={() => setShown(shown + PAGE)} /> : null}

      {kind && records.length ? (
        <Section title={kind === 'run' ? 'Running records' : `Records of your ${WORDS[kind].many}`} card>
          {records.map((r, i) => <Row key={r.title} title={r.title} detail={dayLabel(r.day, today)} value={r.value} last={i === records.length - 1} onPress={() => router.push(r.open)} />)}
        </Section>
      ) : null}
      <Button kind="quiet" icon="plus" style={{ marginTop: space.xl }} title="Log a past workout" onPress={() => router.push('/log')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  period: { flexDirection: 'row', alignItems: 'center', marginVertical: space.s },
  gap: { width: 44, height: 44 },
  total: { marginTop: space.l, marginBottom: space.m, gap: 2 },
});
