import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DayFields, typed } from '@/components/DayFields';
import { ExercisePicker } from '@/components/ExercisePicker';
import { Thumb } from '@/components/Hero';
import { Waiting } from '@/components/State';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Card, Choice, Field, goBack, Row, Screen, Section, Text } from '@/design/ui';
import { comparable, formatMark, parseMark, readDay, recordProblem, SCOPES, typedMark, unitOf, UNITS, type OfficialRecord } from '@/domain/officialRecords';
import type { History } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

const STATUS: { value: OfficialRecord['status']; label: string }[] = [{ value: 'goal', label: 'I want to break it' }, { value: 'held', label: 'I hold it' }, { value: 'past', label: 'I held it before' }];
const FASTEST = [{ value: 'long', label: 'The longest' }, { value: 'fast', label: 'The fastest' }] as const;
type Start = Omit<OfficialRecord, 'id' | 'value'> & { value: number | null };

/** `id` edits a record, `step` starts one for an exercise, `again` goes for one that someone else has beaten. */
export default function EditRecord() {
  const { id, status, step, again } = useLocalSearchParams<{ id?: string; status?: OfficialRecord['status']; step?: string; again?: string }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const old = history.official.find((r) => r.id === id);
  if (id && !old) return <Screen onBack={goBack} title="Not found"><Text>This record was deleted.</Text></Screen>;
  const lost = history.official.find((r) => r.id === again);
  const exercise = step ? history.library.find(step) : null;
  const empty: Start = {
    title: exercise?.title ?? '', scope: 'national', organisation: '', status: STATUS.some((s) => s.value === status) ? status! : 'goal', step_id: exercise?.id ?? null,
    unit: (exercise && unitOf(exercise)) ?? 'count', value: null, lower_wins: false, beat: null, day: null, note: '', ready: [],
  };
  const start: Start = old ?? (lost ? { ...empty, title: lost.title, scope: lost.scope, organisation: lost.organisation, step_id: lost.step_id, unit: lost.unit, lower_wins: lost.lower_wins } : empty);
  return <Form key={old?.id ?? 'new'} id={old?.id ?? null} start={start} history={history} />;
}

function Form({ id, start, history }: { id: string | null; start: Start; history: History }) {
  const [draft, setDraft] = useState(start);
  const [mark, setMark] = useState(typedMark(start.unit, start.value));
  const [beat, setBeat] = useState(typedMark(start.unit, start.beat));
  const [day, setDay] = useState(typed(start.day));
  const [picking, setPicking] = useState(false);
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm({ draft, mark, beat, day });
  const set = (change: Partial<Start>) => setDraft((d) => ({ ...d, ...change }));

  if (picking) {
    return <ExercisePicker library={history.library} title="What do you train for it?" onClose={() => setPicking(false)}
      onPick={(e) => { set({ step_id: e.id, title: draft.title || e.title, ...(!mark && unitOf(e) && { unit: unitOf(e)!, lower_wins: false }) }); setPicking(false); }} />;
  }

  const goal = draft.status === 'goal';
  const step = draft.step_id ? history.library.find(draft.step_id) : null;
  const unit = UNITS.find((u) => u.value === draft.unit)!;
  const value = parseMark(draft.unit, mark);
  const values = { ...draft, title: draft.title.trim(), organisation: draft.organisation.trim(), note: draft.note.trim(), value, day: readDay(day.day, day.month, day.year), beat: goal || !beat.trim() ? null : parseMark(draft.unit, beat) ?? ('wrong' as const) };
  const problem = recordProblem(values, history.today);

  const save = async () => {
    setTried(true);
    if (problem) return;
    setState('saving');
    try {
      const saved = await (await getRepo()).saveOfficialRecord(id as string, values as Omit<OfficialRecord, 'id'>);
      if (id) goBack();
      else router.replace(`/records/${saved}`);
    } catch { setState('failed'); }
  };
  const remove = async () => {
    if (!await confirm(`Delete ${start.title}?`, 'It’s gone from your record book. What you trained for it stays.', 'Delete')) return;
    try { await (await getRepo()).deleteOfficialRecord(id!); router.dismissTo('/records'); } catch { setState('failed'); }
  };
  const said = tried && problem ? problem : state === 'failed' ? 'The record wasn’t saved. Try again.' : null;

  return (
    <Screen onBack={back} title={id ? 'Edit record' : 'Add a record'}
      footer={
        <>
          {said ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">{said}</Text> : null}
          <Button title="Save record" busy={state === 'saving'} onPress={() => void save()} />
        </>
      }>
      <Choice options={STATUS} selected={[draft.status]} onToggle={(status) => set({ status })} />
      <View style={{ marginTop: space.xl }}><Field label="What is the record?" value={draft.title} onChangeText={(title) => set({ title })} maxLength={80} placeholder="Longest skate while juggling" /></View>

      <Section title="What kind of record?">
        <Choice columns={2} options={SCOPES} selected={[draft.scope]} onToggle={(scope) => set({ scope })} />
        <View style={{ marginTop: space.l }}><Field label="Who keeps it?" value={draft.organisation} onChangeText={(organisation) => set({ organisation })} maxLength={80} placeholder="The organisation, if there is one" /></View>
      </Section>

      <Section title={goal ? 'The mark to beat' : 'Your mark'}>
        <Choice columns={2} options={UNITS.map(({ value: v, label }) => ({ value: v, label }))} selected={[draft.unit]} onToggle={(u) => set({ unit: u, lower_wins: u === 'seconds' && draft.lower_wins })} />
        {draft.unit === 'seconds' ? <View style={{ marginTop: space.m }}><Text kind="label" style={{ marginBottom: space.s }}>Which time wins?</Text><Choice columns={2} options={FASTEST} selected={[draft.lower_wins ? 'fast' : 'long']} onToggle={(v) => set({ lower_wins: v === 'fast' })} /></View> : null}
        <View style={{ marginTop: space.l, gap: space.l }}>
          <Field label={goal ? 'Mark to beat' : 'Mark'} hint={value ? `That’s ${formatMark(draft.unit, value)}.` : `${unit.hint}.`} value={mark} onChangeText={setMark} keyboardType={draft.unit === 'seconds' ? 'numbers-and-punctuation' : 'decimal-pad'} maxLength={16} />
          {goal ? null : <Field label="The mark you beat, if you know it" value={beat} onChangeText={setBeat} keyboardType={draft.unit === 'seconds' ? 'numbers-and-punctuation' : 'decimal-pad'} maxLength={16} />}
        </View>
        {goal ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>I can’t look up records. Check with the organisation that this one is current.</Text> : null}
      </Section>

      <Section title={goal ? 'When will you try?' : 'When did you set it?'}>
        <DayFields value={day} onChange={setDay} />
        <Text kind="small" tone="soft" style={{ marginTop: space.s }}>{goal ? 'Leave it empty if you don’t know yet. With a day, I plan the weeks before it.' : 'Leave it empty if you’re not sure.'}</Text>
      </Section>

      <Section title="What do you train for it?">
        {step ? <Card style={{ paddingVertical: space.xs }}><Row left={<Thumb move={step.move} />} title={step.title} detail={comparable(draft, step) ? 'Your best in training is compared with the mark' : 'You can practise it from the record. It’s counted in another way, so your best isn’t compared.'} last /></Card> : <Text tone="soft">Choose an exercise or a combo, and I can compare your best with the mark.</Text>}
        <Button kind="quiet" small style={{ marginTop: space.m }} title={step ? 'Choose another one' : 'Choose an exercise or combo'} onPress={() => setPicking(true)} />
        {step ? <Button kind="text" title="Don’t link anything" onPress={() => set({ step_id: null })} /> : null}
      </Section>

      <View style={{ marginTop: space.xxl }}><Field label="Notes" value={draft.note} onChangeText={(note) => set({ note })} multiline maxLength={2000} placeholder="Rules, place, people who helped" /></View>
      {id ? <Button kind="danger" style={{ marginTop: space.l }} title="Delete this record" onPress={() => void remove()} /> : null}
    </Screen>
  );
}
