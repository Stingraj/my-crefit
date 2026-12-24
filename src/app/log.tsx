import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExercisePicker } from '@/components/ExercisePicker';
import { Thumb } from '@/components/Hero';
import { SetFields, type SetValues } from '@/components/SetFields';
import { Waiting } from '@/components/State';
import type { Exercise, Library } from '@/content/library';
import { getRepo, useRepo, type Session, type TrainingSet } from '@/db';
import { space } from '@/design/tokens';
import { Button, Card, Field, goBack, IconButton, Screen, Section, Stepper, Text } from '@/design/ui';
import { addDays, dayLabel } from '@/domain/dates';
import { EMPTY_SET, oddRun } from '@/domain/evidence';
import { longestRun, outdoorKind } from '@/domain/outings';
import { followTime, sessionMinutes } from '@/domain/today';
import { isRunRight } from '@/lib/confirm';
import { readLibrary, useToday } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';
import { refreshShare } from '@/lib/share';

/** Types in a workout that already happened, or corrects a saved one. */
export default function LogScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const today = useToday();
  const { data, error, retry } = useRepo(async (repo) => {
    const [session, all, library] = await Promise.all([id ? repo.session(id) : null, repo.sets(), readLibrary(repo)]);
    return { session, sets: all.filter((s) => s.session_id === id), library, longest: longestRun(all.filter((s) => s.session_id !== id), library) };
  }, id ?? 'new');
  if (!data) return <Waiting error={error} retry={retry} />;
  if (id && !data.session) return <Screen onBack={goBack} title="Not found"><Text>This session was deleted.</Text></Screen>;
  return <Editor {...data} today={today} />;
}

type DraftSet = SetValues & { key: string; id?: string };
type Group = { exercise: Exercise; sets: DraftSet[] };
let made = 0;
const newKey = () => `new-${++made}`;
const values = ({ reps, seconds, metres, attempts, successes, weight_kg, rest_seconds, camera_count }: SetValues): SetValues => ({ reps, seconds, metres, attempts, successes, weight_kg, rest_seconds, camera_count });

const firstSet = (e: Exercise): DraftSet => ({
  ...EMPTY_SET, key: newKey(),
  ...(e.measure === 'reps' ? { reps: e.rule.amount } : e.measure === 'hold' ? { seconds: e.rule.amount } : e.measure === 'distance' ? { metres: e.rule.amount } : { attempts: e.rule.tries!, successes: 0 }),
});
const isEmpty = (e: Exercise, set: SetValues) => (e.measure === 'reps' ? !set.reps : e.measure === 'hold' ? !set.seconds : e.measure === 'distance' ? !set.metres : !set.attempts);

/** `longest` is the longest run in all other sessions. */
function Editor({ session, sets, library, longest, today }: { session: Session | null; sets: TrainingSet[]; library: Library; longest: number; today: string }) {
  const [title, setTitle] = useState(session?.title ?? '');
  const [day, setDay] = useState(session?.day ?? addDays(today, -1));
  // Null while the length follows the times of the sets.
  const [typed, setTyped] = useState<number | null>(null);
  const [groups, setGroups] = useState<Group[]>(() => [...new Set(sets.map((s) => s.step_id))].flatMap((stepId) => {
    const exercise = library.find(stepId);
    return exercise ? [{ exercise, sets: sets.filter((s) => s.step_id === stepId).map((s) => ({ ...values(s), key: s.id, id: s.id })) }] : [];
  }));
  // Sets of exercises this phone doesn't know yet are kept as they are.
  const unknown = sets.filter((s) => !library.find(s.step_id)).map((s) => ({ ...values(s), id: s.id, step_id: s.step_id }));
  const minutes = typed ?? followTime(session && { minutes: sessionMinutes(session, sets), sets }, [...groups.flatMap((g) => g.sets), ...unknown], groups.every((g) => !!outdoorKind(g.exercise)));
  const [picking, setPicking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const back = useLeaveForm({ title, day, minutes, sets: groups.map((g) => [g.exercise.id, g.sets.map(values)]) });

  if (picking) return <ExercisePicker library={library} title="What did you do?" hide={groups.map((g) => g.exercise.id)} onClose={() => setPicking(false)} onPick={(exercise) => { setGroups([...groups, { exercise, sets: [firstSet(exercise)] }]); setPicking(false); }} />;

  const change = (id: string, edit: (sets: DraftSet[]) => DraftSet[]) => { setMessage(null); setGroups(groups.map((g) => (g.exercise.id === id ? { ...g, sets: edit(g.sets) } : g)).filter((g) => g.sets.length)); };
  const name = (g: Group, i: number) => (g.exercise.perSide ? `Set ${Math.floor(i / 2) + 1}, ${i % 2 ? 'right' : 'left'}` : `Set ${i + 1}`);
  const save = async () => {
    for (const g of groups) {
      const empty = g.sets.findIndex((s) => isEmpty(g.exercise, s));
      if (empty >= 0) { setMessage(`${name(g, empty)} of ${g.exercise.title.toLowerCase()} is empty. Fill it in or remove it.`); return; }
      // Only what was typed or changed just now. A run from GPS needs no question.
      const changed = g.sets.filter((s) => { const old = sets.find((x) => x.id === s.id); return !old || old.metres !== s.metres || old.seconds !== s.seconds; });
      if (!await isRunRight(changed.map((s) => oddRun(g.exercise, s, longest)).find(Boolean))) return;
    }
    setSaving(true);
    try {
      const repo = await getRepo();
      const saved = await repo.saveSession(session?.id ?? null, {
        title: title.trim() || groups.slice(0, 2).map((g) => g.exercise.title).join(' and '), day, minutes: Math.max(1, Math.round(minutes)),
        sets: [...groups.flatMap((g) => g.sets.map((s) => ({ ...values(s), step_id: g.exercise.id, ...(s.id && { id: s.id }) }))), ...unknown],
      });
      await refreshShare(repo, saved);
      if (session) goBack();
      else router.replace(`/session/${saved}`);
    } catch { setMessage('Your changes weren’t saved. Try again.'); setSaving(false); }
  };

  return (
    <Screen onBack={back} title={session ? 'Edit session' : 'Log a past workout'}
      footer={
        <>
          {message ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">{message}</Text> : null}
          <Button title={session ? 'Save changes' : 'Save workout'} disabled={!groups.length} busy={saving} onPress={() => void save()} />
        </>
      }>
      <View style={styles.day}>
        <IconButton icon="back" label="A day earlier" filled onPress={() => setDay(addDays(day, -1))} />
        <Text kind="heading" center style={{ flex: 1 }} accessibilityLiveRegion="polite">{dayLabel(day, today)}</Text>
        {day < today ? <IconButton icon="next" label="A day later" filled onPress={() => setDay(addDays(day, 1))} /> : <View style={{ width: 44 }} />}
      </View>
      <Button kind="text" title="A week earlier" onPress={() => setDay(addDays(day, -7))} />

      {groups.map((g) => (
        <Section key={g.exercise.id} title={g.exercise.title} action={<Thumb move={g.exercise.move} />}>
          <Card style={{ gap: space.m }}>
            {g.sets.map((set, i) => (
              <View key={set.key} style={{ gap: space.xs }}>
                <Text kind="small" tone="soft">{name(g, i)}</Text>
                <View style={styles.set}>
                  <SetFields exercise={g.exercise} name={`${g.exercise.title} ${name(g, i).toLowerCase()}`} value={set} onChange={(next) => change(g.exercise.id, (all) => all.map((s) => (s.key === set.key ? { ...s, ...next } : s)))} />
                  <IconButton icon="close" label={`Remove ${name(g, i).toLowerCase()} of ${g.exercise.title}`} onPress={() => change(g.exercise.id, (all) => all.filter((s) => s.key !== set.key))} />
                </View>
              </View>
            ))}
          </Card>
          <Button kind="text" icon="plus" style={{ marginTop: space.s }} title="Add a set" accessibilityHint={g.exercise.title} onPress={() => change(g.exercise.id, (all) => [...all, { ...values(all.at(-1)!), rest_seconds: null, key: newKey() }])} />
        </Section>
      ))}
      <Button kind="quiet" icon="plus" style={{ marginTop: space.xl }} title="Add an exercise" onPress={() => setPicking(true)} />

      <Section title="How long did it take?">
        <Stepper label="minutes" unit="minutes" value={minutes} step={5} min={1} max={1440} onChange={setTyped} />
      </Section>
      <View style={{ marginTop: space.xl }}><Field label="Name" value={title} onChangeText={setTitle} maxLength={60} placeholder={groups.slice(0, 2).map((g) => g.exercise.title).join(' and ') || 'Evening strength'} /></View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  day: { flexDirection: 'row', alignItems: 'center', gap: space.m, marginTop: space.m },
  set: { flexDirection: 'row', alignItems: 'center' },
});
