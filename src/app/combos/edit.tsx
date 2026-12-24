import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExercisePicker } from '@/components/ExercisePicker';
import { HealthNote } from '@/components/HealthNote';
import { Hero, Thumb } from '@/components/Hero';
import { cleanRule, RuleFields, START_RULE } from '@/components/RuleFields';
import { Waiting } from '@/components/State';
import type { Style } from '@/content/combos';
import { comboOf, onBoard, ROLLING, type Exercise } from '@/content/library';
import type { Measure, Rule } from '@/content/path';
import { getRepo } from '@/db';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { Button, Card, Choice, Field, goBack, IconButton, Screen, Section, Text } from '@/design/ui';
import { clash, comboDraft, danger, sameParts } from '@/domain/combos';
import type { History } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

const MOST = 5;
const STYLES: { value: Style; label: string; detail: string }[] = [
  { value: 'together', label: 'At the same time', detail: 'Skate while you juggle' }, { value: 'row', label: 'One after another', detail: 'Without a break' },
];
const MEASURES: { value: Measure; label: string; detail: string }[] = [
  { value: 'attempts', label: 'Tries', detail: 'Clean or missed' }, { value: 'hold', label: 'Time', detail: 'How long' },
  { value: 'reps', label: 'Reps', detail: 'How often' }, { value: 'distance', label: 'Distance', detail: 'How far' },
];
/** What you changed yourself. Everything else follows from the parts. */
type Own = { title?: string; how?: string; measure?: Measure; rule?: Rule };

export default function EditCombo() {
  const { id, style, parts } = useLocalSearchParams<{ id?: string; style?: Style; parts?: string }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const old = id ? history.library.find(id) : null;
  if (id && (!old?.own || !old.parts || old.deleted)) return <Screen onBack={goBack} title="Not found"><Text>This combo was removed.</Text></Screen>;
  // From an idea, or from an address someone typed, so only what exists is taken over.
  const known = (parts?.split(',') ?? []).filter((p) => { const e = history.library.find(p); return e && !e.parts && !e.deleted; }).slice(0, MOST);
  return <Form history={history} old={old ?? null} first={old ? { style: old.style ?? 'row', parts: [...old.parts!] } : { style: style === 'row' ? 'row' : 'together', parts: known }} />;
}

/** What was changed by hand. The rest keeps following the parts, so the name and the lesson never describe other exercises. */
function changed(old: Exercise, history: History): Own {
  const plain = comboDraft(old.style ?? 'row', old.parts!, history), measure = old.measure === plain.measure ? undefined : old.measure;
  return {
    title: old.title === plain.title ? undefined : old.title, how: (old.setup ?? '') === plain.how ? undefined : old.setup ?? '', measure,
    rule: !measure && JSON.stringify(cleanRule(old.rule, old.measure)) === JSON.stringify(cleanRule(plain.rule, plain.measure)) ? undefined : old.rule,
  };
}

function Form({ history, old, first }: { history: History; old: Exercise | null; first: { style: Style; parts: string[] } }) {
  const theme = useTheme();
  const { library } = history;
  const [style, setStyle] = useState(first.style);
  const [parts, setParts] = useState(first.parts);
  const [own, setOwn] = useState<Own>(() => (old ? changed(old, history) : {}));
  const [picking, setPicking] = useState(false);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm({ style, parts, own });
  const used = !!old && history.sets.some((s) => s.step_id === old.id);

  if (picking) {
    return <ExercisePicker library={library} title="What do you want to add?" hide={style === 'together' ? parts : []} only={(e) => !e.parts} onClose={() => setPicking(false)}
      onPick={(e) => { setParts([...parts, e.id]); setPicking(false); }} />;
  }

  const { move, ...draft } = comboDraft(style, parts, history);
  const measure = own.measure ?? draft.measure;
  const rule = own.rule ?? (measure === draft.measure ? draft.rule : START_RULE[measure]);
  const title = own.title ?? (parts.length > 1 ? draft.title : '');
  const how = own.how ?? draft.how;
  const problem = style === 'together' ? clash(parts, library) : null, risk = style === 'together' ? danger(parts, library) : null;
  const chosen = parts.flatMap((p) => library.find(p) ?? []);
  const same = old ? undefined : library.all.find((e) => !e.deleted && e.style === style && e.parts && (style === 'row' ? e.parts.join() === parts.join() : sameParts(e.parts, parts)));
  const rolls = style === 'together' && chosen.some(onBoard);
  const change = (next: Own) => setOwn({ ...own, ...next });

  const save = async () => {
    if (risk && !await confirm(`Save ${title.trim()}?`, `${risk} You can do them one after another instead.`, 'Save anyway')) return;
    setState('saving');
    try {
      const saved = await (await getRepo()).saveExercise(old?.id ?? null, {
        ...draft, title: title.trim(), how: how.trim(), measure, rule: cleanRule(rule, measure), per_side: draft.per_side && measure !== 'attempts' && measure !== 'distance', weighted: draft.weighted && measure === 'reps',
      });
      if (old) goBack();
      else router.replace(`/exercise/${saved}`);
    } catch { setState('failed'); }
  };
  const remove = async () => {
    if (!await confirm(`Remove ${old!.title}?`, 'You can’t choose it any more. Everything you recorded with it stays in your history.', 'Remove')) return;
    try { await (await getRepo()).deleteExercise(old!.id); router.dismissTo({ pathname: '/train', params: { view: 'combos' } }); } catch { setState('failed'); }
  };

  return (
    <Screen onBack={back} top={parts.length > 1 ? <Hero move={move} height={200} label="Mo showing your combo" /> : undefined}
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The combo wasn’t saved. Try again.</Text> : null}
          <Button title={old ? 'Save changes' : 'Save combo'} disabled={parts.length < 2 || !title.trim()} busy={state === 'saving'} onPress={() => void save()} />
        </>
      }>
      <Text kind="title" style={{ marginTop: parts.length > 1 ? space.xl : 0 }}>{old ? `Edit ${old.title}` : 'Make a combo'}</Text>

      <Section title="How do they go together?">
        {used ? <Text tone="soft">{STYLES.find((s) => s.value === style)!.label}. The way and the parts can’t change any more, because you already have records.</Text>
          : <Choice columns={2} options={STYLES} selected={[style]} onToggle={setStyle} />}
      </Section>

      <Section title="What do you combine?">
        {parts.length ? (
          <Card style={{ paddingVertical: space.xs }}>
            {parts.map((id, i) => {
              const e = library.find(id);
              return (
                <View key={`${id}${i}`} style={styles.part}>
                  {e ? <Thumb move={e.move} /> : null}
                  <Text kind="strong" style={{ flex: 1 }}>{style === 'row' ? `${i + 1}. ` : ''}{e?.title ?? 'Removed exercise'}</Text>
                  {used ? null : <IconButton icon="close" label={`Take out ${e?.title ?? 'this exercise'}`} onPress={() => setParts(parts.filter((_, at) => at !== i))} />}
                </View>
              );
            })}
          </Card>
        ) : null}
        {used || parts.length >= MOST ? null : <Button kind="quiet" icon="plus" style={{ marginTop: parts.length ? space.m : 0 }} title={parts.length ? 'Add another' : 'Add the first exercise'} onPress={() => setPicking(true)} />}
        {parts.length === 1 ? <Text kind="small" tone="soft" style={{ marginTop: space.s }}>A combo needs at least two.</Text> : null}
        {problem ? <Card tint={theme.errorTint} style={{ marginTop: space.m }}><Text>{problem} {risk ? 'I advise against it.' : 'If you know a way, go ahead. Otherwise do them one after another.'}</Text>{risk && !used ? <Button kind="quiet" small style={{ marginTop: space.m }} title="Do them one after another" onPress={() => setStyle('row')} /> : null}</Card> : null}
        {rolls ? <Card tint={theme.errorTint} style={{ marginTop: space.m }}><Text>{ROLLING}</Text></Card> : null}
        {chosen.length > 1 ? <HealthNote exercise={comboOf(style, chosen)} history={history} /> : null}
        {same && parts.length > 1 ? <Card style={{ marginTop: space.m, gap: space.s }}><Text>You already have this one: {same.title}.</Text><Button kind="quiet" small title="Open it" onPress={() => router.replace(`/exercise/${same.id}`)} /></Card> : null}
      </Section>

      {parts.length > 1 ? (
        <>
          <Section title="What is it called?"><Field label="Name" hideLabel value={title} onChangeText={(text) => change({ title: text })} maxLength={60} placeholder="Rolling juggler" /></Section>
          <Section title="How do you count it?">
            {used ? <Text tone="soft">{MEASURES.find((m) => m.value === measure)!.label}. This can’t change any more, because you already have records.</Text>
              : <Choice columns={2} options={MEASURES} selected={[measure]} onToggle={(m) => change({ measure: m, rule: undefined })} />}
          </Section>
          <Section title="What counts as good practice?"><RuleFields key={`${measure}${style}`} measure={measure} rule={rule} stages onChange={(next) => change({ measure, rule: next })} /></Section>
          <Section title="How do you do it?"><Field label="How do you do it?" hideLabel value={how} onChangeText={(text) => change({ how: text })} multiline maxLength={2000} placeholder="Set-up and cues, in your own words" /></Section>
        </>
      ) : null}
      {old ? <Button kind="danger" style={{ marginTop: space.l }} title="Remove this combo" onPress={() => void remove()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ part: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, minHeight: 60 } });
