import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FoodIcon } from '@/components/FoodIcon';
import { Waiting } from '@/components/State';
import { fitsDiet, FOOD_BY_ID, FOODS, type Food } from '@/content/foods';
import { getRepo, type MealSlot } from '@/db';
import { Sheet } from '@/design/Sheet';
import { useTheme } from '@/design/theme';
import { radius, space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Chip, Chips, Field, goBack, Press, Screen, Stepper, Text } from '@/design/ui';
import { asMeal, SLOTS, usualFoods } from '@/domain/food';
import { useHistory } from '@/lib/history';

const plain = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, '');

export default function AddFood() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ slot?: MealSlot; day?: string }>();
  const { data: history, error, retry } = useHistory();
  const [slot, setSlot] = useState<MealSlot>(SLOTS.some((s) => s.value === params.slot) ? params.slot! : 'lunch');
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Food | null>(null);
  const [own, setOwn] = useState(false);
  const [servings, setServings] = useState(1);
  const [custom, setCustom] = useState({ name: '', kcal: 300, protein: 10, carbs: 0, fat: 0 });
  const [added, setAdded] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (!history) return <Waiting error={error} retry={retry} />;

  const day = params.day && /^\d{4}-\d\d-\d\d$/.test(params.day) && params.day <= history.today ? params.day : history.today;
  const words = plain(query).split(' ').filter(Boolean);
  const matches = (f: Food) => words.every((w) => plain(f.name).includes(w));
  const usual = usualFoods(history.meals).flatMap((id) => FOOD_BY_ID.get(id) ?? []);
  // Searching looks through everything. Without a search only food that fits the diet and this meal is shown.
  const list = words.length ? FOODS.filter(matches) : FOODS.filter((f) => fitsDiet(f, history.profile.diet) && f.slots.includes(slot) && !usual.includes(f));

  const save = async (meal: Parameters<Awaited<ReturnType<typeof getRepo>>['addMeal']>[0]) => {
    try { await (await getRepo()).addMeal({ ...meal, day }); bump('success'); setAdded(meal.name); setFailed(false); setChosen(null); setOwn(false); setServings(1); setQuery(''); } catch { setFailed(true); }
  };
  const pick = (food: Food) => { setServings(1); setChosen(food); };
  const item = (food: Food) => (
    <Press key={food.id} label={`${food.name}, ${food.serving}, ${Math.round(food.protein)} g protein, ${food.kcal} kcal`} onPress={() => pick(food)} face={theme.card} border={theme.track} inner={styles.item}>
      <FoodIcon look={food.look} size={50} />
      <View style={{ flex: 1 }}><Text kind="strong">{food.name}</Text><Text kind="small" tone="soft">{food.serving}, {Math.round(food.protein)} g protein</Text></View>
      <Text kind="strong">{food.kcal}<Text kind="small" tone="soft"> kcal</Text></Text>
    </Press>
  );

  return (
    <>
      <Screen onBack={goBack} title="Add food" footer={added ? <Button title="Done" onPress={goBack} /> : undefined}>
        <Chips>{SLOTS.map((s) => <Chip key={s.value} label={s.label} on={s.value === slot} onPress={() => setSlot(s.value)} />)}</Chips>
        <View style={{ marginVertical: space.m }}><Field label="Search food" hideLabel placeholder="Search, such as dal or eggs" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" /></View>
        {added ? <Text kind="strong" accessibilityLiveRegion="polite" style={{ marginBottom: space.m, color: theme.hue.food.text }}>{added} is logged. Add more, or tap Done.</Text> : null}
        {usual.length && !words.length ? <><Text kind="heading" style={{ marginBottom: space.s }}>You often eat</Text><View style={{ gap: space.s, marginBottom: space.xl }}>{usual.map(item)}</View></> : null}
        {words.length ? null : <Text kind="heading" style={{ marginBottom: space.s }}>Good for {SLOTS.find((s) => s.value === slot)!.label.toLowerCase()}</Text>}
        <View style={{ gap: space.s }}>{list.map(item)}</View>
        {words.length && !list.length ? <Text tone="soft">“{query.trim()}” isn’t in the list yet. Add it yourself below.</Text> : null}
        <Button kind="quiet" style={{ marginTop: space.l }} title="Add your own food" onPress={() => { setCustom((c) => ({ ...c, name: query.trim() })); setOwn(true); }} />
      </Screen>

      <Sheet open={!!chosen} onClose={() => setChosen(null)} title={chosen?.name ?? ''}>
        {chosen ? (
          <View style={{ gap: space.l }}>
            <View style={styles.chosen}><FoodIcon look={chosen.look} size={84} /><View style={{ flex: 1 }}><Text tone="soft">{chosen.serving}</Text><Text kind="figure">{Math.round(chosen.kcal * servings)} kcal</Text><Text kind="small" tone="soft">{Math.round(chosen.protein * servings)} g protein, {Math.round(chosen.carbs * servings)} g carbs, {Math.round(chosen.fat * servings)} g fat</Text></View></View>
            <Stepper label="servings" unit={servings === 1 ? 'serving' : 'servings'} value={servings} step={0.5} min={0.5} max={10} onChange={setServings} />
            {failed ? <Text tone="error" kind="small" accessibilityLiveRegion="assertive">This wasn’t saved. Try again.</Text> : null}
            <Button title={`Add to ${SLOTS.find((s) => s.value === slot)!.label.toLowerCase()}`} onPress={() => void save(asMeal(chosen, slot, servings))} />
          </View>
        ) : null}
      </Sheet>
      <Sheet open={own} onClose={() => setOwn(false)} title="Your own food">
        <View style={{ gap: space.l }}>
          <Field label="What is it?" value={custom.name} onChangeText={(name) => setCustom((c) => ({ ...c, name }))} maxLength={80} />
          <Stepper label="kilocalories" unit="kcal" value={custom.kcal} step={25} max={5000} onChange={(kcal) => setCustom((c) => ({ ...c, kcal: Math.round(kcal) }))} />
          <Stepper label="grams of protein" unit="g protein" value={custom.protein} step={1} max={300} onChange={(protein) => setCustom((c) => ({ ...c, protein }))} />
          <Stepper label="grams of carbs" unit="g carbs" value={custom.carbs} step={5} max={500} onChange={(carbs) => setCustom((c) => ({ ...c, carbs }))} />
          <Stepper label="grams of fat" unit="g fat" value={custom.fat} step={1} max={300} onChange={(fat) => setCustom((c) => ({ ...c, fat }))} />
          {failed ? <Text tone="error" kind="small" accessibilityLiveRegion="assertive">This wasn’t saved. Try again.</Text> : null}
          <Button title="Add it" disabled={!custom.name.trim()} onPress={() => void save({ meal: slot, food_id: null, name: custom.name.trim(), servings: 1, kcal: custom.kcal, protein: custom.protein, carbs: custom.carbs, fat: custom.fat })} />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.s, paddingRight: space.l, borderRadius: radius.m },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: space.l },
});
