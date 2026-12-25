import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { openIdea } from '@/components/combo';
import { FoodIcon } from '@/components/FoodIcon';
import { Thumb } from '@/components/Hero';
import { focusTint } from '@/components/workout';
import { comboMove } from '@/content/combos';
import { EXPERT } from '@/content/expert';
import { findWorkout } from '@/content/workouts';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Icon, Press, Text } from '@/design/ui';
import type { Card } from '@/domain/chat';
import { asMeal, ideaPrice } from '@/domain/food';
import { bookOf } from '@/domain/kitchen';
import { decide, type History } from '@/domain/today';
import { buildWorkout } from '@/domain/workouts';
import { keep } from '@/lib/keep';

/** What you can do with an answer. */
export function ChatCard({ card, history }: { card: Card; history: History }) {
  const theme = useTheme();
  const link = (picture: ReactNode, title: string, detail: string, go: () => void) => (
    <Press key={title} label={`${title}. ${detail}`} onPress={go} face={theme.card} edge={theme.edge} border={theme.edge} inner={styles.link}>
      {picture}<View style={{ flex: 1 }}><Text kind="strong">{title}</Text><Text kind="small" tone="soft">{detail}</Text></View><Icon name="next" size={18} color={theme.soft} />
    </Press>
  );
  const workout = (id: string, key: string) => {
    const def = findWorkout(id);
    if (!def) return null;
    const { plan, minutes } = buildWorkout(def, history);
    return <View key={key}>{link(<Thumb move={def.move} size={52} tint={focusTint(theme, def.focus)} />, def.title, `${minutes} min, ${plan.length} exercises`, () => router.push(`/workout/${def.id}`))}</View>;
  };
  switch (card.kind) {
    case 'today': { const a = decide(history); return a.plan.length ? link(<Thumb move={history.library.find(a.plan[0]!.step_id)!.move} size={52} />, a.title, `${a.minutes} min, ${a.plan.length} ${a.plan.length === 1 ? 'exercise' : 'exercises'}`, () => router.push('/workout/today')) : null; }
    case 'workout': return workout(card.id, card.id);
    case 'week': return <View style={{ gap: space.s }}>{card.ids.map((id, i) => workout(id, `${id}${i}`))}</View>;
    case 'exercise': { const step = history.library.find(card.id); return step ? link(<Thumb move={step.move} size={52} />, step.title, step.own ? 'Open it' : 'See Mo do it', () => router.push(`/exercise/${step.id}`)) : null; }
    case 'food': {
      const book = bookOf(history.kitchen);
      return <View style={{ gap: space.s }}>{card.ids.flatMap((id, i) => {
        const food = book.food(id), servings = card.servings?.[i] ?? 1;
        if (!food) return [];
        const x = asMeal(food, 'lunch', servings);
        return [link(<FoodIcon look={food.look} size={52} />, food.name, `${servings === 1 ? '' : `${servings} servings, `}${x.kcal} kcal, ${Math.round(x.protein)} g protein, ₹${ideaPrice({ food, servings })}`, () => router.push('/food'))];
      })}</View>;
    }
    case 'water': return <Button kind="quiet" small icon="drop" title="Add a glass, 250 ml" onPress={() => void keep((r) => r.addWater(250)).then((saved) => { if (saved) bump('success'); })} />;
    case 'sleep': return <Button kind="quiet" small icon="moon" title="Open sleep" onPress={() => router.push('/sleep')} />;
    case 'runs': return <Button kind="quiet" small icon="run" title="See my runs" onPress={() => router.push('/history?filter=run&period=ever')} />;
    case 'progress': return <Button kind="quiet" small icon="progress" title="See my progress" onPress={() => router.push('/progress')} />;
    case 'check': return <Button kind="quiet" small title="Start the Body Check" onPress={() => router.push('/body-check')} />;
    case 'challenge': return <Button kind="quiet" small icon="calendar" title={card.id ? 'Open my challenge' : 'See the challenges'} onPress={() => router.push(card.id ? `/challenges/${card.id}` : '/challenges')} />;
    case 'achievements': return <Button kind="quiet" small icon="medal" title="See my achievements" onPress={() => router.push('/achievements')} />;
    case 'reminders': return <Button kind="quiet" small icon="bell" title="Open reminders" onPress={() => router.push('/profile/reminders')} />;
    case 'profile': return <Button kind="quiet" small icon="person" title="Open my profile" onPress={() => router.push('/profile')} />;
    case 'ideas': return (
      <View style={{ gap: space.s }}>
        {card.ideas.map((i) => {
          const parts = i.parts.flatMap((p) => history.library.find(p) ?? []);
          return parts.length === i.parts.length ? link(<Thumb move={(i.id ? history.library.find(i.id)?.move : null) ?? comboMove(i.style, parts)} size={52} />, i.title, parts.map((p) => p.title).join(' + '), () => openIdea(i)) : null;
        })}
      </View>
    );
    case 'records': return <Button kind="quiet" small icon="trophy" title="Open my record book" onPress={() => router.push('/records')} />;
    case 'body': return <Button kind="quiet" small title="See my whole body" onPress={() => router.push('/body')} />;
    case 'source': { const e = EXPERT.find((x) => x.id === card.id); return e ? <Button kind="quiet" small title="Read the study" accessibilityHint="Opens a website" onPress={() => void Linking.openURL(e.url)} /> : null; }
    default: return null;
  }
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.s, paddingRight: space.m },
});
