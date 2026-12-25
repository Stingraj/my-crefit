import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PARTS, toggle } from '@/components/questions';
import { cleanRule, RuleFields, START_RULE } from '@/components/RuleFields';
import { Waiting } from '@/components/State';
import { CATEGORIES, type CategoryId, type OwnExercise } from '@/content/library';
import { LEVELS, type LevelIndex, type Measure } from '@/content/path';
import { getRepo, useRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Choice, Field, goBack, Screen, Section, Text } from '@/design/ui';
import { confirm } from '@/lib/confirm';
import { keep } from '@/lib/keep';
import { useLeaveForm } from '@/lib/leave';

const MEASURES: { value: Measure; label: string; detail: string }[] = [
  { value: 'attempts', label: 'Tries', detail: 'Clean or missed' }, { value: 'reps', label: 'Reps', detail: 'How often' },
  { value: 'hold', label: 'Time', detail: 'How long' }, { value: 'distance', label: 'Distance', detail: 'How far' },
];
const YES_NO = [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }] as const;
type Draft = Omit<OwnExercise, 'id' | 'deleted_at'>;

export default function EditExercise() {
  const { id, category, skill } = useLocalSearchParams<{ id?: string; category?: CategoryId; skill?: string }>();
  const { data, error, retry } = useRepo(async (repo) => ({ own: await repo.ownExercises(), used: new Set((await repo.sets()).map((s) => s.step_id)) }), id ?? 'new');
  if (!data) return <Waiting error={error} retry={retry} />;
  const old = id ? data.own.find((e) => e.id === id && !e.deleted_at) : undefined;
  if (id && !old) return <Screen onBack={goBack} title="Not found"><Text>This exercise was removed.</Text></Screen>;
  // A combo has a form of its own, because most of it follows from its parts.
  if (old?.parts?.length) return <Redirect href={`/combos/edit?id=${old.id}`} />;
  const measure: Measure = skill ? 'attempts' : 'reps';
  const { id: _id, deleted_at: _gone, ...values } = old ?? { id: '', deleted_at: null, title: '', category: category !== 'combos' && CATEGORIES.some((c) => c.id === category) ? category! : 'calisthenics' as CategoryId, measure, level: 0 as LevelIndex, rule: START_RULE[measure], is_skill: !!skill, per_side: false, weighted: false, loads: [], how: '' };
  return <Form id={old?.id ?? null} start={values} used={!!id && data.used.has(id)} />;
}

function Form({ id, start, used }: { id: string | null; start: Draft; used: boolean }) {
  const [draft, setDraft] = useState(start);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm(draft);
  const set = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }));
  const word = draft.is_skill ? 'skill' : 'exercise';

  const save = async () => {
    setState('saving');
    try {
      const saved = await (await getRepo()).saveExercise(id, { ...draft, title: draft.title.trim(), how: draft.how.trim(), rule: cleanRule(draft.rule, draft.measure), weighted: draft.weighted && draft.measure === 'reps' });
      if (id) goBack();
      else router.replace(`/exercise/${saved}`);
    } catch { setState('failed'); }
  };
  const remove = async () => {
    if (!await confirm(`Remove ${draft.title}?`, 'You can’t choose it any more. Everything you recorded with it stays in your history.', 'Remove')) return;
    if (await keep((r) => r.deleteExercise(id!))) router.dismissTo({ pathname: '/train', params: { view: draft.is_skill ? 'skills' : 'exercises' } });
  };

  return (
    <Screen onBack={back} title={id ? `Edit ${start.title}` : draft.is_skill ? 'Add a skill' : 'Create an exercise'}
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The {word} wasn’t saved. Try again.</Text> : null}
          <Button title={id ? 'Save changes' : `Save ${word}`} disabled={!draft.title.trim()} busy={state === 'saving'} onPress={() => void save()} />
        </>
      }>
      <View style={{ marginTop: space.s }}><Field label="Name" value={draft.title} onChangeText={(title) => set({ title })} maxLength={60} placeholder={draft.is_skill ? 'Varial kickflip' : 'Bulgarian split squat'} autoFocus={!id} /></View>

      <Section title="What kind is it?">
        <Choice columns={2} options={CATEGORIES.filter((c) => c.id !== 'combos').map((c) => ({ value: c.id, label: c.title }))} selected={[draft.category]} onToggle={(category) => set({ category })} />
      </Section>

      <Section title="How do you count it?">
        {used ? <Text tone="soft">{MEASURES.find((m) => m.value === draft.measure)!.label}. This can’t change any more, because you already have records.</Text>
          : <Choice columns={2} options={MEASURES} selected={[draft.measure]} onToggle={(measure) => set({ measure, rule: START_RULE[measure] })} />}
      </Section>

      <Section title={draft.is_skill ? 'What counts as good practice?' : 'Your target'}>
        <RuleFields key={draft.measure} measure={draft.measure} rule={draft.rule} stages={draft.is_skill} onChange={(rule) => set({ rule })} />
      </Section>

      <Section title="How hard is it?">
        <Choice columns={2} options={LEVELS.map((label, i) => ({ value: i as LevelIndex, label }))} selected={[draft.level]} onToggle={(level) => set({ level })} />
      </Section>

      {draft.measure === 'reps' ? (
        <Section title="Do you use a weight?">
          <Choice columns={2} options={YES_NO} selected={[draft.weighted ? 'yes' : 'no']} onToggle={(v) => set({ weighted: v === 'yes' })} />
        </Section>
      ) : null}
      {draft.measure === 'attempts' ? null : (
        <Section title="Do you do each side on its own?">
          <Choice columns={2} options={YES_NO} selected={[draft.per_side ? 'yes' : 'no']} onToggle={(v) => set({ per_side: v === 'yes' })} />
        </Section>
      )}
      <Section title="Which body parts does it load?">
        <Text tone="soft" style={{ marginBottom: space.m }}>If one of them hurts later, MOTION warns you before you start.</Text>
        <Choice multi columns={2} options={PARTS} selected={draft.loads} onToggle={(part) => set({ loads: toggle(draft.loads, part) })} />
      </Section>
      <View style={{ marginTop: space.xxl }}><Field label="How do you do it?" value={draft.how} onChangeText={(how) => set({ how })} multiline maxLength={2000} placeholder="Set-up and cues, in your own words" /></View>
      {id ? <Button kind="danger" style={{ marginTop: space.l }} title={`Remove this ${word}`} onPress={() => void remove()} /> : null}
    </Screen>
  );
}
