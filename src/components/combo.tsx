import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Exercise } from '@/content/library';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { Button, Card, Icon, Press, Row, Section, Text } from '@/design/ui';
import { comboSteps, ideaOfTheDay, ideas, riskOf, twist, type Idea } from '@/domain/combos';
import type { History } from '@/domain/today';
import { Mo } from '@/mo/Mo';
import { moodOf } from '@/mo/moves';

import { Thumb } from './Hero';

const STYLE_WORDS = { together: 'At the same time', row: 'One after another' } as const;

/** Ready combos have a page of their own. The rest opens as a draft you can change and keep. */
export function openIdea({ id, style, parts }: Pick<Idea, 'id' | 'style' | 'parts'>) {
  if (id) router.push(`/exercise/${id}`);
  else router.push({ pathname: '/combos/edit', params: { style, parts: parts.join(',') } });
}

/** One idea at a time, with Mo doing it. */
export function IdeaCard({ history }: { history: History }) {
  const theme = useTheme();
  const [turn, setTurn] = useState(0);
  const idea = ideas(history, turn, 1)[0];
  if (!idea) return <Card><Text>Nothing fits you right now. You can still put your own combo together below.</Text></Card>;
  return (
    <View style={[styles.idea, { backgroundColor: theme.sun }]}>
      <Mo move={idea.move} mood={moodOf(idea.move)} width={280} height={210} label={`Mo showing: ${idea.title}. Drag to turn him`} />
      <View style={[styles.text, { backgroundColor: theme.card }]}>
        <Text kind="label" tone="soft">{turn ? 'Another idea for you' : 'Your idea for today'}</Text>
        <Text kind="title" accessibilityLiveRegion="polite">{idea.title}</Text>
        <Text>{idea.why}</Text>
        <Button style={{ marginTop: space.m }} title={idea.id ? 'Show me how' : 'Make this combo'} onPress={() => openIdea(idea)} />
        <Button kind="text" title="Another idea" onPress={() => setTurn(turn + 1)} />
      </View>
    </View>
  );
}

/** The idea of the day in one line, for the Today tab. */
export function IdeaToday({ history }: { history: History }) {
  const theme = useTheme();
  const idea = ideaOfTheDay(history);
  if (!idea) return null;
  return (
    <Press label={`Combine something new: ${idea.title}. ${idea.why}`} onPress={() => openIdea(idea)} face={theme.card} edge={theme.edge} border={theme.edge} round={radius.l} style={{ marginTop: space.m }} inner={styles.today}>
      <Thumb move={idea.move} size={84} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text kind="label" tone="soft">Combine something new</Text>
        <Text kind="heading">{idea.title}</Text>
        <Text kind="small" tone="soft">{idea.why}</Text>
      </View>
    </Press>
  );
}

export const comboParts = (combo: Exercise, history: Pick<History, 'library'>) => (combo.parts ?? []).flatMap((id) => history.library.find(id)?.title ?? []).join(' + ');

/** What a combo is made of and the way to it. Ticks come from the records. */
export function ComboPath({ combo, history }: { combo: Exercise; history: History }) {
  const theme = useTheme();
  const steps = comboSteps(combo, history);
  const risk = riskOf(combo, history.library);
  const more = risk ? null : twist(combo, history);
  return (
    <>
      {risk ? <Card tint={theme.errorTint} style={{ marginTop: space.m }}><Text>{risk} I advise against doing these at the same time.</Text></Card> : null}
      <Section title="How to get there" card>
        {steps.map((s, i) => (
          <Row key={`${s.id}${i}`} title={s.title} detail={s.detail} spoken={`Step ${i + 1}, ${s.done ? 'done' : 'not done yet'}`} last={i === steps.length - 1} onPress={s.id === combo.id ? undefined : () => router.push(`/exercise/${s.id}`)}
            left={<View accessible accessibilityLabel={s.done ? 'Done' : 'Not done yet'} style={[styles.step, { backgroundColor: s.done ? theme.hue.food.tint : theme.fill }]}>{s.done ? <Icon name="check" size={20} color={theme.hue.food.text} width={3} /> : <Text kind="strong" tone="soft">{i + 1}</Text>}</View>} />
        ))}
      </Section>
      <Text kind="small" tone="soft" style={{ marginTop: space.s }}>{STYLE_WORDS[combo.style ?? 'row']}. A tick comes from what you recorded.</Text>
      {more ? <Card tint={theme.hue.train.tint} style={{ marginTop: space.m }}><Text kind="strong" style={{ color: theme.hue.train.text }}>Make it new today</Text><Text style={{ color: theme.hue.train.text }}>{more}</Text></Card> : null}
    </>
  );
}

const styles = StyleSheet.create({
  idea: { marginTop: space.l, borderRadius: radius.l, alignItems: 'center', overflow: 'hidden', paddingTop: space.m },
  text: { alignSelf: 'stretch', margin: space.s, marginTop: 0, borderRadius: radius.m, padding: space.l, gap: space.xs },
  today: { flexDirection: 'row', alignItems: 'center', gap: space.l, padding: space.m },
  step: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
