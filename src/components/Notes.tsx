import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { getRepo, useRepo, type Note, type Repo } from '@/db';
import { useTheme } from '@/design/theme';
import { line, space } from '@/design/tokens';
import { Button, Card, Field, Section, tap, Text } from '@/design/ui';
import { dayLabel, type Day } from '@/domain/dates';
import { confirm } from '@/lib/confirm';

/** Short practice notes for one exercise. Tap a note to change it. */
export function Notes({ stepId, today }: { stepId: string; today: Day }) {
  const theme = useTheme();
  const { data: notes } = useRepo((repo) => repo.notes(stepId), stepId);
  const [open, setOpen] = useState<{ id: string | null; body: string } | null>(null);
  const [failed, setFailed] = useState(false);

  const [busy, setBusy] = useState(false);
  const act = async (work: (repo: Repo) => Promise<unknown>) => {
    setBusy(true);
    try { await work(await getRepo()); setOpen(null); setFailed(false); } catch { setFailed(true); }
    setBusy(false);
  };
  const remove = async (id: string) => { if (await confirm('Delete this note?', 'It is deleted for good.', 'Delete')) await act((r) => r.deleteNote(id)); };
  const editor = open ? (
    <View style={{ gap: space.s, marginVertical: space.s }}>
      <Field label={open.id ? 'Change note' : 'New note'} value={open.body} onChangeText={(body) => setOpen({ ...open, body })} multiline maxLength={2000} autoFocus placeholder="What worked, and what to try next time" />
      {failed ? <Text kind="small" tone="error" accessibilityLiveRegion="polite">The note wasn’t saved. Try again.</Text> : null}
      <Button title="Save note" busy={busy} disabled={!open.body.trim()} onPress={() => void act((r) => r.saveNote(open.id, stepId, open.body.trim()))} />
      <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
        <Button kind="text" title="Cancel" onPress={() => setOpen(null)} />
        {open.id ? <Button kind="danger" title="Delete note" onPress={() => void remove(open.id!)} /> : null}
      </View>
    </View>
  ) : null;

  const row = (note: Note, last: boolean) => (
    <Pressable key={note.id} accessibilityRole="button" accessibilityLabel={`Note from ${dayLabel(note.day, today)}: ${note.body}`} accessibilityHint="Change this note" onPress={() => { tap(); setOpen({ id: note.id, body: note.body }); }}
      style={({ pressed }) => [{ paddingVertical: space.m, borderBottomWidth: last ? 0 : line.hair, borderBottomColor: theme.track }, pressed && { opacity: 0.6 }]}>
      <Text kind="small" tone="soft">{dayLabel(note.day, today)}</Text>
      <Text>{note.body}</Text>
    </Pressable>
  );
  return (
    <Section title="Notes">
      {notes?.length ? <Card style={{ paddingVertical: space.xs }}>{notes.map((note, i) => (open?.id === note.id ? <View key={note.id}>{editor}</View> : row(note, i === notes.length - 1)))}</Card> : null}
      {open && !open.id ? editor : null}
      {open ? null : <Button kind="quiet" icon="edit" style={{ marginTop: space.m }} title="Write a note" onPress={() => setOpen({ id: null, body: '' })} />}
    </Section>
  );
}
