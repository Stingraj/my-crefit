import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Athlete } from '@/athlete/Athlete';
import { LevelLines } from '@/components/LevelLines';
import { Waiting } from '@/components/State';
import { findStep } from '@/content/path';
import { space } from '@/design/tokens';
import { Button, Row, Screen, Section, Text } from '@/design/ui';
import { currentLevels, weakLinks } from '@/domain/bodyCheck';
import { dayLabel, weekStreak } from '@/domain/dates';
import { bestOf, formatAmount } from '@/domain/evidence';
import { allProgress, sessionMinutes, trainedDays } from '@/domain/today';
import { useHistory } from '@/lib/history';

const PAGE = 10;

export default function Progress() {
  const { data: history, error, retry } = useHistory();
  const [shown, setShown] = useState(PAGE);
  if (!history) return <Waiting error={error} retry={retry} />;
  const { sessions, sets, checks, profile, today } = history;
  const check = checks[0];

  if (!check && !sessions.length) {
    return (
      <Screen inTabs title="Progress">
        <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}>
          <View style={{ alignItems: 'center' }}><Athlete move="stand" height={180} /></View>
          <Text kind="heading" center>Your history starts with one entry</Text>
          <Text tone="soft" center>Do the Body Check and your levels appear here. Records and sessions follow as you train.</Text>
          <Button title="Start the Body Check" onPress={() => router.push('/body-check')} />
        </View>
      </Screen>
    );
  }

  const days = trainedDays(sets);
  const minutes = sessions.reduce((n, s) => n + sessionMinutes(s, sets), 0);
  const streak = weekStreak(days, today, profile.days_per_week);
  const levels = check ? currentLevels(check.results, allProgress(history)) : [];
  const records = [...new Set(sets.map((s) => s.step_id))].flatMap((id) => {
    const step = findStep(id)?.step;
    const best = step && bestOf(step, sets);
    return step && best ? [{ step, best }] : [];
  }).sort((a, b) => (a.best.day < b.best.day ? 1 : -1));

  return (
    <Screen inTabs title="Progress">
      <Text tone="soft">
        {sessions.length ? `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'} on ${days.length} ${days.length === 1 ? 'day' : 'days'}, ${minutes < 60 ? `${Math.max(1, minutes)} ${minutes <= 1 ? 'minute' : 'minutes'}` : `${(minutes / 60).toFixed(1)} hours`} in total.${streak ? ` ${streak} ${streak === 1 ? 'week' : 'weeks'} in a row at your goal.` : ''}` : 'No sessions yet. Your first one appears here.'}
      </Text>

      <Section title="Levels">
        {check ? (
          <>
            <LevelLines placements={levels} weak={weakLinks(levels)} />
            <View style={{ marginTop: space.l }}>
              <Row title="Last Body Check" value={dayLabel(check.day, today)} last onPress={() => router.push(`/body-check/${check.id}`)} />
            </View>
            <Button kind="quiet" title="Repeat the Body Check" onPress={() => router.push('/body-check')} />
          </>
        ) : (
          <>
            <Text tone="soft" style={{ marginBottom: space.m }}>The Body Check finds your level in eight areas.</Text>
            <Button title="Start the Body Check" onPress={() => router.push('/body-check')} />
          </>
        )}
      </Section>

      {records.length ? (
        <Section title="Your bests">
          {records.map(({ step, best }, i) => (
            <Row key={step.id} title={step.title} detail={dayLabel(best.day, today)} value={step.measure === 'attempts' ? `${best.amount} clean of ${best.tries}` : formatAmount(step, best.amount)} last={i === records.length - 1} onPress={() => router.push(`/step/${step.id}`)} />
          ))}
        </Section>
      ) : null}

      {sessions.length ? (
        <Section title="Sessions">
          {sessions.slice(0, shown).map((s, i, list) => {
            const count = sets.filter((x) => x.session_id === s.id).length;
            return <Row key={s.id} title={s.title} detail={dayLabel(s.day, today)} value={`${count} ${count === 1 ? 'set' : 'sets'}`} last={i === list.length - 1} onPress={() => router.push(`/session/${s.id}`)} />;
          })}
          {sessions.length > shown ? <Button kind="text" title="Show older sessions" onPress={() => setShown(shown + PAGE)} /> : null}
        </Section>
      ) : null}
    </Screen>
  );
}
