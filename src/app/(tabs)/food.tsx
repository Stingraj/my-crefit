import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { amount, IdeaCard, MealSheet, sayServings, slotName } from '@/components/food';
import { DIETS, labelOf } from '@/components/questions';
import { Waiting } from '@/components/State';
import type { Meal, MealSlot } from '@/db';
import { Arch } from '@/design/Rings';
import { useTheme } from '@/design/theme';
import { gutter, radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Badge, Button, Card, Icon, IconButton, Press, Row, Screen, Section, Stroke, Text } from '@/design/ui';
import { addDays, dayLabel, describeDay, fromDay } from '@/domain/dates';
import { dayTarget, weightOn } from '@/domain/energy';
import { addUp, asMeal, dayOf, mealsOn, missingForTarget, sameAsBefore, SLOTS, swapIdea, trainingFood, whyIdea, type MealIdea } from '@/domain/food';
import { foodToday, planDays, shoppingList, upcoming } from '@/domain/shopping';
import { decide } from '@/domain/today';
import { useHistory } from '@/lib/history';
import { keep } from '@/lib/keep';

const SIZES = [150, 250, 500];

export default function FoodScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { data: history, error, retry } = useHistory();
  const [picked, setPicked] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  // Meals that were swapped by hand, and everything that was already turned down.
  const [swaps, setSwaps] = useState<{ chosen: Partial<Record<MealSlot, MealIdea>>; tried: string[]; note: string | null }>({ chosen: {}, tried: [], note: null });
  const [openId, setOpenId] = useState<string | null>(null);
  const food = useMemo(() => history && foodToday(history, turn), [history, turn]);
  if (!history || !food) return <Waiting error={error} retry={retry} />;

  const { profile, today } = history;
  const day = picked ?? today;
  const kg = weightOn(history.weights, day);
  const target = dayTarget(history, day);
  const meals = mealsOn(history.meals, day);
  const eaten = addUp(meals);
  const water = history.water.find((w) => w.day === day)?.ml ?? 0;
  const left = target ? target.kcal - eaten.kcal : null;
  const training = day === today && decide(history).kind === 'train';

  const { book, logged, planned } = food;
  // A swapped meal stays while the rest of the day changes, as long as the budget still allows it.
  const swapped = dayOf(food.day.ideas.map((x) => (planned ? x : swaps.chosen[x.slot] ?? x)), food.day.note);
  const ideas = swapped.price <= food.left.budget || planned ? swapped : food.day;
  const plan = upcoming(history);
  const list = plan.length ? shoppingList(plan, book, history.kitchen.marks, profile.food_budget_inr, planDays(plan).length) : null;
  const toBuy = list?.lines.filter((l) => !l.state) ?? [];
  const before = addDays(day, -1);
  const yesterday = meals.length ? [] : mealsOn(history.meals, before);

  const add = (slot: MealSlot) => router.push({ pathname: '/food/add', params: { slot, day } });
  const log = (idea: MealIdea) => { void keep((r) => r.addMeal({ ...asMeal(idea.food, idea.slot, idea.servings), day: today }), 'meal').then((saved) => { if (saved) { bump('success'); setPicked(null); } }); };
  const repeat = (old: Meal[]) => { void keep((r) => r.addMeals(old.map(({ meal, food_id, name, servings, kcal, protein, carbs, fat }) => ({ day, meal, food_id, name, servings, kcal, protein, carbs, fat }))), 'meal').then((saved) => { if (saved) bump('success'); }); };
  const swap = (idea: MealIdea) => {
    const tried = [...swaps.tried, idea.food.id];
    const next = swapIdea(ideas, idea.slot, tried, profile, target, today, logged, book);
    const found = next.ideas.find((x) => x.slot === idea.slot)!;
    if (found.food.id === idea.food.id) { setSwaps({ ...swaps, tried: [], note: next.note }); return; }
    setSwaps({ chosen: planned ? {} : { ...swaps.chosen, [idea.slot]: found }, tried, note: null });
    const row = history.kitchen.plan.find((m) => m.day === today && m.meal === idea.slot);
    if (planned && row) void keep((r) => r.updatePlanned(row.id, { food_id: found.food.id, servings: found.servings }));
  };
  const has = [food.left.kcal !== null && food.left.kcal > 0 ? `${amount(food.left.kcal)} kcal` : '', food.left.kcal !== null && food.left.kcal > 0 ? `${food.left.protein} g protein` : '', Number.isFinite(food.left.budget) ? `₹${food.left.budget}` : ''].filter(Boolean);
  const haves = has.length > 1 ? `${has.slice(0, -1).join(', ')} and ${has.at(-1)}` : has[0];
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
            <Pressable key={d} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={dayLabel(d, today)} onPress={() => { bump('tick'); setPicked(d === today ? null : d); }} style={[styles.day, { backgroundColor: on ? theme.ink : 'transparent' }]}>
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
        {target ? <Text kind="small" tone="soft" center style={{ marginTop: space.s }}>{amount(eaten.kcal)} eaten, target about {amount(target.kcal)}{target.trained ? `. That includes ${amount(target.trained)} kcal for ${day === today ? 'today’s' : 'that day’s'} training.` : ''}</Text> : null}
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

      <Section title={day === today ? 'Today’s meals' : `Meals, ${describeDay(day, today)}`}>
        <View style={{ gap: space.s }}>
          {SLOTS.map((slot) => {
            const mine = meals.filter((m) => m.meal === slot.value);
            const sum = addUp(mine);
            const same = mine.length ? null : sameAsBefore(history.meals, slot.value, day);
            return (
              <Card key={slot.value} style={{ padding: space.m }}>
                <View style={styles.meal}>
                  <Badge icon="food" topic="food" />
                  <View style={{ flex: 1 }}><Text kind="heading">{slot.label}</Text><Text kind="small" tone="soft">{mine.length ? `${amount(sum.kcal)} kcal, ${Math.round(sum.protein)} g protein` : 'Nothing logged'}</Text></View>
                  <Press label={`Add to ${slot.label.toLowerCase()}`} onPress={() => add(slot.value)} face={theme.hue.food.tint} edge={theme.hue.food.main} inner={styles.add}><Icon name="plus" size={22} color={theme.hue.food.text} width={3} /></Press>
                </View>
                {mine.map((m) => (
                  <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`${m.name}, ${sayServings(m.servings)}${amount(m.kcal)} kcal, ${Math.round(m.protein)} g protein. Change or remove`} onPress={() => { bump(); setOpenId(m.id); }} style={({ pressed }) => [styles.entry, { borderTopColor: theme.track }, pressed && { opacity: 0.55 }]}>
                    <View style={{ flex: 1 }}><Text kind="strong">{m.name}</Text><Text kind="small" tone="soft">{sayServings(m.servings)}{amount(m.kcal)} kcal, {Math.round(m.protein)} g protein</Text></View>
                    <Icon name="edit" size={18} color={theme.soft} />
                  </Pressable>
                ))}
                {same ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Same ${slot.label.toLowerCase()} as ${sayDay(same.day, day, today)}: ${names(same.meals)}`} onPress={() => repeat(same.meals)} style={({ pressed }) => [styles.entry, { borderTopColor: theme.track }, pressed && { opacity: 0.55 }]}>
                    <View style={{ flex: 1 }}><Text kind="small" tone="soft">Same as {sayDay(same.day, day, today)}</Text><Text>{names(same.meals)}</Text></View>
                    <Icon name="repeat" size={18} color={theme.soft} />
                  </Pressable>
                ) : null}
              </Card>
            );
          })}
        </View>
        {yesterday.length > 1 ? <Button kind="quiet" small icon="repeat" style={{ marginTop: space.m }} title={`Repeat all of ${sayDay(before, day, today)}`} onPress={() => repeat(yesterday)} /> : null}
      </Section>

      {day === today ? (
        <Section title={planned ? 'On your plan today' : 'Ideas for today'} action={planned ? undefined : <IconButton icon="refresh" label="Show other ideas" filled onPress={() => { setTurn(turn + 1); setSwaps({ chosen: {}, tried: [], note: null }); }} />}>
          <Text tone="soft" style={{ marginBottom: space.m }}>
            {[haves ? `You have ${haves} left.` : '', ideas.ideas.length ? `${ideas.ideas.length === 1 ? 'This is' : 'These are'} ${amount(ideas.total.kcal)} kcal and ${Math.round(ideas.total.protein)} g protein for about ₹${ideas.price}.` : '', swaps.note ?? ideas.note ?? ''].filter(Boolean).join(' ')}
          </Text>
          <View style={{ gap: space.s }}>{ideas.ideas.map((idea) => <IdeaCard key={idea.slot} idea={idea} note={slotName(idea.slot)} why={whyIdea(idea, target)} onAdd={() => log(idea)} onSwap={() => swap(idea)} />)}</View>
        </Section>
      ) : null}

      {day === today ? (
        <Section title="Plan and shop" card>
          <Row title={plan.length ? 'My meal plan' : 'Plan my meals'} detail={plan.length ? `Until ${describeDay(planDays(plan).at(-1)!, today)}` : 'For 1 to 7 days, within your energy and budget'} left={<Badge icon="calendar" topic="food" />} last={!list} onPress={() => router.push('/food/plan')} />
          {list ? <Row title="Shopping list" detail={toBuy.length ? `${toBuy.length} ${toBuy.length === 1 ? 'thing' : 'things'} to buy, about ₹${amount(toBuy.reduce((n, l) => n + l.price, 0))}` : 'You have everything'} left={<Badge icon="basket" topic="food" />} last onPress={() => router.push('/food/list')} /> : null}
        </Section>
      ) : null}
      {training ? (
        <Section title="Around today’s training">
          <View style={{ gap: space.s }}>
            {(['before', 'after'] as const).flatMap((kind) => trainingFood(profile, today, kind, 1, book).map((x) => <IdeaCard key={kind} idea={{ slot: 'snack', food: x, servings: 1 }} note={kind === 'before' ? 'An hour before' : 'After, for your muscles'} onAdd={() => log({ slot: 'snack', food: x, servings: 1 })} />))}
          </View>
        </Section>
      ) : null}

      <Section title={day === today ? 'Water today' : 'Water'}>
        <Card style={{ gap: space.m }}>
          <View><Text kind="figure">{amount(water)} ml</Text><Text tone="soft">{water < profile.water_target_ml ? `${amount(profile.water_target_ml - water)} ml to go until ${day === today ? 'today’s' : 'the'} target` : `You reached ${day === today ? 'today’s' : 'the'} target`}</Text></View>
          <Stroke value={water / profile.water_target_ml} color={theme.hue.water.main} label="Water" height={12} />
          {day === today ? <View style={{ flexDirection: 'row', gap: space.s }}>{SIZES.map((ml) => <Press key={ml} label={`Add ${ml} ml`} onPress={() => void keep((r) => r.addWater(ml))} face={theme.hue.water.tint} edge={theme.hue.water.main} style={{ flex: 1 }} inner={styles.size}><Text kind="strong" style={{ color: theme.hue.water.text }}>{ml} ml</Text></Press>)}</View> : null}
          {water > 0 && day === today ? <Button kind="text" title="Undo the last drink" onPress={() => void keep((r) => r.undoWater())} /> : null}
        </Card>
      </Section>

      <Section title="Your choices" card>
        <Row title="How you eat" value={labelOf(DIETS, profile.diet)} onPress={() => router.push('/profile/food')} />
        <Row title="Budget for one day" value={profile.food_budget_inr ? `₹${profile.food_budget_inr}` : 'Not set'} onPress={() => router.push('/profile/food')} />
        <Row title="Energy target" value={target ? `${amount(target.kcal)} kcal` : 'Not set'} onPress={() => router.push('/profile/body')} />
        <Row title="Water target" value={`${amount(profile.water_target_ml)} ml`} last onPress={() => router.push('/profile/water')} />
      </Section>
      {/* Looked up again on every change, so a correction can't go to a meal that was removed meanwhile. */}
      <MealSheet meal={history.meals.find((m) => m.id === openId) ?? null} book={book} onClose={() => setOpenId(null)} />
      <Text kind="small" tone="soft" style={{ marginTop: space.l }}>Energy, nutrients and prices are estimates, worked out from the ingredients of usual home cooking. If you are pregnant, have diabetes, a kidney problem or a history of an eating disorder, follow your doctor and not these numbers.</Text>
    </Screen>
  );
}

const names = (meals: Meal[]) => meals.map((m) => m.name).join(', ');
/** An earlier day, seen from the day on the screen, which isn't always today. */
const sayDay = (then: string, day: string, today: string) => (then === addDays(today, -1) ? 'yesterday' : then === addDays(day, -1) ? 'the day before' : fromDay(then).toLocaleDateString('en-IN', { weekday: 'long' }));

const styles = StyleSheet.create({
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { flex: 1, maxWidth: 48, minHeight: 62, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m },
  mark: { width: 6, height: 6, borderRadius: 3, marginTop: 2 },
  macros: { flexDirection: 'row', gap: space.l, marginTop: space.l, alignSelf: 'stretch' },
  meal: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  add: { width: 46, height: 44, alignItems: 'center', justifyContent: 'center' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.m, borderTopWidth: 1, marginTop: space.s, paddingTop: space.s, minHeight: 48 },
  size: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
