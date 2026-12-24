import { fitsDiet, FOOD_BY_ID, FOODS, type Food } from '@/content/foods';
import type { Meal, MealSlot, Profile, Weight } from '@/db/repo';

import { fromDay, type Day } from './dates';

export const SLOTS: { value: MealSlot; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' }, { value: 'lunch', label: 'Lunch' }, { value: 'snack', label: 'Snack' }, { value: 'dinner', label: 'Dinner' },
];
export const FOOD_GOALS: { value: Profile['food_goal']; label: string; detail: string }[] = [
  { value: 'lose', label: 'Lose weight slowly', detail: '15% less than you use' },
  { value: 'maintain', label: 'Stay where I am', detail: 'As much as you use' },
  { value: 'gain', label: 'Gain muscle', detail: '10% more than you use' },
];

export type Nutrients = { kcal: number; protein: number; carbs: number; fat: number };
export type Target = Nutrients & { /** Energy the body needs at rest. */ rest: number; age: number; /** Set when the goal had to change to stay safe. */ note: string | null };

/** The meal that fits the time of day. */
export function slotAt(hour: number): MealSlot {
  return hour < 11 ? 'breakfast' : hour < 15 ? 'lunch' : hour < 19 ? 'snack' : 'dinner';
}

export const latestWeight = (weights: readonly Weight[]) => weights.at(-1)?.kg ?? null;

/** What is still missing for a calorie target. */
export function missingForTarget(profile: Profile, kg: number | null): string[] {
  return [!profile.height_cm && 'height', !kg && 'weight', !profile.birth_year && 'year of birth'].filter((x): x is string => !!x);
}

/**
 * Energy and nutrients for one day, or null while something is missing.
 * Rest energy: Mifflin-St Jeor. Activity: from the training days you planned.
 * Losing weight is only planned for grown-ups up to 70 without a health condition and with weight to spare,
 * and never below rest energy or what is commonly seen as the least for a day without a doctor.
 */
export function targetOf(profile: Profile, kg: number | null, today: Day): Target | null {
  const { height_cm: cm, birth_year: year } = profile;
  if (!cm || !kg || !year) return null;
  const age = Number(today.slice(0, 4)) - year;
  if (age < 13 || age > 100 || cm < 120 || kg < 25) return null;
  // Without a sex the middle of both formulas is used.
  const rest = 10 * kg + 6.25 * cm - 5 * age + (profile.sex === 'male' ? 5 : profile.sex === 'female' ? -161 : -78);
  const uses = rest * (1.3 + 0.04 * Math.min(7, profile.days_per_week));
  const healthy = kg / (cm / 100) ** 2;
  let note: string | null = null;
  let goal = profile.food_goal;
  if (goal === 'lose' && age < 18) { goal = 'maintain'; note = 'You’re still growing, so I don’t plan weight loss before 18. This target keeps you where you are.'; }
  else if (goal === 'lose' && profile.medical_flag) { goal = 'maintain'; note = 'With a health condition I don’t plan weight loss. Ask your doctor what is right for you. This target keeps you where you are.'; }
  else if (goal === 'lose' && age >= 70) { goal = 'maintain'; note = 'From 70 on, losing weight also costs muscle you need, so I don’t plan it. Ask your doctor first. This target keeps you where you are.'; }
  else if (goal === 'lose' && healthy < 20) { goal = 'maintain'; note = 'Your weight is already low for your height, so this target keeps you where you are.'; }
  let kcal = uses * (goal === 'lose' ? 0.85 : goal === 'gain' ? 1.1 : 1);
  if (kcal < rest) { kcal = rest; note = 'I don’t go below what your body needs at rest.'; }
  const least = Math.min(uses, profile.sex === 'female' ? 1200 : 1500);
  if (goal === 'lose' && kcal < least) { kcal = least; note = 'Eating less than this isn’t safe without a doctor, so losing weight goes slower.'; }
  if (kcal < 1200) note = 'This estimate is low because of your height, weight and age. Ask a doctor or dietitian whether it’s enough for you.';
  kcal = Math.round(kcal / 10) * 10;
  // Protein by body weight, but not for weight above a healthy range. Less with a health condition, until a doctor says otherwise.
  const protein = Math.round(Math.min(kg, 25 * (cm / 100) ** 2) * (profile.medical_flag ? 0.9 : 1.6));
  const fat = Math.round((kcal * 0.28) / 9);
  return { kcal, protein, fat, carbs: Math.round((kcal - protein * 4 - fat * 9) / 4), rest: Math.round(rest), age, note };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
export function addUp(meals: readonly Nutrients[]): Nutrients {
  return meals.reduce<Nutrients>((sum, m) => ({ kcal: sum.kcal + m.kcal, protein: round1(sum.protein + m.protein), carbs: round1(sum.carbs + m.carbs), fat: round1(sum.fat + m.fat) }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}
export const mealsOn = (meals: readonly Meal[], day: Day) => meals.filter((m) => m.day === day);

/** A food as a meal entry, for a number of servings. */
export function asMeal(food: Food, meal: MealSlot, servings = 1) {
  return { meal, food_id: food.id, name: food.name, servings, kcal: Math.round(food.kcal * servings), protein: round1(food.protein * servings), carbs: round1(food.carbs * servings), fat: round1(food.fat * servings) };
}

/** Foods you logged most in the last weeks, for one tap. */
export function usualFoods(meals: readonly Meal[], count = 6): string[] {
  const seen = new Map<string, number>();
  for (const m of meals.slice(-60)) if (m.food_id) seen.set(m.food_id, (seen.get(m.food_id) ?? 0) + 1);
  return [...seen].sort((a, b) => b[1] - a[1]).slice(0, count).map(([id]) => id);
}

/** The same small number for the same words, so the ideas stay the same all day and change tomorrow. */
function luck(text: string): number {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

export type MealIdea = { slot: MealSlot; food: Food };
export type DayIdeas = { ideas: MealIdea[]; price: number; total: Nutrients; /** What the ideas don't reach. */ note: string | null };

const PROTEIN: Record<Profile['diet'], string> = { vegan: 'Dal, soya, chana or peanuts', vegetarian: 'Dal, paneer, soya or curd', eggs: 'Eggs, dal, soya or curd', non_vegetarian: 'Eggs, chicken, fish or dal' };

/**
 * Ideas for the meals you haven't logged yet. They fit your diet, what is left of your energy target,
 * and what is left of your food budget. `turn` gives another set when you ask for more.
 */
export function mealIdeas(profile: Pick<Profile, 'diet' | 'food_budget_inr'>, target: Pick<Nutrients, 'kcal' | 'protein'> | null, day: Day, turn = 0, logged: readonly Meal[] = []): DayIdeas {
  const none = (note: string): DayIdeas => ({ ideas: [], price: 0, total: addUp([]), note });
  const free = (['lunch', 'dinner', 'breakfast', 'snack'] as MealSlot[]).filter((slot) => !logged.some((m) => m.meal === slot));
  const eaten = addUp(logged);
  const spent = logged.reduce((n, m) => n + (m.food_id ? FOOD_BY_ID.get(m.food_id)?.price ?? 0 : 0) * m.servings, 0);
  const budget = profile.food_budget_inr === null ? Infinity : Math.max(0, Math.round(profile.food_budget_inr - spent));
  const aim = target ? { kcal: target.kcal - eaten.kcal, protein: Math.max(1, target.protein - eaten.protein) } : { kcal: 475 * free.length, protein: 16 * free.length };
  if (logged.length && target && aim.kcal < 150) return none('You’ve reached your energy for today. If you’re still hungry, eat something small.');
  if (!free.length) return none('You’ve logged all your meals for today.');
  const fits = (x: Food) => !logged.length || !target || x.kcal <= aim.kcal * 1.15;
  const pool = (slot: MealSlot) => FOODS.filter((x) => fitsDiet(x, profile.diet) && x.slots.includes(slot) && x.price <= budget && fits(x) && !['masala-chai', 'biscuits', 'samosa', 'vada-pav'].includes(x.id))
    .map((food) => ({ food, luck: luck(`${day}/${turn}/${slot}/${food.id}`) }))
    // Protein for the money comes first when money is tight.
    .sort((a, b) => (b.luck + b.food.protein / 40 - b.food.price / Math.max(60, budget)) - (a.luck + a.food.protein / 40 - a.food.price / Math.max(60, budget)))
    .slice(0, 10);
  const order = logged.length ? free.filter((slot) => pool(slot).length) : free;
  const pools = order.map(pool);
  // A little energy left is one snack, not three tiny meals.
  const most = logged.length && target ? Math.max(1, Math.min(order.length, Math.round(aim.kcal / 300))) : order.length;

  // With very little money it is better to have two real meals than four that don't fit.
  for (let count = most; count > 0; count--) {
    let best: { foods: Food[]; score: number } | null = null;
    const walk = (i: number, foods: Food[], price: number, kcal: number, protein: number, chance: number) => {
      if (price > budget) return;
      if (i === count) {
        const score = Math.abs(kcal - aim.kcal) / aim.kcal + (Math.max(0, aim.protein - protein) / aim.protein) * 1.3 - (chance / count) * 0.35;
        if (!best || score < best.score) best = { foods, score };
        return;
      }
      for (const x of pools[i]!) if (!foods.includes(x.food)) walk(i + 1, [...foods, x.food], price + x.food.price, kcal + x.food.kcal, protein + x.food.protein, chance + x.luck);
    };
    walk(0, [], 0, 0, 0, 0);
    const found = best as { foods: Food[]; score: number } | null;
    if (!found) continue;
    const ideas = SLOTS.flatMap(({ value }) => { const i = order.indexOf(value); return i >= 0 && i < count ? [{ slot: value, food: found.foods[i]! }] : []; });
    const total = addUp(found.foods);
    const price = found.foods.reduce((n, x) => n + x.price, 0);
    const short = target ? Math.round(aim.protein - total.protein) : 0;
    const note = count < most ? `₹${budget} doesn’t cover ${most === 4 ? 'four' : most} meals from my list, so I left some out.`
      : target && total.kcal < aim.kcal * 0.85 ? 'That’s less than your energy target, so take bigger portions or add a snack.'
      : short > 10 ? `These are about ${short} g short on protein. ${PROTEIN[profile.diet]} on the side would help.` : null;
    return { ideas, price, total, note };
  }
  return none(logged.length ? 'I have nothing in my list that fits what is left of your energy and budget today.' : `I found nothing in my list for ₹${budget} a day. Roasted chana, peanuts and bananas give the most for little money.`);
}

/** Food around a workout: quick energy before, protein after. */
export function trainingFood(profile: Pick<Profile, 'diet'>, day: Day, kind: 'before' | 'after', count = 3): Food[] {
  return FOODS.filter((x) => x.good === kind && fitsDiet(x, profile.diet) && (kind === 'after' ? x.kcal <= 480 : x.kcal <= 300))
    .map((food) => ({ food, luck: luck(`${day}/${kind}/${food.id}`) })).sort((a, b) => a.luck - b.luck).slice(0, count).map((x) => x.food);
}

/** Days until the wake-up day differ by the month, so this keeps the label short: "12 Mar". */
export const shortDay = (day: Day) => fromDay(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
