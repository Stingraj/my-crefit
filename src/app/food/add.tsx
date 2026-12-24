import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { amount, FoodFacts, QuickAdd, sayServings, slotName } from '@/components/food';
import { FoodIcon } from '@/components/FoodIcon';
import { Waiting } from '@/components/State';
import { fitsDiet } from '@/content/foods';
import { getRepo, type MealSlot } from '@/db';
import { Sheet } from '@/design/Sheet';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Chip, Chips, Field, goBack, Press, Screen, Stepper, Text } from '@/design/ui';
import { asMeal, mostServings, searchFoods, SLOTS, usualFoods } from '@/domain/food';
import { bookOf, type BookFood } from '@/domain/kitchen';
import { useHistory } from '@/lib/history';

export default function AddFood() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ slot?: MealSlot; day?: string }>();
  const { data: history, error, retry } = useHistory();
  const [slot, setSlot] = useState<MealSlot>(SLOTS.some((s) => s.value === params.slot) ? params.slot! : 'lunch');
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<BookFood | null>(null);
  const [shown, setShown] = useState(false);
  const [servings, setServings] = useState(1);
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const found = useMemo(() => (history ? searchFoods(bookOf(history.kitchen), query) : []), [history, query]);
  if (!history) return <Waiting error={error} retry={retry} />;

  const day = params.day && /^\d{4}-\d\d-\d\d$/.test(params.day) && params.day <= history.today ? params.day : history.today;
  const book = bookOf(history.kitchen);
  const often = usualFoods(history.meals);
  // One tap logs the amount you took the last time.
  const portion = (food: BookFood) => often.find((x) => x.id === food.id)?.servings ?? 1;
  const usual = often.flatMap(({ id }) => book.food(id) ?? []);
  const own = book.all.filter((f) => f.own && !usual.includes(f));
  const rest = book.all.filter((f) => !f.own && fitsDiet(f, history.profile.diet) && f.slots.includes(slot) && !usual.includes(f));

  const save = async (food: BookFood, n: number) => {
    if (saving.current) return; // The second tap of a double tap.
    saving.current = true;
    try { const id = await (await getRepo()).addMeal({ ...asMeal(food, slot, n), day }); bump('success'); setAdded({ id, name: food.name }); setFailed(false); setShown(false); setQuery(''); } catch { setFailed(true); }
    setTimeout(() => { saving.current = false; }, 600);
  };
  const undo = async () => { if (!added) return; try { await (await getRepo()).deleteMeal(added.id); setAdded(null); saving.current = false; } catch { setFailed(true); } };
  const item = (food: BookFood) => {
    const n = portion(food), x = asMeal(food, slot, n);
    const line = `${n === 1 ? `${food.serving}, ` : sayServings(n)}${amount(x.kcal)} kcal, ${Math.round(x.protein)} g protein`;
    return (
      <View key={food.id} style={[styles.item, { backgroundColor: theme.card, borderColor: theme.track }]}>
        <Press label={`${food.name}, ${line}`} onPress={() => { setServings(n); setChosen(food); setShown(true); }} style={{ flex: 1 }} inner={styles.open}>
          <FoodIcon look={food.look} size={50} />
          <View style={{ flex: 1 }}><Text kind="strong">{food.name}</Text><Text kind="small" tone="soft">{line}</Text></View>
        </Press>
        <QuickAdd label={`Log ${food.name} now`} onPress={() => void save(food, n)} />
      </View>
    );
  };
  const group = (title: string, foods: BookFood[]) => (foods.length ? <View style={{ gap: space.s, marginBottom: space.xl }}><Text kind="heading">{title}</Text>{foods.map(item)}</View> : null);
  const toOwn = (id?: string) => { setShown(false); router.push({ pathname: '/food/own', params: id ? { id } : { slot, day, name: query.trim() } }); };

  return (
    <>
      <Screen onBack={goBack} title="Add food" footer={added ? <Button title="Done" onPress={goBack} /> : undefined}>
        <Chips>{SLOTS.map((s) => <Chip key={s.value} label={s.label} on={s.value === slot} onPress={() => setSlot(s.value)} />)}</Chips>
        <View style={{ marginVertical: space.m }}><Field label="Search food" hideLabel placeholder="Search, such as dal, anda or paneer" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" /></View>
        {added ? (
          <View style={styles.added}>
            <Text kind="strong" accessibilityLiveRegion="polite" style={{ flex: 1, color: theme.hue.food.text }}>{added.name} is logged. Add more, or tap Done.</Text>
            <Button kind="text" small title="Undo" onPress={() => void undo()} />
          </View>
        ) : null}
        {failed && !shown ? <Text tone="error" kind="small" accessibilityLiveRegion="assertive">This wasn’t saved. Try again.</Text> : null}
        {query.trim() ? (
          <View style={{ gap: space.s }}>
            {found.map(item)}
            {found.length ? null : <Text tone="soft">“{query.trim()}” isn’t in the list yet. Add it below, and it’s there next time.</Text>}
          </View>
        ) : <>{group('You often eat', usual)}{group('Your foods', own)}{group(`Good for ${slotName(slot).toLowerCase()}`, rest)}</>}
        <Button kind="quiet" style={{ marginTop: space.l }} icon="plus" title="Add your own food or recipe" onPress={() => toOwn()} />
      </Screen>

      <Sheet open={shown} onClose={() => setShown(false)} title={chosen?.name ?? ''}>
        {chosen ? (
          <View style={{ gap: space.l }}>
            <FoodFacts food={chosen} servings={servings} />
            <Stepper label="servings" unit={servings === 1 ? 'serving' : 'servings'} value={servings} step={0.5} min={0.25} max={mostServings(chosen)} onChange={setServings} />
            {failed ? <Text tone="error" kind="small" accessibilityLiveRegion="assertive">This wasn’t saved. Try again.</Text> : null}
            <Button title={`Add to ${slotName(slot).toLowerCase()}`} onPress={() => void save(chosen, servings)} />
            {chosen.own ? <Button kind="text" icon="edit" title="Change this food" onPress={() => toOwn(chosen.id)} /> : null}
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingRight: space.s, borderRadius: radius.m, borderWidth: 2 },
  open: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.s },
  added: { flexDirection: 'row', alignItems: 'center', gap: space.s, marginBottom: space.m },
});
