import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Hero } from '@/components/Hero';
import { Waiting } from '@/components/State';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Badge, Button, goBack, Press, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { dayLabel, describeDay } from '@/domain/dates';
import { attempt, formatMark, heldText, SCOPES, type OfficialRecord } from '@/domain/officialRecords';
import type { History } from '@/domain/today';
import { useHistory } from '@/lib/history';

const scopeOf = (r: OfficialRecord) => [`${SCOPES.find((s) => s.value === r.scope)!.label} record`, r.organisation].filter(Boolean).join(', ');

/** National and world records: the ones you hold and the ones you want. All typed in by you. */
export default function RecordBook() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const { official, today } = history;
  const held = official.filter((r) => r.status === 'held'), goals = official.filter((r) => r.status === 'goal'), past = official.filter((r) => r.status === 'past');
  const rows = (list: OfficialRecord[]) => list.map((r, i) => <Row key={r.id} left={<Badge icon="trophy" topic={r.scope === 'world' ? 'train' : r.scope === 'national' ? 'sleep' : 'water'} size={44} />} title={r.title} detail={[scopeOf(r), r.day && dayLabel(r.day, today)].filter(Boolean).join('. ')} value={formatMark(r.unit, r.value)} last={i === list.length - 1} onPress={() => router.push(`/records/${r.id}`)} />);
  return (
    <Screen onBack={goBack} top={<Hero move={held.length ? 'cheer' : 'flex'} mood={held.length ? 'joy' : 'proud'} height={200} label="Mo cheering for your records" />} footer={<Button icon="plus" title="Add a record" onPress={() => router.push('/records/edit')} />}>
      <Text kind="title" style={{ marginTop: space.xl }}>Record book</Text>
      <Text tone="soft">{heldText(official) ?? 'Write down the national and world records you broke, and the marks you want to beat next.'}</Text>
      {goals.length ? <Section title="Next to break"><View style={{ gap: space.m }}>{goals.map((r) => <Goal key={r.id} record={r} history={history} />)}</View></Section> : null}
      {held.length ? <Section title="Records you hold" card>{rows(held)}</Section> : null}
      {past.length ? <Section title="Held before" card>{rows(past)}</Section> : null}
      {held.length || !official.length ? <Button kind="quiet" style={{ marginTop: space.l }} title="Add a record you hold" onPress={() => router.push('/records/edit?status=held')} /> : null}
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>Everything here was typed in by you. MOTION can’t check official records.</Text>
    </Screen>
  );
}

function Goal({ record, history }: { record: OfficialRecord; history: History }) {
  const theme = useTheme();
  const { best, standing, days } = attempt(record, history);
  const when = record.day ? (days! >= 0 ? `Attempt ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}` : `Attempt ${describeDay(record.day, history.today)}`) : 'No day set yet';
  return (
    <Press label={`${record.title}. Mark to beat: ${formatMark(record.unit, record.value)}. ${standing ?? ''} ${when}`} onPress={() => router.push(`/records/${record.id}`)} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} inner={styles.goal}>
      <Text kind="label" tone="soft">{scopeOf(record)}</Text>
      <Text kind="heading">{record.title}</Text>
      <Text kind="strong">{formatMark(record.unit, record.value)} to beat</Text>
      {best ? <View style={{ marginVertical: space.xs }}><Stroke value={best.value / record.value} /></View> : null}
      <Text kind="small" tone="soft">{[standing, `${when}.`].filter(Boolean).join(' ')}</Text>
    </Press>
  );
}

const styles = StyleSheet.create({ goal: { padding: space.l, gap: space.xs } });
