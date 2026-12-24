import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { amount, gramsOf, slotName } from '@/components/food';
import { NumberField } from '@/components/NumberField';
import { Waiting } from '@/components/State';
import { cook, type Recipe } from '@/content/foods';
import { INGREDIENTS, type Ingredient } from '@/content/ingredients';
import { getRepo, type MealSlot, type OwnFood } from '@/db';
import { useTheme } from '@/design/theme';
import { space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Card, Choice, Field, goBack, IconButton, Row, Screen, Section, Segments, Stepper, Text } from '@/design/ui';
import { asMeal, SLOTS, tooMuch } from '@/domain/food';
import { bookOf, unitOf } from '@/domain/kitchen';
import type { History } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';
import { useLeaveForm } from '@/lib/leave';

export default function OwnFoodScreen() {
  const params = useLocalSearchParams<{ id?: string; name?: string; slot?: MealSlot; day?: string }>();
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  const saved = params.id ? history.kitchen.own.find((x) => x.id === params.id) ?? null : null;
  return <Editor key={saved?.id ?? 'new'} history={history} saved={saved} name={params.name ?? ''} slot={SLOTS.some((s) => s.value === params.slot) ? params.slot! : null} day={params.day && params.day <= history.today ? params.day : history.today} />;
}

/** What people most often cook with, before they search. */
const COMMON = ['rice', 'atta', 'toor-dal', 'oil', 'onion', 'tomato'];

function Editor({ history, saved, name: suggested, slot, day }: { history: History; saved: OwnFood | null; name: string; slot: MealSlot | null; day: string }) {
  const theme = useTheme();
  const [kind, setKind] = useState<'recipe' | 'numbers'>(saved && !saved.recipe.length ? 'numbers' : 'recipe');
  const [name, setName] = useState(saved?.name ?? suggested);
  const [serving, setServing] = useState(saved?.serving ?? '1 serving');
  const [slots, setSlots] = useState<MealSlot[]>(saved?.slots ?? (slot ? [slot] : ['lunch', 'dinner']));
  const [portions, setPortions] = useState(saved?.portions ?? 1);
  const [recipe, setRecipe] = useState<Recipe>(saved?.recipe ?? []);
  const [typed, setTyped] = useState({ kcal: saved?.kcal ?? 300, protein: saved?.protein ?? 10, carbs: saved?.carbs ?? 40, fat: saved?.fat ?? 10, price: saved?.price ?? 0 });
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const { find } = bookOf(history.kitchen);
  const x = cook({ id: '', name, serving, slots, look: 'bowl', recipe }, find, portions);
  const q = query.trim().toLowerCase();
  const free = INGREDIENTS.filter((i) => !recipe.some((r) => r.id === i.id));
  const matches = (q ? free.filter((i) => `${i.name} ${i.also}`.toLowerCase().includes(q)).sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q))) : free.filter((i) => COMMON.includes(i.id))).slice(0, 6);
  const sum = typed.protein * 4 + typed.carbs * 4 + typed.fat * 9;
  const back = useLeaveForm({ name, serving, slots, portions, recipe, typed });
  const huge = tooMuch(kind === 'recipe' ? x : typed);
  const ready = !huge && !!name.trim() && slots.length > 0 && (kind === 'numbers' ? typed.kcal > 0 : recipe.some((r) => r.grams > 0));

  const add = (i: Ingredient) => { setRecipe([...recipe, { id: i.id, grams: i.piece?.grams ?? (i.id === 'oil' ? 10 : 100) }]); setQuery(''); };
  const save = async (eat: boolean) => {
    setBusy(true);
    try {
      const repo = await getRepo();
      const none = { kcal: null, protein: null, carbs: null, fat: null, price: null };
      const parts = recipe.filter((r) => r.grams > 0);
      const values = { name: name.trim(), serving: serving.trim() || '1 serving', slots, ...(kind === 'recipe' ? { ...none, portions, recipe: parts } : { ...typed, portions: 1, recipe: [] }) };
      const id = await repo.saveOwnFood(saved?.id ?? null, values);
      if (eat && slot) {
        const food = kind === 'recipe' ? { ...x, id } : { ...x, ...typed, id };
        await repo.addMeal({ ...asMeal({ ...food, name: values.name }, slot, 1), day });
      }
      bump('success');
      // Back to the day when it was eaten, so you see it there.
      if (eat && slot) router.dismissTo('/food'); else goBack();
    } catch { setFailed(true); setBusy(false); }
  };
  const remove = async () => {
    if (!saved || !await confirm(`Delete ${saved.name}?`, 'Meals you already logged stay as they are. It also leaves your meal plan.', 'Delete')) return;
    try { await (await getRepo()).deleteOwnFood(saved.id); goBack(); } catch { setFailed(true); }
  };

  return (
    <Screen onBack={back} title={saved ? 'Change your food' : 'Your own food'} footer={(
      <>
        {huge ? <Text tone="error" kind="small" center accessibilityLiveRegion="polite">One portion is more than one meal can have. Check the amounts, or make it more portions.</Text> : null}
        {failed ? <Text tone="error" kind="small" center accessibilityLiveRegion="assertive">This wasn’t saved. Try again.</Text> : null}
        <Button title={slot && !saved ? `Save and add to ${slotName(slot).toLowerCase()}` : 'Save'} disabled={!ready} busy={busy} onPress={() => void save(!saved)} />
        {slot && !saved ? <Button kind="text" title="Only save it" disabled={!ready || busy} onPress={() => void save(false)} /> : null}
      </>
    )}>
      <View style={{ gap: space.l }}>
        <Field label="What is it?" value={name} onChangeText={setName} maxLength={80} placeholder="Such as Mum’s rajma" />
        <Segments options={[{ value: 'recipe', label: 'Ingredients' }, { value: 'numbers', label: 'Numbers' }]} value={kind} onChange={setKind} />
      </View>

      {kind === 'recipe' ? (
        <>
          <Section title="What goes in">
            <Text tone="soft" style={{ marginBottom: space.m }}>Weigh it raw. Leave out salt, spices and water. The app works out the rest.</Text>
            {recipe.length ? (
              <Card style={{ paddingVertical: space.xs }}>
                {recipe.map((part, n) => {
                  const i = find(part.id);
                  if (!i) return null;
                  const { unit, grams } = unitOf(i);
                  return <Row key={part.id} title={i.name} last={n === recipe.length - 1} right={(
                    <View style={styles.part}>
                      <NumberField label={`${i.name}, ${unit}`} unit={unit} value={Math.round((part.grams / grams) * 100) / 100} max={20000} onChange={(value) => setRecipe(recipe.map((r) => (r.id === part.id ? { ...r, grams: Math.round(value * grams * 100) / 100 } : r)))} />
                      <IconButton icon="close" label={`Take out ${i.name}`} color={theme.soft} onPress={() => setRecipe(recipe.filter((r) => r.id !== part.id))} />
                    </View>
                  )} />;
                })}
              </Card>
            ) : null}
            <View style={{ marginTop: space.m, gap: space.s }}>
              <Field label="Search ingredients" hideLabel placeholder="Add an ingredient, such as aloo" value={query} onChangeText={setQuery} autoCorrect={false} />
              <View style={styles.found}>{matches.map((i) => <Button key={i.id} kind="quiet" small icon="plus" title={i.name} onPress={() => add(i)} />)}</View>
              {q && !matches.length ? <Text tone="soft">I don’t know “{query.trim()}” yet. Leave it out if it’s a small amount, or type what the label says under “Numbers”.</Text> : null}
            </View>
          </Section>
          <Section title="How many portions does it make?">
            <Card><Stepper label="portions" unit={portions === 1 ? 'portion' : 'portions'} value={portions} min={1} max={50} onChange={(n) => setPortions(Math.max(1, n))} /></Card>
          </Section>
          <Card style={{ marginTop: space.l }}>
            <Text kind="small" tone="soft">One portion</Text>
            <Text kind="figure">{amount(x.kcal)} kcal</Text>
            <Text tone="soft">{gramsOf(x)}{recipe.length ? `, about ₹${x.price}` : ''}</Text>
          </Card>
        </>
      ) : (
        <Section title="For one serving">
          <Card style={{ gap: space.l }}>
            <Field label="How much is one serving?" value={serving} onChangeText={setServing} maxLength={60} placeholder="Such as 1 bowl or 1 bar" />
            <Stepper label="kilocalories" unit="kcal" value={typed.kcal} step={25} max={5000} onChange={(kcal) => setTyped({ ...typed, kcal: Math.round(kcal) })} />
            <Stepper label="grams of protein" unit="g protein" value={typed.protein} max={300} onChange={(protein) => setTyped({ ...typed, protein })} />
            <Stepper label="grams of carbs" unit="g carbs" value={typed.carbs} step={5} max={500} onChange={(carbs) => setTyped({ ...typed, carbs })} />
            <Stepper label="grams of fat" unit="g fat" value={typed.fat} max={300} onChange={(fat) => setTyped({ ...typed, fat })} />
            <Stepper label="rupees" unit="rupees" value={typed.price} step={5} max={5000} onChange={(price) => setTyped({ ...typed, price: Math.round(price) })} />
            {Math.abs(sum - typed.kcal) > Math.max(60, typed.kcal * 0.25) ? <Text kind="small" tone="soft" accessibilityLiveRegion="polite">These grams make about {amount(Math.round(sum / 10) * 10)} kcal. Check the label if you’re not sure.</Text> : null}
          </Card>
          <Text kind="small" tone="soft" style={{ marginTop: space.s }}>I only recommend and shop for food when I know its ingredients.</Text>
        </Section>
      )}

      <Section title="When do you eat it?">
        <Choice multi columns={2} options={SLOTS} selected={slots} onToggle={(s) => setSlots(slots.includes(s) ? slots.filter((y) => y !== s) : [...slots, s])} />
      </Section>
      {saved ? <Button kind="danger" style={{ marginTop: space.xl }} title="Delete this food" onPress={() => void remove()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  part: { flexDirection: 'row', alignItems: 'center' },
  found: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
});
