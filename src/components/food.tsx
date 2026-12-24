import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { getRepo, type Meal, type MealSlot } from '@/db';
import { Sheet } from '@/design/Sheet';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Card, Chip, Chips, Icon, IconButton, Press, Stepper, Text } from '@/design/ui';
import { asMeal, ideaPrice, mostServings, rescale, SLOTS, type MealIdea, type Nutrients } from '@/domain/food';
import type { Book, BookFood } from '@/domain/kitchen';

import { FoodIcon } from './FoodIcon';

export const amount = (n: number) => n.toLocaleString('en-IN');
export const slotName = (slot: MealSlot) => SLOTS.find((s) => s.value === slot)!.label;
/** "1.5 servings, " in front of the numbers. One serving goes without saying. */
export const sayServings = (n: number) => (n === 1 ? '' : `${n} servings, `);

/** The numbers of one food, large. */
export function FoodFacts({ food, servings }: { food: BookFood; servings: number }) {
  const x = asMeal(food, 'lunch', servings);
  return (
    <View style={styles.facts}>
      <FoodIcon look={food.look} size={84} />
      <View style={{ flex: 1 }}>
        <Text tone="soft">{food.serving}</Text>
        <Text kind="figure">{amount(x.kcal)} kcal</Text>
        <Text kind="small" tone="soft">{gramsOf(x)}{food.price ? `, about ₹${ideaPrice({ food, servings })}` : ''}</Text>
      </View>
    </View>
  );
}
export const gramsOf = (x: Nutrients) => `${Math.round(x.protein)} g protein, ${Math.round(x.carbs)} g carbs, ${Math.round(x.fat)} g fat`;

/** The small round-cornered plus that logs something right away. */
export function QuickAdd({ label, onPress, icon = 'plus' }: { label: string; onPress: () => void; icon?: 'plus' | 'check' }) {
  const theme = useTheme();
  return <Press label={label} onPress={onPress} face={theme.hue.food.tint} edge={theme.hue.food.main} inner={styles.add}><Icon name={icon} size={22} color={theme.hue.food.text} width={3} /></Press>;
}

/** A meal the app suggests: what, why, another one, and one tap when you ate it. */
export function IdeaCard({ idea, note, why, onAdd, onSwap }: { idea: MealIdea; note: string; why?: string; onAdd: () => void; onSwap?: () => void }) {
  const theme = useTheme();
  const { food, servings } = idea;
  const x = asMeal(food, idea.slot, servings);
  return (
    <Card style={{ padding: space.m }}>
      <View style={styles.line}>
        <FoodIcon look={food.look} size={54} />
        <View style={{ flex: 1 }}>
          <Text kind="small" tone="soft">{note}</Text>
          <Text kind="strong">{food.name}</Text>
          <Text kind="small" tone="soft">{sayServings(servings)}{amount(x.kcal)} kcal, {Math.round(x.protein)} g protein, ₹{ideaPrice(idea)}</Text>
        </View>
        <QuickAdd label={`I ate ${food.name}`} onPress={onAdd} />
      </View>
      {why || onSwap ? (
        <View style={[styles.why, { borderTopColor: theme.track }]}>
          <Text kind="small" tone="soft" style={{ flex: 1 }}>{why}</Text>
          {onSwap ? <IconButton icon="swap" label={`Another idea instead of ${food.name}`} color={theme.soft} onPress={onSwap} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

/** Corrects or removes a meal that was logged. Totals follow from the saved meal, so they are right straight away. */
export function MealSheet({ meal, book, onClose }: { meal: Meal | null; book: Book; onClose: () => void }) {
  // The sheet slides away after closing, so the last meal stays readable until then.
  const [last, setLast] = useState(meal);
  if (meal && meal !== last) setLast(meal);
  return <Sheet open={!!meal} onClose={onClose} title={last?.name ?? ''}>{last ? <MealForm key={last.id} meal={last} book={book} onClose={onClose} /> : null}</Sheet>;
}

function MealForm({ meal, book, onClose }: { meal: Meal; book: Book; onClose: () => void }) {
  const [servings, setServings] = useState(meal.servings);
  const [slot, setSlot] = useState(meal.meal);
  const [failed, setFailed] = useState(false);
  const x = rescale(meal, servings, meal.food_id ? book.food(meal.food_id) : undefined);
  const act = async (work: (repo: Awaited<ReturnType<typeof getRepo>>) => Promise<void>) => {
    try { await work(await getRepo()); bump('success'); onClose(); } catch { setFailed(true); }
  };
  return (
    <View style={{ gap: space.l }}>
      <View><Text kind="figure">{amount(x.kcal)} kcal</Text><Text kind="small" tone="soft">{gramsOf(x)}</Text></View>
      <Stepper label="servings" unit={servings === 1 ? 'serving' : 'servings'} value={servings} step={0.5} min={0.25} max={mostServings(rescale(meal, 1, meal.food_id ? book.food(meal.food_id) : undefined))} onChange={setServings} />
      <Chips>{SLOTS.map((s) => <Chip key={s.value} label={s.label} on={s.value === slot} onPress={() => setSlot(s.value)} />)}</Chips>
      {failed ? <Text tone="error" kind="small" accessibilityLiveRegion="assertive">This wasn’t saved. Try again.</Text> : null}
      <Button title="Save" onPress={() => void act((r) => r.updateMeal(meal.id, { ...x, meal: slot }))} />
      <Button kind="danger" title="Remove this meal" onPress={() => void act((r) => r.deleteMeal(meal.id))} />
    </View>
  );
}

const styles = StyleSheet.create({
  facts: { flexDirection: 'row', alignItems: 'center', gap: space.l },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  add: { width: 46, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m },
  why: { flexDirection: 'row', alignItems: 'center', gap: space.s, borderTopWidth: 1, marginTop: space.s, paddingTop: space.xs, minHeight: 44 },
});
