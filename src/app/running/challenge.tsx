import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Waiting } from '@/components/State';
import { getRepo } from '@/db';
import { space } from '@/design/tokens';
import { Button, Choice, goBack, Screen, Stepper, Text } from '@/design/ui';
import { fromDay } from '@/domain/dates';
import { monthChallenges, monthEnd, suggestTarget, type ChallengeKind } from '@/domain/rewards';
import { shortDate } from '@/domain/runText';
import { runsOf } from '@/domain/running';
import type { History } from '@/domain/today';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

const KINDS: { value: ChallengeKind; label: string; detail: string }[] = [
  { value: 'distance', label: 'Distance', detail: 'All kilometres of the month together' },
  { value: 'runs', label: 'Number of runs', detail: 'Every run counts, however short' },
  { value: 'longest', label: 'One long run', detail: 'The longest distance in one go' },
];

export default function ChallengeScreen() {
  const { kind } = useLocalSearchParams<{ kind?: ChallengeKind }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  return <Form history={history} wanted={kind} />;
}

function Form({ history, wanted }: { history: History; wanted?: ChallengeKind }) {
  const { today, running } = history;
  const runs = runsOf(history.sets, history.library);
  const mine = monthChallenges(running.challenges, today);
  const old = mine.find((c) => c.kind === wanted) ?? null;
  const kinds = KINDS.filter((k) => !mine.some((c) => c.kind === k.value));
  const [kind, setKind] = useState<ChallengeKind>(old?.kind ?? kinds[0]?.value ?? 'distance');
  const [target, setTarget] = useState(() => old?.target ?? suggestTarget(kind, runs, today));
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle');
  const back = useLeaveForm({ kind, target });
  const act = async (work: () => Promise<unknown>) => {
    setState('saving');
    try { await work(); goBack(); } catch { setState('failed'); }
  };
  const count = kind === 'runs';

  return (
    <Screen onBack={back} title={old ? 'Change the challenge' : `Challenge for ${fromDay(today).toLocaleDateString('en-IN', { month: 'long' })}`}
      footer={
        <>
          {state === 'failed' ? <Text kind="small" tone="error" center accessibilityLiveRegion="assertive">The challenge wasn’t saved. Try again.</Text> : null}
          <Button title="Save challenge" disabled={target <= 0} busy={state === 'saving'} onPress={() => void act(async () => (await getRepo()).saveChallenge(kind, target))} />
        </>
      }>
      {old ? null : <Choice options={kinds} selected={[kind]} onToggle={(k) => { setKind(k); setTarget(suggestTarget(k, runs, today)); }} />}
      <View style={{ marginVertical: space.xl }}>
        <Stepper key={kind} big={count} label={count ? 'runs' : 'kilometres'} unit={count ? 'runs' : kind === 'distance' ? 'kilometres in total' : 'kilometres in one run'} step={kind === 'longest' ? 0.5 : 1} max={count ? 62 : 1000}
          value={count ? target : target / 1000} onChange={(n) => setTarget(count ? Math.round(n) : Math.round(n * 1000))} />
      </View>
      <Text tone="soft">The suggestion looks at last month, your latest runs and the days that are left. Runs you already did this month count, and it ends at midnight on {shortDate(monthEnd(today))}.</Text>
      {old ? <Button kind="danger" style={{ marginTop: space.l }} title="Remove this challenge" onPress={() => void act(async () => (await getRepo()).deleteChallenge(old.id))} /> : null}
    </Screen>
  );
}
