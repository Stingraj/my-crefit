import { fitsDiet, type Food } from '@/content/foods';
import type { Meal, MealSlot, Profile, Weight } from '@/db/repo';

import { addDays, fromDay, type Day } from './dates';
import { STANDARD_BOOK, type Book, type BookFood } from './kitchen';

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
 * Rest energy: Mifflin-St Jeor. A normal day without training uses 1.4 times that. `trained` is the energy of the
 * training that was really done that day, so a day off gets less and a long run gets more.
 * Losing weight is only planned for grown-ups up to 70 without a health condition and with weight to spare,
 * and never below rest energy or what is commonly seen as the least for a day without a doctor.
 */
export function targetOf(profile: Profile, kg: number | null, today: Day, trained = 0): Target | null {
  const { height_cm: cm, birth_year: year } = profile;
  if (!cm || !kg || !year) return null;
  const age = Number(today.slice(0, 4)) - year;
  if (age < 13 || age > 100 || cm < 120 || kg < 25) return null;
  // Without a sex the middle of both formulas is used.
  const rest = 10 * kg + 6.25 * cm - 5 * age + (profile.sex === 'male' ? 5 : profile.sex === 'female' ? -161 : -78);
  const uses = rest * 1.4 + trained;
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
/** The most one meal can hold. The account's database refuses more, and nobody eats more. */
export const MEAL_LIMITS: Nutrients = { kcal: 20_000, protein: 2000, carbs: 5000, fat: 2000 };
const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat'] as const;
export const tooMuch = (x: Nutrients) => NUTRIENTS.some((key) => x[key] > MEAL_LIMITS[key]);
/** How many servings of a food still fit in one meal, up to 20, in halves. */
export const mostServings = (food: Nutrients) => Math.max(0.25, Math.min(20, ...NUTRIENTS.map((key) => (food[key] > 0 ? Math.floor((MEAL_LIMITS[key] / food[key]) * 2) / 2 : 20))));
export const mealsOn = (meals: readonly Meal[], day: Day) => meals.filter((m) => m.day === day);

/** A food as a meal entry, for a number of servings. */
export function asMeal(food: Food, meal: MealSlot, servings = 1) {
  return { meal, food_id: food.id, name: food.name, servings, kcal: Math.round(food.kcal * servings), protein: round1(food.protein * servings), carbs: round1(food.carbs * servings), fat: round1(food.fat * servings) };
}

/** The same meal with another amount. A food that changed since keeps the numbers it was logged with. */
export function rescale(meal: Meal, servings: number, food?: Food): Nutrients & { servings: number } {
  const same = food && (['kcal', 'protein', 'carbs', 'fat'] as const).every((key) => asMeal(food, meal.meal, meal.servings)[key] === meal[key]);
  const { kcal, protein, carbs, fat } = same ? asMeal(food, meal.meal, servings) : asMeal({ ...meal, id: '' } as unknown as Food, meal.meal, servings / meal.servings);
  return { servings, kcal, protein, carbs, fat };
}

/** Foods you logged most in the last weeks, with the amount you took last, for one tap. */
export function usualFoods(meals: readonly Meal[], count = 6): { id: string; servings: number }[] {
  const seen = new Map<string, { times: number; servings: number }>();
  for (const m of meals.slice(-60)) if (m.food_id) seen.set(m.food_id, { times: (seen.get(m.food_id)?.times ?? 0) + 1, servings: m.servings });
  return [...seen].sort((a, b) => b[1].times - a[1].times).slice(0, count).map(([id, { servings }]) => ({ id, servings }));
}

/** What you had the last time for this meal, when it isn't logged yet on `day`. Older than two weeks doesn't count. */
export function sameAsBefore(meals: readonly Meal[], slot: MealSlot, day: Day): { day: Day; meals: Meal[] } | null {
  const mine = meals.filter((m) => m.meal === slot);
  if (mine.some((m) => m.day === day)) return null;
  const last = mine.filter((m) => m.day < day && m.day >= addDays(day, -14)).reduce<Day | null>((best, m) => (!best || m.day > best ? m.day : best), null);
  return last ? { day: last, meals: mine.filter((m) => m.day === last) } : null;
}

/** Finds food by its name, what is in it, and Hindi names, with the words in any order. Best match first. */
export function searchFoods(book: Book, text: string): BookFood[] {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return [];
  return book.all.flatMap((food) => {
    const name = food.name.toLowerCase();
    const inside = food.recipe.map(({ id }) => { const x = book.find(id); return x ? `${x.name} ${x.also}`.toLowerCase() : ''; }).join(' ');
    let score = food.own ? 0.5 : 0;
    for (const word of words) {
      if (name.split(/[^\p{L}\p{N}]+/u).some((part) => part.startsWith(word))) score += 3;
      else if (name.includes(word)) score += 2;
      else if (inside.includes(word)) score += 1;
      else return [];
    }
    return [{ food, score }];
  }).sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length).map((x) => x.food);
}

/** The same small number for the same words, so the ideas stay the same all day and change tomorrow. */
function luck(text: string): number {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

export type MealIdea = { slot: MealSlot; food: BookFood; servings: number };
export type DayIdeas = { ideas: MealIdea[]; /** Rupees. */ price: number; total: Nutrients; /** What the ideas don't reach. */ note: string | null };
type You = Pick<Profile, 'diet' | 'food_budget_inr'>;
type Aim = Pick<Nutrients, 'kcal' | 'protein'>;

const PROTEIN: Record<Profile['diet'], string> = { vegan: 'Dal, soya, chana or peanuts', vegetarian: 'Dal, paneer, soya or curd', eggs: 'Eggs, dal, soya or curd', non_vegetarian: 'Eggs, chicken, fish or dal' };
/** Fine to log, but nothing to recommend. */
const TREATS = ['masala-chai', 'biscuits', 'samosa', 'vada-pav'];
/** Something to recommend for this meal. A drink or a piece of fruit alone is no breakfast. */
const suits = (x: Food, slot: MealSlot, diet: Profile['diet']) => fitsDiet(x, diet) && x.slots.includes(slot) && !TREATS.includes(x.id) && (slot !== 'breakfast' || (x.look !== 'drink' && x.kcal >= 140));

export const ideaPrice = (idea: Pick<MealIdea, 'food' | 'servings'>) => Math.round(idea.food.price * idea.servings);

/** Meals with their price and nutrients added up. */
export function dayOf(ideas: MealIdea[], note: string | null = null): DayIdeas {
  return { ideas, price: ideas.reduce((n, x) => n + ideaPrice(x), 0), total: addUp(ideas.map((x) => asMeal(x.food, x.slot, x.servings))), note };
}

/** What a day still has room for, after the meals that were logged. */
export function leftOver(profile: You, target: Aim | null, logged: readonly Meal[], book: Book): { kcal: number | null; protein: number | null; /** Rupees, or Infinity without a budget. */ budget: number } {
  const eaten = addUp(logged);
  const spent = logged.reduce((n, m) => n + (m.food_id ? book.food(m.food_id)?.price ?? 0 : 0) * m.servings, 0);
  return {
    kcal: target && target.kcal - eaten.kcal, protein: target && Math.max(0, Math.round(target.protein - eaten.protein)),
    budget: profile.food_budget_inr === null ? Infinity : Math.max(0, Math.round(profile.food_budget_inr - spent)),
  };
}

/** Lower is better: close to the energy, enough protein, and a bit of luck for variety. */
const scoreOf = (kcal: number, protein: number, aim: Aim, chance: number) =>
  Math.abs(kcal - aim.kcal) / aim.kcal + (Math.max(0, aim.protein - protein) / aim.protein) * 1.3 + (kcal > aim.kcal * 1.15 ? 10 : 0) - chance * 0.35;

/** Usual portions first, then bigger main meals for people who need more. */
const PORTIONS: Record<MealSlot, number>[] = [
  { breakfast: 1, lunch: 1, dinner: 1, snack: 1 }, { breakfast: 1, lunch: 1.5, dinner: 1, snack: 1 }, { breakfast: 1, lunch: 1.5, dinner: 1.5, snack: 1 },
  { breakfast: 1.5, lunch: 1.5, dinner: 1.5, snack: 1 }, { breakfast: 1.5, lunch: 2, dinner: 2, snack: 1 }, { breakfast: 2, lunch: 2, dinner: 2, snack: 1 },
];

/** What the ideas don't reach, in words. */
function shortfall(day: DayIdeas, aim: Aim, target: Aim | null, diet: Profile['diet']): string | null {
  const short = target ? Math.round(aim.protein - day.total.protein) : 0;
  return target && day.total.kcal < aim.kcal * 0.85 ? 'That’s less than your energy target, so add a snack or take a bit more.'
    : short > 10 ? `These are about ${short} g short on protein. ${PROTEIN[diet]} on the side would help.` : null;
}

/** What gives a dish most of its protein, apart from grains. Two of the same in one day gets boring. */
function heartOf(food: Food, book: Book): string | null {
  let best: string | null = null, most = 3;
  for (const { id, grams } of food.recipe) {
    const x = book.find(id);
    if (!x || x.aisle === 'grains' || x.aisle === 'vegetables') continue;
    const protein = (x.protein * grams) / 100;
    if (protein > most) { best = id.replace(/^(kala-chana|roasted-chana|besan|sattu)$/, 'chole'); most = protein; }
  }
  return best;
}

export type IdeaOptions = {
  /** Foods to leave out. */
  avoid?: ReadonlySet<string>;
  /** Ingredients that are at home or will be bought anyway. Ideas that open few other packs come first. */
  basket?: ReadonlySet<string>;
};

/**
 * Ideas for the meals you haven't logged yet. They fit your diet, what is left of your energy target,
 * and what is left of your food budget. `turn` gives another set when you ask for more.
 */
export function mealIdeas(profile: You, target: Aim | null, day: Day, turn = 0, logged: readonly Meal[] = [], book: Book = STANDARD_BOOK, { avoid, basket }: IdeaOptions = {}): DayIdeas {
  const none = (note: string): DayIdeas => dayOf([], note);
  const free = (['lunch', 'dinner', 'breakfast', 'snack'] as MealSlot[]).filter((slot) => !logged.some((m) => m.meal === slot));
  const left = leftOver(profile, target, logged, book);
  const budget = left.budget;
  const aim = left.kcal !== null ? { kcal: left.kcal, protein: Math.max(1, left.protein!) } : { kcal: 475 * free.length, protein: 16 * free.length };
  if (logged.length && target && aim.kcal < 150) return none('You’ve reached your energy for today. If you’re still hungry, eat something small.');
  if (!free.length) return none('You’ve logged all your meals for today.');
  const money = Number.isFinite(budget) ? Math.max(60, budget) : 300;
  const fits = (x: Food) => !logged.length || !target || x.kcal <= aim.kcal * 1.15;
  const newPacks = (x: Food) => (basket ? x.recipe.reduce((n, r) => n + (basket.has(r.id) ? 0 : book.find(r.id)?.price ?? 0), 0) : 0);
  const pool = (slot: MealSlot) => book.dishes.filter((x) => suits(x, slot, profile.diet) && x.price <= budget && fits(x) && !avoid?.has(x.id))
    .map((food) => ({ food, luck: luck(`${day}/${turn}/${slot}/${food.id}`) - Math.min(1.5, newPacks(food) / money) * 1.6 }))
    // Protein for the money comes first when money is tight.
    .sort((a, b) => (b.luck + b.food.protein / 40 - b.food.price / money) - (a.luck + a.food.protein / 40 - a.food.price / money))
    .slice(0, 9)
    .map(({ food, luck: chance }) => ({ food, chance, heart: heartOf(food, book) }));
  const every = free.map((slot) => ({ slot, foods: pool(slot) }));
  const order = logged.length ? every.filter((x) => x.foods.length) : every;
  // A little energy left is one snack, not three tiny meals.
  const most = logged.length && target ? Math.max(1, Math.min(order.length, Math.round(aim.kcal / 300))) : order.length;

  // With very little money it is better to have two real meals than four that don't fit.
  for (let count = most; count > 0; count--) {
    const slots = order.slice(0, count);
    if (slots.some((x) => !x.foods.length)) continue;
    // Portions that are far too small or too big on average aren't worth trying.
    const usual = (pattern: Record<MealSlot, number>) => slots.reduce((n, { slot, foods }) => n + (foods.reduce((k, x) => k + x.food.kcal, 0) / foods.length) * pattern[slot], 0) / aim.kcal;
    const nearest = [...PORTIONS].sort((a, b) => Math.abs(usual(a) - 1) - Math.abs(usual(b) - 1));
    let score = Infinity, chosen: MealIdea[] = [];
    const at: number[] = [];
    for (const pattern of [PORTIONS[0]!, ...nearest.filter((x) => x !== PORTIONS[0]).slice(0, 2)]) {
      const walk = (i: number, price: number, kcal: number, protein: number, chance: number) => {
        if (price > budget) return;
        if (i === count) {
          const now = scoreOf(kcal, protein, aim, chance / count) + (price / money) * 0.15;
          if (now < score) { score = now; chosen = slots.map(({ slot, foods }, n) => ({ slot, food: foods[at[n]!]!.food, servings: pattern[slot] })); }
          return;
        }
        const { slot, foods } = slots[i]!;
        const n = pattern[slot];
        for (let k = 0; k < foods.length; k++) {
          const x = foods[k]!;
          let same = 0, twice = false;
          for (let j = 0; j < i; j++) { const y = slots[j]!.foods[at[j]!]!; if (y.food.id === x.food.id) twice = true; else if (x.heart && y.heart === x.heart) same++; }
          if (twice) continue;
          at[i] = k;
          walk(i + 1, price + Math.round(x.food.price * n), kcal + x.food.kcal * n, protein + x.food.protein * n, chance + x.chance - same * 1.5);
        }
      };
      walk(0, 0, 0, 0, 0);
    }
    if (!chosen.length) continue;
    const ideas = dayOf(SLOTS.flatMap(({ value }) => chosen.filter((x) => x.slot === value)));
    return { ...ideas, note: count < most ? `₹${budget} doesn’t cover ${most === 4 ? 'four' : most} meals from my list, so I left some out.` : shortfall(ideas, aim, target, profile.diet) };
  }
  return none(logged.length ? 'I have nothing in my list that fits what is left of your energy and budget today.' : `I found nothing in my list for ₹${budget} a day. Roasted chana, peanuts and bananas give the most for little money.`);
}

/** Another idea for one meal. The other meals stay, and nothing in `tried` comes back. */
export function swapIdea(now: DayIdeas, slot: MealSlot, tried: readonly string[], profile: You, target: Aim | null, day: Day, logged: readonly Meal[] = [], book: Book = STANDARD_BOOK): DayIdeas {
  const others = now.ideas.filter((x) => x.slot !== slot);
  const rest = dayOf(others);
  const left = leftOver(profile, target, logged, book);
  const meals = now.ideas.length || 1;
  const aim = left.kcal !== null ? { kcal: Math.max(150, left.kcal), protein: Math.max(1, left.protein!) } : { kcal: 475 * meals, protein: 16 * meals };
  const most = Math.max(aim.kcal * 1.15, now.total.kcal);
  let best: { idea: MealIdea; score: number } | null = null;
  for (const food of book.dishes) {
    if (!suits(food, slot, profile.diet) || tried.includes(food.id) || now.ideas.some((x) => x.food.id === food.id)) continue;
    for (const servings of new Set(PORTIONS.map((p) => p[slot]))) {
      const idea = { slot, food, servings };
      const kcal = rest.total.kcal + food.kcal * servings;
      if (rest.price + ideaPrice(idea) > left.budget || kcal > most) continue;
      // Bigger portions only when the usual one is clearly too little.
      // What was turned down never comes back, so this can go by what is still needed. Chance only settles a close call.
      const score = scoreOf(kcal, rest.total.protein + food.protein * servings, aim, luck(`${day}/swap/${slot}/${food.id}`) * 0.1) + (servings - 1) * 0.05;
      if (!best || score < best.score) best = { idea, score };
    }
  }
  const found = best as { idea: MealIdea; score: number } | null;
  if (!found) return { ...now, note: 'I have nothing else in my list that fits here.' };
  const next = dayOf(SLOTS.flatMap(({ value }) => (value === slot ? [found.idea] : others.filter((x) => x.slot === value))));
  return { ...next, note: shortfall(next, aim, target, profile.diet) };
}

/** Why this meal, in one line with numbers of today. */
export function whyIdea(idea: MealIdea, target: Aim | null): string {
  const price = ideaPrice(idea);
  const protein = Math.round(idea.food.protein * idea.servings), kcal = Math.round(idea.food.kcal * idea.servings);
  const much = target ? `${protein} of the ${target.protein} g protein you need` : `${protein} g protein`;
  if (protein >= 15 && protein >= price * 0.8) return `A lot of protein for the money: ${much}, for ₹${price}.`;
  if (protein >= 10) return `${much[0]!.toUpperCase()}${much.slice(1)}, for ₹${price}.`;
  return `${kcal <= 200 ? 'Something light' : 'Energy for your day'}: ${kcal} kcal for ₹${price}.`;
}

/** Food around a workout: quick energy before, protein after. */
export function trainingFood(profile: Pick<Profile, 'diet'>, day: Day, kind: 'before' | 'after', count = 3, book: Book = STANDARD_BOOK): Food[] {
  return book.all.filter((x) => x.good === kind && fitsDiet(x, profile.diet) && (kind === 'after' ? x.kcal <= 480 : x.kcal <= 300))
    .map((food) => ({ food, luck: luck(`${day}/${kind}/${food.id}`) })).sort((a, b) => a.luck - b.luck).slice(0, count).map((x) => x.food);
}

/** Days until the wake-up day differ by the month, so this keeps the label short: "12 Mar". */
export const shortDay = (day: Day) => fromDay(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
