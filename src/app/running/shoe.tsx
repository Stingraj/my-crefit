import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Field, goBack, Screen, Section, Stepper, Text } from '@/design/ui';
import { currentShoe, formatKm, SHOE_LIMIT, shoeMetres, type Shoe } from '@/domain/running';
import type { History } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

export default function ShoeScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const shoe = history.running.shoes.find((s) => s.id === id) ?? null;
  if (id && !shoe) return <Screen onBack={goBack} title="Not found"><Text>This pair was deleted.</Text></Screen>;
  return <Form history={history} shoe={shoe} />;
}

function Form({ history, shoe }: { history: History; shoe: Shoe | null }) {
  const [name, setName] = useState(shoe?.name ?? '');
  const [start, setStart] = useState(shoe?.start_metres ?? 0);
  const [limit, setLimit] = useState(shoe?.limit_metres ?? SHOE_LIMIT);
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm({ name, start, limit });
  const act = async (work: () => Promise<unknown>) => {
    setState('saving');
    try { await work(); goBack(); } catch { setState('failed'); }
  };
  const inUse = !!shoe && currentShoe(history.running.shoes)?.id === shoe.id;

  return (
    <Screen onBack={back} title={shoe ? shoe.name : 'Add a pair'}
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The shoes weren’t saved. Try again.</Text> : null}
          <Button title="Save shoes" disabled={!name.trim() || limit < 1000} busy={state === 'saving'} onPress={() => void act(async () => (await getRepo()).saveShoe(shoe?.id ?? null, { name: name.trim(), start_metres: start, limit_metres: limit }))} />
        </>
      }>
      {shoe ? <Text tone="soft">{formatKm(shoeMetres({ id: shoe.id, start_metres: start }, history.sessions, history.sets, history.library))} so far. {shoe.retired_on ? 'Retired.' : inUse ? 'In use: new runs count for this pair.' : 'Not in use.'}</Text> : <Text tone="soft">New runs count for this pair from now on.</Text>}
      <View style={{ marginTop: space.l }}><Field label="Name" value={name} onChangeText={setName} maxLength={60} placeholder="Blue road shoes" /></View>
      <Section title="Distance before this app"><Stepper label="kilometres before" unit="kilometres" step={10} max={5000} value={start / 1000} onChange={(km) => setStart(Math.round(km * 1000))} /></Section>
      <Section title="Remind me at">
        <Stepper label="kilometres until the reminder" unit="kilometres" step={50} min={1} max={5000} value={limit / 1000} onChange={(km) => setLimit(Math.round(km * 1000))} />
        <Text kind="small" tone="soft" style={{ marginTop: space.m }}>Many running shoes last 500 to 800 km. Worn soles or new aches count more than the number.</Text>
      </Section>
      {shoe ? <Actions shoe={shoe} inUse={inUse} act={act} /> : null}
    </Screen>
  );
}

function Actions({ shoe, inUse, act }: { shoe: Shoe; inUse: boolean; act: (work: () => Promise<unknown>) => Promise<void> }) {
  const remove = async () => {
    if (await confirm(`Delete ${shoe.name}?`, 'Your runs stay, but they no longer say which shoes you wore.', 'Delete')) await act(async () => (await getRepo()).deleteShoe(shoe.id));
  };
  return (
    <View style={{ marginTop: space.xl, gap: space.xs }}>
      {inUse ? null : <Button kind="quiet" title="Wear this pair now" onPress={() => void act(async () => (await getRepo()).wearShoe(shoe.id))} />}
      {shoe.retired_on ? null : <Button kind="quiet" title="Retire this pair" onPress={() => void act(async () => (await getRepo()).retireShoe(shoe.id))} />}
      <Button kind="danger" title="Delete this pair" onPress={() => void remove()} />
    </View>
  );
}
