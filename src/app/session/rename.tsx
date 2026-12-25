import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Waiting } from '@/components/State';
import { getRepo, useRepo, type Session } from '@/db';
import { Button, Field, goBack, Screen, Text } from '@/design/ui';
import { useLeaveForm } from '@/lib/leave';
import { refreshShare } from '@/lib/share';

export default function RenameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: session, error, retry } = useRepo((repo) => repo.session(id), id);
  if (session === undefined) return <Waiting error={error} retry={retry} />;
  if (!session) return <Screen onBack={goBack} title="Rename"><Text>This session was deleted.</Text></Screen>;
  return <Editor session={session} />;
}

function Editor({ session }: { session: Session }) {
  const [title, setTitle] = useState(session.title);
  const [state, setState] = useState<'editing' | 'saving' | 'failed'>('editing');
  const back = useLeaveForm(title);
  const ready = !!title.trim() && state !== 'saving'; // A second press would go back twice.
  const save = async () => {
    setState('saving');
    try { const repo = await getRepo(); await repo.renameSession(session.id, title); await refreshShare(repo, session.id); goBack(); } catch { setState('failed'); }
  };
  return (
    <Screen onBack={back} title="Rename"
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The name wasn’t saved. Try again.</Text> : null}
          <Button title="Save" disabled={!title.trim()} busy={state === 'saving'} onPress={() => void save()} />
        </>
      }>
      <Field label="Name" value={title} onChangeText={setTitle} maxLength={60} autoFocus selectTextOnFocus returnKeyType="done" onSubmitEditing={() => { if (ready) void save(); }} />
    </Screen>
  );
}
