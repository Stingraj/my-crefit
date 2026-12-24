import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DayFields, typed } from '@/components/DayFields';
import { Hero, Thumb } from '@/components/Hero';
import { Waiting } from '@/components/State';
import { Facts, startPlan } from '@/components/workout';
import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Card, Choice, Field, goBack, Row, Screen, Section, Stroke, tap, Text } from '@/design/ui';
import { describeDay } from '@/domain/dates';
import { attempt, broke, CHECKLIST, formatMark, parseMark, readDay, recordProblem, SCOPES, UNITS, type OfficialRecord } from '@/domain/officialRecords';
import { planItem, type History } from '@/domain/today';
import { targetFor } from '@/domain/workouts';
import { useHistory } from '@/lib/history';

export default function RecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: history, error, retry } = useHistory();
  const [failed, setFailed] = useState(false);
  if (!history) return <Waiting error={error} retry={retry} />;
  const record = history.official.find((r) => r.id === id);
  if (!record) return <Screen onBack={goBack} title="Not found"><Text>This record was deleted.</Text></Screen>;
  const save = async (values: Partial<Omit<OfficialRecord, 'id'>>) => {
    setFailed(false);
    try { await (await getRepo()).saveOfficialRecord(record.id, values); return true; } catch { setFailed(true); return false; }
  };
  const step = record.step_id ? history.library.find(record.step_id) : null;
  const scope = `${SCOPES.find((s) => s.value === record.scope)!.label} record`;
  const line = [scope, record.organisation].filter(Boolean).join(', ');
  const say = (value: number) => formatMark(record.unit, value);

  return (
    <Screen onBack={goBack} top={<Hero move={record.status === 'held' ? 'cheer' : step?.move ?? 'flex'} mood={record.status === 'held' ? 'joy' : undefined} height={210} label={step && record.status !== 'held' ? `Mo showing: ${step.title}` : 'Mo'} />}>
      <Text kind="title" style={{ marginTop: space.xl }}>{record.title}</Text>
      <Text tone="soft" style={{ marginBottom: space.l }}>{line}</Text>
      {record.status === 'goal' ? <Goal record={record} history={history} save={save} /> : (
        <>
          <Facts items={[{ label: record.status === 'held' ? 'Your record' : 'Your mark', value: say(record.value) }, ...(record.beat ? [{ label: 'You beat', value: say(record.beat) }] : [])]} />
          <Text style={{ marginTop: space.m }}>{[record.day ? `Set ${describeDay(record.day, history.today)}.` : '', record.status === 'past' ? 'Someone has beaten it since.' : ''].filter(Boolean).join(' ')}</Text>
          <View style={{ marginTop: space.l, gap: space.s }}>
            {record.status === 'held' ? <Button kind="quiet" title="Someone beat it" onPress={() => void save({ status: 'past' })} /> : (
              <>
                <Button title="Take it back" onPress={() => router.push(`/records/edit?again=${record.id}`)} />
                <Button kind="text" title="I still hold it" onPress={() => void save({ status: 'held' })} />
              </>
            )}
          </View>
        </>
      )}
      {failed ? <Text kind="small" tone="error" accessibilityLiveRegion="assertive" style={{ marginTop: space.m }}>Your change wasn’t saved. Try again.</Text> : null}
      {step ? <Section title="What you train for it" card><Row left={<Thumb move={step.move} />} title={step.title} last onPress={() => router.push(`/exercise/${step.id}`)} /></Section> : null}
      {record.note ? <Section title="Notes"><Text>{record.note}</Text></Section> : null}
      <Button kind="quiet" icon="edit" style={{ marginTop: space.xl }} title="Edit this record" onPress={() => router.push(`/records/edit?id=${record.id}`)} />
    </Screen>
  );
}

type Save = (values: Partial<Omit<OfficialRecord, 'id'>>) => Promise<boolean>;

function Goal({ record, history, save }: { record: OfficialRecord; history: History; save: Save }) {
  const theme = useTheme();
  const { best, standing, days, advice, stop, phase } = attempt(record, history);
  const step = record.step_id ? history.library.find(record.step_id) : null;
  const done = CHECKLIST.filter((c) => record.ready.includes(c.id)).length;
  const toggle = (id: string) => void save({ ready: record.ready.includes(id) ? record.ready.filter((r) => r !== id) : [...record.ready, id] });
  return (
    <>
      <Facts items={[{ label: 'To beat', value: formatMark(record.unit, record.value) }, ...(best ? [{ label: 'Your best', value: formatMark(record.unit, best.value) }] : []), ...(days !== null && days >= 0 ? [{ label: 'Attempt in', value: String(days), unit: days === 1 ? 'day' : 'days' }] : [])]} />
      {best ? <View style={{ marginTop: space.l }}><Stroke value={best.value / record.value} label="Your best compared with the mark" /></View> : null}
      {standing ? <Text style={{ marginTop: space.m }}>{standing}</Text> : null}
      {stop ? <Card tint={theme.errorTint} style={{ marginTop: space.m }}><Text>{stop}</Text></Card> : <Card tint={theme.hue.train.tint} style={{ marginTop: space.m }}><Text style={{ color: theme.hue.train.text }}>{advice}</Text></Card>}
      {step && !stop && !step.deleted && phase !== 'rest' && phase !== 'today' ? <Button style={{ marginTop: space.l }} title="Practise for it" onPress={() => void startPlan(step.title, [{ ...planItem(step), amount: targetFor(step, history) }])} /> : null}

      <Section title={`Ready for the attempt: ${done} of ${CHECKLIST.length}`}>
        <Text tone="soft" style={{ marginBottom: space.m }}>What Guinness World Records asks for, in short. Other organisations have their own rules, and those of your record always win.</Text>
        <Choice multi options={CHECKLIST.map(({ id, title, detail }) => ({ value: id, label: title, detail }))} selected={record.ready} onToggle={toggle} />
      </Section>
      <Broke record={record} today={history.today} save={save} />
    </>
  );
}

function Broke({ record, today, save }: { record: OfficialRecord; today: string; save: Save }) {
  const [open, setOpen] = useState(false);
  const [mark, setMark] = useState('');
  const [day, setDay] = useState(typed(record.day && record.day <= today ? record.day : today));
  const [message, setMessage] = useState<string | null>(null);
  if (!open) return <Button style={{ marginTop: space.xl }} icon="trophy" title="I broke it" onPress={() => setOpen(true)} />;
  const finish = async () => {
    const value = parseMark(record.unit, mark), when = readDay(day.day, day.month, day.year);
    if (when && when !== 'wrong' && when > today) { setMessage('That day is still to come. Type the day you broke it.'); return; }
    const problem = recordProblem({ ...record, status: 'held', value, beat: null, day: when }, today) ?? (when ? null : 'Type the day you broke it.');
    if (problem || value === null || !when || when === 'wrong') { setMessage(problem); return; }
    const won = broke(record, value, when);
    if (!won) { setMessage(`${formatMark(record.unit, value)} isn’t better than ${formatMark(record.unit, record.value)}. Save your practice as usual, and try again.`); return; }
    if (await save(won)) tap('success');
  };
  return (
    <Section title="You broke it!">
      <Card style={{ gap: space.l }}>
        <Field label="Your official mark" hint={`${UNITS.find((u) => u.value === record.unit)!.hint}.`} value={mark} onChangeText={setMark} keyboardType={record.unit === 'seconds' ? 'numbers-and-punctuation' : 'decimal-pad'} maxLength={16} autoFocus />
        <DayFields value={day} onChange={setDay} />
        {message ? <Text kind="small" tone="error" accessibilityLiveRegion="assertive">{message}</Text> : null}
        <Button title="Save my record" onPress={() => void finish()} />
        <Button kind="text" title="Not yet" onPress={() => { setOpen(false); setMessage(null); }} />
      </Card>
    </Section>
  );
}
