import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { FoodIcon } from '@/components/FoodIcon';
import { DIETS, labelOf } from '@/components/questions';
import { Waiting } from '@/components/State';
import { FOOD_BY_ID, type Food } from '@/content/foods';
import { getRepo, type MealSlot } from '@/db';
import { Arch } from '@/design/Rings';
import { useTheme } from '@/design/theme';
import { gutter, radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Badge, Button, Card, Icon, IconButton, Press, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { addDays, dayLabel, fromDay } from '@/domain/dates';
import { addUp, asMeal, latestWeight, mealIdeas, mealsOn, missingForTarget, SLOTS, targetOf, trainingFood } from '@/domain/food';
import { decide } from '@/domain/today';
import { useHistory } from '@/lib/history';

const SIZES = [150, 250, 500];
const amount = (n: number) => n.toLocaleString('en-IN');

export default function FoodScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { data: history, error, retry } = useHistory();
  const [picked, setPicked] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  if (!history) return <Waiting error={error} retry={retry} />;

  const { profile, today } = history;
  const day = picked ?? today;
  const kg = latestWeight(history.weights);
  const target = targetOf(profile, kg, today);
  const meals = mealsOn(history.meals, day);
  const eaten = addUp(meals);
  const ideas = mealIdeas(profile, target, today, turn, mealsOn(history.meals, today));
  const water = history.water.find((w) => w.day === day)?.ml ?? 0;
  const left = target ? target.kcal - eaten.kcal : null;
  const training = day === today && decide(history).kind === 'train';
  const add = (slot: MealSlot) => router.push({ pathname: '/food/add', params: { slot, day } });
  const log = (food: Food, slot: MealSlot) => { void getRepo().then((r) => r.addMeal({ ...asMeal(food, slot), day: today })); bump('success'); setPicked(null); };
  const macros = [
    { name: 'Protein', value: eaten.protein, goal: target?.protein, color: theme.accent },
    { name: 'Carbs', value: eaten.carbs, goal: target?.carbs, color: theme.dark ? '#4A9DF5' : '#2E8AEF' },
    { name: 'Fat', value: eaten.fat, goal: target?.fat, color: theme.amber },
  ];

  return (
    <Screen inTabs title="Food">
      <View accessibilityRole="radiogroup" style={styles.days}>
        {[6, 5, 4, 3, 2, 1, 0].map((n) => {
          const d = addDays(today, -n), on = d === day, any = mealsOn(history.meals, d).length > 0;
          return (
            <Pressable key={d} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={dayLabel(d, today)} onPress={() => { bump('tick'); setPicked(d); }} style={[styles.day, { backgroundColor: on ? theme.ink : 'transparent' }]}>
              <Text kind="small" style={{ color: on ? theme.background : theme.soft }}>{fromDay(d).toLocaleDateString('en-IN', { weekday: 'narrow' })}</Text>
              <Text kind="strong" style={{ color: on ? theme.background : theme.ink }}>{Number(d.slice(8))}</Text>
              <View style={[styles.mark, { backgroundColor: any ? theme.hue.food.main : 'transparent' }]} />
            </Pressable>
          );
        })}
      </View>

      <Card style={{ marginTop: space.m, alignItems: 'center' }}>
        <Arch width={Math.min(width - gutter * 2 - 40, 290)} value={target ? eaten.kcal / target.kcal : 0} color={theme.hue.food.main} label={target ? `${eaten.kcal} of ${target.kcal} kilocalories eaten` : `${eaten.kcal} kilocalories eaten`}>
          <Icon name="flame" size={24} color={theme.hue.food.main} filled />
          <Text kind="big">{amount(left === null ? eaten.kcal : Math.abs(left))}</Text>
          <Text kind="label" tone="soft">{left === null ? 'kcal eaten' : left >= 0 ? 'kcal left' : 'kcal over'}</Text>
        </Arch>
        {target ? <Text kind="small" tone="soft" style={{ marginTop: space.s }}>{amount(eaten.kcal)} eaten, target about {amount(target.kcal)}</Text> : null}
        <View style={styles.macros}>
          {macros.map((m) => (
            <View key={m.name} style={{ flex: 1, gap: 5 }}>
              <Text kind="small" tone="soft">{m.name}</Text>
              <Text kind="heading">{Math.round(m.value)}<Text kind="small" tone="soft">{m.goal ? ` / ${m.goal}` : ''} g</Text></Text>
              <Stroke height={6} color={m.color} value={m.goal ? m.value / m.goal : 0} label={`${m.name}: ${Math.round(m.value)}${m.goal ? ` of ${m.goal}` : ''} grams`} />
            </View>
          ))}
        </View>
        {target?.note ? <Text kind="small" tone="soft" style={{ marginTop: space.m }}>{target.note}</Text> : null}
        {target ? null : <Button kind="quiet" style={{ marginTop: space.l, alignSelf: 'stretch' }} title="Work out my target" accessibilityHint={`Needs your ${missingForTarget(profile, kg).join(', ')}`} onPress={() => router.push('/profile/body')} />}
      </Card>

      <Section title={day === today ? 'Today’s meals' : `Meals, ${dayLabel(day, today).toLowerCase()}`}>
        <View style={{ gap: space.s }}>
          {SLOTS.map((slot) => {
            const mine = meals.filter((m) => m.meal === slot.value);
            const sum = addUp(mine);
            return (
              <Card key={slot.value} style={{ padding: space.m }}>
                <View style={styles.meal}>
                  <Badge icon="food" topic="food" />
                  <View style={{ flex: 1 }}><Text kind="heading">{slot.label}</Text><Text kind="small" tone="soft">{mine.length ? `${amount(sum.kcal)} kcal, ${Math.round(sum.protein)} g protein` : 'Nothing logged'}</Text></View>
                  <Press label={`Add to ${slot.label.toLowerCase()}`} onPress={() => add(slot.value)} face={theme.hue.food.tint} edge={theme.hue.food.main} inner={styles.add}><Icon name="plus" size={22} color={theme.hue.food.text} width={3} /></Press>
                </View>
                {mine.map((m) => (
                  <View key={m.id} style={[styles.entry, { borderTopColor: theme.track }]}>
                    <View style={{ flex: 1 }}><Text kind="strong">{m.name}</Text><Text kind="small" tone="soft">{m.servings === 1 ? '' : `${m.servings} servings, `}{m.kcal} kcal</Text></View>
                    <IconButton icon="trash" label={`Remove ${m.name}`} color={theme.soft} onPress={() => void getRepo().then((r) => r.deleteMeal(m.id))} />
                  </View>
                ))}
              </Card>
            );
          })}
        </View>
      </Section>

      {day === today ? (
        <Section title="Ideas for today" action={<IconButton icon="refresh" label="Show other ideas" filled onPress={() => setTurn(turn + 1)} />}>
          <Text tone="soft" style={{ marginBottom: space.m }}>
            {ideas.ideas.length ? `${labelOf(DIETS, profile.diet)}, about ₹${ideas.price}${profile.food_budget_inr ? ` of your ₹${profile.food_budget_inr}` : ''}, ${amount(ideas.total.kcal)} kcal and ${Math.round(ideas.total.protein)} g protein.` : ''} {ideas.note ?? ''}
          </Text>
          <View style={{ gap: space.s }}>{ideas.ideas.map(({ food, slot }) => <Idea key={food.id} food={food} note={SLOTS.find((s) => s.value === slot)!.label} onAdd={() => log(food, slot)} />)}</View>
        </Section>
      ) : null}
      {training ? (
        <Section title="Around today’s training">
          <View style={{ gap: space.s }}>
            {(['before', 'after'] as const).flatMap((kind) => trainingFood(profile, today, kind, 1).map((food) => <Idea key={kind} food={food} note={kind === 'before' ? 'An hour before' : 'After, for your muscles'} onAdd={() => log(food, 'snack')} />))}
          </View>
        </Section>
      ) : null}

      <Section title={day === today ? 'Water today' : 'Water'}>
        <Card style={{ gap: space.m }}>
          <View><Text kind="figure">{amount(water)} ml</Text><Text tone="soft">{water < profile.water_target_ml ? `${amount(profile.water_target_ml - water)} ml to go until ${day === today ? 'today’s' : 'the'} target` : `You reached ${day === today ? 'today’s' : 'the'} target`}</Text></View>
          <Stroke value={water / profile.water_target_ml} color={theme.hue.water.main} label="Water" height={12} />
          {day === today ? <View style={{ flexDirection: 'row', gap: space.s }}>{SIZES.map((ml) => <Press key={ml} label={`Add ${ml} ml`} onPress={() => void getRepo().then((r) => r.addWater(ml))} face={theme.hue.water.tint} edge={theme.hue.water.main} style={{ flex: 1 }} inner={styles.size}><Text kind="strong" style={{ color: theme.hue.water.text }}>{ml} ml</Text></Press>)}</View> : null}
          {water > 0 && day === today ? <Button kind="text" title="Undo the last drink" onPress={() => void getRepo().then((r) => r.undoWater())} /> : null}
        </Card>
      </Section>

      <Section title="Your choices" card>
        <Row title="How you eat" value={labelOf(DIETS, profile.diet)} onPress={() => router.push('/profile/food')} />
        <Row title="Budget for one day" value={profile.food_budget_inr ? `₹${profile.food_budget_inr}` : 'Not set'} onPress={() => router.push('/profile/food')} />
        <Row title="Energy target" value={target ? `${amount(target.kcal)} kcal` : 'Not set'} onPress={() => router.push('/profile/body')} />
        <Row title="Water target" value={`${amount(profile.water_target_ml)} ml`} last onPress={() => router.push('/profile/water')} />
      </Section>
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>Energy, nutrients and prices are estimates for usual servings. If you are pregnant, have diabetes, a kidney problem or a history of an eating disorder, follow your doctor and not these numbers.</Text>
    </Screen>
  );
}

function Idea({ food, note, onAdd }: { food: Food; note: string; onAdd: () => void }) {
  const theme = useTheme();
  const f = FOOD_BY_ID.get(food.id)!;
  return (
    <Card style={{ padding: space.m }}>
      <View style={styles.meal}>
        <FoodIcon look={f.look} size={54} />
        <View style={{ flex: 1 }}><Text kind="small" tone="soft">{note}</Text><Text kind="strong">{f.name}</Text><Text kind="small" tone="soft">{f.kcal} kcal, {Math.round(f.protein)} g protein, ₹{f.price}</Text></View>
        <Press label={`I ate ${f.name}`} onPress={onAdd} face={theme.hue.food.tint} edge={theme.hue.food.main} inner={styles.add}><Icon name="plus" size={22} color={theme.hue.food.text} width={3} /></Press>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, maxWidth: 48, minHeight: 62, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m },
  mark: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },
  macros: { flexDirection: 'row', gap: space.l, marginTop: space.l, alignSelf: 'stretch' },
  meal: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  add: { width: 46, height: 44, alignItems: 'center', justifyContent: 'center' },
  entry: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, marginTop: space.s, paddingTop: space.s },
  size: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
