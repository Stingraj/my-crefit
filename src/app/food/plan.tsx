import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { amount, FoodFacts, sayServings, slotName } from '@/components/food';
import { FoodIcon } from '@/components/FoodIcon';
import { DIETS, labelOf } from '@/components/questions';
import { Waiting } from '@/components/State';
import { fitsDiet } from '@/content/foods';
import { getRepo, type PlannedMeal } from '@/db';
import { Sheet } from '@/design/Sheet';
import { space } from '@/design/tokens';
import { bump } from '@/design/touch';
import { Button, Card, Chip, Chips, Field, goBack, Row, Screen, Section, Segments, Stepper, Text } from '@/design/ui';
import { addDays, fromDay } from '@/domain/dates';
import { dayTarget } from '@/domain/energy';
import { asMeal, ideaPrice, mealsOn, searchFoods, swapIdea } from '@/domain/food';
import { bookOf } from '@/domain/kitchen';
import { planDays, planMeals, plannedDay, shoppingList, upcoming } from '@/domain/shopping';
import type { History } from '@/domain/today';
import { confirm } from '@/lib/confirm';
import { useHistory } from '@/lib/history';

export default function PlanScreen() {
  const { data: history, error, retry } = useHistory();
  if (!history) return <Waiting error={error} retry={retry} />;
  return <Plan history={history} />;
}

function Plan({ history }: { history: History }) {
  const { profile, today, kitchen } = history;
  const book = bookOf(kitchen);
  const plan = upcoming(history);
  const planned = planDays(plan);
  const target = dayTarget(history, today);
  const logged = mealsOn(history.meals, today);
  const [making, setMaking] = useState(false);
  const [days, setDays] = useState(3);
  const [from, setFrom] = useState<'today' | 'tomorrow'>(logged.length ? 'tomorrow' : 'today');
  const [turn, setTurn] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [tried, setTried] = useState<Record<string, string[]>>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const act = async (work: (repo: Awaited<ReturnType<typeof getRepo>>) => Promise<void>) => { try { await work(await getRepo()); setFailed(false); bump('success'); return true; } catch { setFailed(true); return false; } };
  const make = async () => {
    setBusy(true);
    await new Promise((done) => setTimeout(done, 50)); // Lets the button show that it is working.
    const first = from === 'today' ? today : addDays(today, 1);
    const atHome = kitchen.marks.filter((m) => m.state === 'have').map((m) => m.ingredient_id);
    const next = planMeals(profile, (day) => dayTarget(history, day), first, days, book, turn, atHome, from === 'today' ? logged : [], plan);
    setBusy(false);
    if (!next.length) { setNote(profile.food_budget_inr ? `I found no meals for ₹${profile.food_budget_inr} a day. Try a bigger budget.` : 'I found no meals that fit.'); return; }
    if (await act((r) => r.replacePlan(next))) { setTurn(turn + 1); setMaking(false); setNote(null); setTried({}); }
  };
  const clear = async () => { if (await confirm('Delete this plan?', 'The shopping list goes with it. What you ate and your prices stay.', 'Delete')) await act((r) => r.replacePlan([])); };
  const list = shoppingList(plan, book, kitchen.marks, profile.food_budget_inr, planned.length);
  const failure = failed ? <Text tone="error" kind="small" center accessibilityLiveRegion="assertive">This wasn’t saved. Try again.</Text> : null;

  if (!plan.length || making) return (
    <Screen onBack={making ? () => setMaking(false) : goBack} title={making ? 'A new plan' : 'Plan my meals'} footer={<>{failure}<Button title="Make my plan" busy={busy} onPress={() => void make()} /></>}>
      <Text tone="soft">I pick breakfast, lunch, a snack and dinner for each day. They fit your diet ({labelOf(DIETS, profile.diet).toLowerCase()}){target ? ', your energy target' : ''}{profile.food_budget_inr ? ` and ₹${profile.food_budget_inr} a day` : ''}, and they share ingredients, so less is left over.</Text>
      <Section title="How many days?"><Chips>{[1, 2, 3, 4, 5, 6, 7].map((n) => <Chip key={n} label={n === 1 ? '1 day' : `${n} days`} on={n === days} onPress={() => setDays(n)} />)}</Chips></Section>
      <Section title="Start"><Segments options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} value={from} onChange={setFrom} /></Section>
      {making ? <Text tone="soft" style={{ marginTop: space.xl }}>This takes the place of your current plan. What you marked as being at home stays marked.</Text> : null}
      {note ? <Text style={{ marginTop: space.xl }} accessibilityLiveRegion="polite">{note}</Text> : null}
    </Screen>
  );

  const open = plan.find((m) => m.id === openId) ?? null;
  const swap = (row: PlannedMeal) => {
    const now = plannedDay(plan, row.day, book);
    const seen = [...(tried[row.id] ?? []), row.food_id];
    const eaten = row.day === today ? logged.filter((m) => !plan.some((x) => x.day === today && x.meal === m.meal)) : [];
    const next = swapIdea(now, row.meal, seen, profile, dayTarget(history, row.day), row.day, eaten, book);
    const found = next.ideas.find((x) => x.slot === row.meal)!;
    if (found.food.id === row.food_id) { setNote(next.note); setTried({ ...tried, [row.id]: [] }); return; }
    setNote(null);
    setTried({ ...tried, [row.id]: seen });
    void act((r) => r.updatePlanned(row.id, { food_id: found.food.id, servings: found.servings }));
  };

  return (
    <>
      <Screen onBack={goBack} title="My meal plan" footer={<>{failure}<Button icon="basket" title={`Shopping list, ₹${amount(list.pay)}`} onPress={() => router.push('/food/list')} /></>}>
        <Text tone="soft">Tap a meal to change it. The shopping list follows.</Text>
        {planned.map((day) => {
          const { ideas, price, total } = plannedDay(plan, day, book);
          const over = profile.food_budget_inr !== null && price > profile.food_budget_inr;
          return (
            <Section key={day} title={sayPlanDay(day, today)}>
              <Text kind="small" tone={over ? 'error' : 'soft'} style={{ marginBottom: space.s }}>{amount(total.kcal)} kcal, {Math.round(total.protein)} g protein, uses ₹{price} of food{over ? `. That’s ₹${price - profile.food_budget_inr!} over your budget.` : ''}</Text>
              <Card style={{ paddingVertical: space.xs }}>
                {ideas.map((idea, n) => {
                  const row = plan.find((m) => m.day === day && m.meal === idea.slot)!;
                  const x = asMeal(idea.food, idea.slot, idea.servings);
                  return <Row key={row.id} left={<FoodIcon look={idea.food.look} size={48} />} title={idea.food.name} detail={`${slotName(idea.slot)}, ${sayServings(idea.servings)}${amount(x.kcal)} kcal, ₹${ideaPrice(idea)}`} last={n === ideas.length - 1} onPress={() => { setNote(null); setOpenId(row.id); }} />;
                })}
              </Card>
            </Section>
          );
        })}
        <View style={{ marginTop: space.xl, gap: space.s }}>
          <Button kind="quiet" icon="refresh" title="Make a new plan" onPress={() => { setDays(Math.min(7, Math.max(1, planned.length))); setMaking(true); }} />
          <Button kind="danger" title="Delete this plan" onPress={() => void clear()} />
        </View>
      </Screen>
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open ? `${sayPlanDay(open.day, today)}, ${slotName(open.meal).toLowerCase()}` : ''}>
        {open ? <Change key={`${open.id}${open.food_id}`} row={open} history={history} note={note} onSwap={() => swap(open)} act={act} onClose={() => setOpenId(null)} /> : null}
      </Sheet>
    </>
  );
}

const sayPlanDay = (day: string, today: string) => (day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : fromDay(day).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }));

/** One planned meal: another amount, another idea, or your own choice. */
function Change({ row, history, note, onSwap, act, onClose }: { row: PlannedMeal; history: History; note: string | null; onSwap: () => void; act: (work: (repo: Awaited<ReturnType<typeof getRepo>>) => Promise<void>) => Promise<boolean>; onClose: () => void }) {
  const book = bookOf(history.kitchen);
  const food = book.food(row.food_id);
  const [servings, setServings] = useState(row.servings);
  const [choosing, setChoosing] = useState(false);
  const [query, setQuery] = useState('');
  if (choosing) {
    // Only food with known ingredients can be on a shopping list.
    const foods = (query.trim() ? searchFoods(book, query).filter((f) => f.recipe.length) : book.dishes.filter((f) => f.slots.includes(row.meal))).filter((f) => fitsDiet(f, history.profile.diet)).slice(0, 25);
    return (
      <View style={{ gap: space.m }}>
        <Field label="Search meals" hideLabel placeholder="Search, such as dal or paneer" value={query} onChangeText={setQuery} autoCorrect={false} />
        <View>{foods.map((f, n) => <Row key={f.id} left={<FoodIcon look={f.look} size={44} />} title={f.name} detail={`${amount(f.kcal)} kcal, ${Math.round(f.protein)} g protein, ₹${f.price}`} last={n === foods.length - 1} onPress={() => { void act((r) => r.updatePlanned(row.id, { food_id: f.id, servings: 1 })); setChoosing(false); }} />)}</View>
        {foods.length ? null : <Text tone="soft">I found nothing with that name that fits your diet.</Text>}
        <Button kind="text" title="Back" onPress={() => setChoosing(false)} />
      </View>
    );
  }
  return (
    <View style={styles.sheet}>
      {food ? <><Text kind="heading">{food.name}</Text><FoodFacts food={food} servings={servings} /></> : null}
      <Stepper label="servings" unit={servings === 1 ? 'serving' : 'servings'} value={servings} step={0.5} min={0.5} max={20} onChange={setServings} />
      {note ? <Text kind="small" tone="soft" accessibilityLiveRegion="polite">{note}</Text> : null}
      {servings === row.servings ? <Button icon="swap" title="Another idea" onPress={onSwap} /> : <Button title="Save" onPress={() => { void act((r) => r.updatePlanned(row.id, { servings })).then((fine) => { if (fine) onClose(); }); }} />}
      <Button kind="quiet" icon="search" title="Choose it myself" onPress={() => setChoosing(true)} />
      <Button kind="danger" title="Take it off the plan" onPress={() => { void act((r) => r.deletePlanned(row.id)); onClose(); }} />
    </View>
  );
}

const styles = StyleSheet.create({ sheet: { gap: space.l } });
