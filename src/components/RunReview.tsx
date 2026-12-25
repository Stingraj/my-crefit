import { router } from 'expo-router';
import { View } from 'react-native';

import { BadgeMark } from '@/components/BadgeMark';
import type { Library } from '@/content/library';
import type { Session, TrainingSet } from '@/db';
import { space } from '@/design/tokens';
import { Choice, Row, Section, Text } from '@/design/ui';
import { weekOf } from '@/domain/dates';
import { newBadges } from '@/domain/rewards';
import { currentPlan, planState } from '@/domain/runPlan';
import { weekName } from '@/domain/runText';
import { distanceIn, formatKm, goalOn, runsOf, shoeMetres } from '@/domain/running';
import type { Running } from '@/domain/today';
import { keep } from '@/lib/keep';

type Props = { session: Session; sets: TrainingSet[]; library: Library; sessions: Session[]; running: Running; today: string };

/** What a run changed: the plan's week, the weekly goal, new badges, and the pair of shoes it went to. */
export function RunReview({ session, sets, library, sessions, running, today }: Props) {
  const runs = runsOf(sets, library);
  if (!runs.some((r) => r.session_id === session.id)) return null;
  const plan = currentPlan(running.plans);
  const state = plan && session.day >= plan.started_on ? planState(plan, runs, session.day) : null;
  const week = weekOf(session.day);
  const goal = goalOn(running.goals, session.day);
  const metres = distanceIn(runs, week[0]!, week[6]!);
  const earned = newBadges({ sets, library, today, running }, session.id);
  const pairs = running.shoes.filter((s) => !s.retired_on || s.id === session.shoe_id);
  const worn = pairs.map((shoe) => ({ shoe, metres: shoeMetres(shoe, sessions, sets, library) }));
  const old = worn.find((w) => w.shoe.id === session.shoe_id && w.metres >= w.shoe.limit_metres);

  return (
    <>
      {earned.length ? (
        <Section title={earned.length === 1 ? 'New badge' : 'New badges'} card>
          {earned.map((b, i) => <Row key={b.id} left={<BadgeMark mark={b.mark} earned />} title={b.title} last={i === earned.length - 1} onPress={() => router.push('/running/badges')} />)}
        </Section>
      ) : null}
      {state || goal ? (
        <Section title="Your running week" card>
          {state ? <Row title={state.status === 'finished' ? 'Plan finished' : weekName(state)} value={`${state.runs.filter((r) => r.doneOn).length} of ${state.runs.length} runs done`} last={!goal} onPress={() => router.push('/running')} /> : null}
          {goal ? <Row title="Weekly goal" value={`${formatKm(metres).replace(' km', '')} of ${formatKm(goal)}`} last /> : null}
        </Section>
      ) : null}
      {pairs.length ? (
        <Section title="Which shoes?">
          <Choice options={worn.map(({ shoe, metres: m }) => ({ value: shoe.id, label: shoe.name, detail: formatKm(m) }))} selected={session.shoe_id ? [session.shoe_id] : []}
            onToggle={(id) => void keep((r) => r.setSessionShoe(session.id, id === session.shoe_id ? null : id))} />
          {old ? <View style={{ marginTop: space.m }}><Text>{old.shoe.name} has {formatKm(old.metres)} on it. Look at the soles, it may be time for a new pair.</Text></View> : null}
        </Section>
      ) : null}
    </>
  );
}
