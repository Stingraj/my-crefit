import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Waiting } from '@/components/State';
import { getRepo, RUN_TITLE_LENGTH, useRepo, type Run } from '@/db';
import { Button, Field, goBack, Screen, Text } from '@/design/ui';

export default function RenameRun() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: run, error, retry } = useRepo((repo) => repo.run(id), id);
  if (run === undefined) return <Waiting error={error} retry={retry} />;
  if (!run) return <Screen onBack={goBack} title="Run"><Text>This run was deleted.</Text></Screen>;
  return <Editor run={run} />;
}

function Editor({ run }: { run: Run }) {
  const [title, setTitle] = useState(run.title);
  const [failed, setFailed] = useState(false);
  const ready = !!title.trim();
  const save = async () => {
    setFailed(false);
    try { await (await getRepo()).renameRun(run.id, title); goBack(); } catch { setFailed(true); }
  };
  return (
    <Screen onBack={goBack} title="Rename this run"
      footer={
        <>
          {failed ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The name wasn’t saved. Try again.</Text> : null}
          <Button title="Save" disabled={!ready} onPress={() => void save()} />
        </>
      }>
      <Field label="Name" value={title} onChangeText={setTitle} maxLength={RUN_TITLE_LENGTH} autoFocus selectTextOnFocus returnKeyType="done" onSubmitEditing={() => { if (ready) void save(); }} />
    </Screen>
  );
}
