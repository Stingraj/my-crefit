import { packGrams, type Food } from '@/content/foods';
import { AISLES, type Aisle } from '@/content/ingredients';
import type { Meal, PlannedMeal, Profile, ShoppingMark } from '@/db/repo';

import { addDays, type Day } from './dates';
import { dayTarget, type DayTarget } from './energy';
import { addUp, dayOf, leftOver, mealIdeas, mealsOn, SLOTS, type DayIdeas, type Nutrients } from './food';
import { bookOf, sayPack, type Book } from './kitchen';
import type { History } from './today';

/** Bought ready to eat, or in packs that cost more than a week of food. Nobody plans these for a week. */
const NOT_PLANNED = ['whey'];

type Planned = Omit<PlannedMeal, 'id'>;
type TargetOn = (day: Day) => Pick<Nutrients, 'kcal' | 'protein'> | null;

function onePlan(profile: Pick<Profile, 'diet' | 'food_budget_inr'>, targetOn: TargetOn, from: Day, days: number, book: Book, turn: number, atHome: readonly string[], logged: readonly Meal[]): Planned[] {
  const meals: Planned[] = [];
  const basket = new Set(atHome);
  for (let n = 0; n < days; n++) {
    const day = addDays(from, n);
    // Leftover packs are good, the same plate three days in a row isn't.
    const lately = addDays(day, -2);
    const often = (id: string) => meals.filter((m) => m.food_id === id).length >= 2;
    const avoid = new Set([...NOT_PLANNED, ...meals.filter((m) => m.day >= lately || often(m.food_id)).map((m) => m.food_id)]);
    for (const { slot, food, servings } of mealIdeas(profile, targetOn(day), day, turn, n ? [] : logged, book, { avoid, basket }).ideas) {
      meals.push({ day, meal: slot, food_id: food.id, servings });
      for (const part of food.recipe) basket.add(part.id);
    }
  }
  return meals;
}

/** How far the plan stays below the energy and protein of its days, as a share: 0 is enough of both. */
function missing(plan: readonly Planned[], targetOn: TargetOn, logged: readonly Meal[], from: Day, book: Book): number {
  const days = planDays(plan);
  return days.reduce((n, day) => {
    const target = targetOn(day);
    if (!target) return n;
    const { total } = plannedDay(plan, day, book);
    const eaten = addUp(day === from ? logged : []);
    return n + Math.max(0, 1 - (total.kcal + eaten.kcal) / target.kcal) + Math.max(0, 1 - (total.protein + eaten.protein) / target.protein);
  }, 0) / Math.max(1, days.length);
}

/**
 * Meals for some days. They fit the diet, the energy and the budget of each day, and share ingredients so fewer packs are left over.
 * A few plans are made, and the one with the smallest bill in the shop wins, unless it gives you less to eat.
 * `atHome` are ingredients that don't have to be bought, `logged` is what was eaten on the first day. `now` is the plan you want to be rid of.
 */
export function planMeals(profile: Pick<Profile, 'diet' | 'food_budget_inr'>, targetOn: TargetOn, from: Day, days: number, book: Book, turn = 0, atHome: readonly string[] = [], logged: readonly Meal[] = [], now: readonly Planned[] = []): Planned[] {
  const tries = Math.min(6, Math.max(3, Math.ceil(15 / days)));
  const have = atHome.map((ingredient_id) => ({ ingredient_id, state: 'have' as const }));
  const plans = Array.from({ length: tries }, (_, k) => onePlan(profile, targetOn, from, days, book, turn * tries + k, atHome, logged));
  const plates = (plan: readonly Planned[]) => plan.map((m) => m.food_id).sort().join();
  const others = plans.filter((x) => plates(x) !== plates(now));
  const most = Math.max(...plans.map((x) => x.length));
  const cost = (plan: Planned[]) => shoppingList(plan, book, have, null, days).pay * (1 + missing(plan, targetOn, logged, from, book) * 4);
  const enough = (others.length ? others : plans).filter((x) => x.length === most);
  return (enough.length ? enough : plans).map((plan) => ({ plan, cost: cost(plan) })).reduce((a, b) => (b.cost < a.cost ? b : a)).plan;
}

export type ShoppingLine = {
  id: string; name: string; aisle: Aisle;
  /** Grams the meals need, without peel or bones. */
  need: number;
  packs: number; /** In words, such as "500 g" or "6 eggs". */ amount: string;
  /** Rupees for whole packs. */
  price: number; /** The user's own price. */ mine: boolean; state: ShoppingMark['state'] | null;
};
export type ShoppingList = {
  lines: ShoppingLine[];
  /** Rupees to pay in the shop: whole packs of everything you don't have at home. */
  pay: number;
  /** Rupees for what the meals really use. The rest of the packs is left for later. */
  uses: number;
  /** Rupees above the budget for these days, or 0. */
  over: number;
};

/** The days a plan covers. */
export const planDays = (plan: readonly Pick<PlannedMeal, 'day'>[]): Day[] => [...new Set(plan.map((m) => m.day))].sort();

/** Adds up the ingredients of all planned meals and rounds up to packs a shop sells. */
export function shoppingList(plan: readonly Planned[], book: Book, marks: readonly Pick<ShoppingMark, 'ingredient_id' | 'state'>[], budget: number | null, days: number): ShoppingList {
  const need = new Map<string, number>();
  for (const { food_id, servings } of plan) {
    const food: Food | undefined = book.food(food_id);
    // A recipe is written down for all its portions, and a meal is one of them.
    if (food) for (const part of food.recipe) need.set(part.id, (need.get(part.id) ?? 0) + (part.grams * servings) / (book.portions(food_id)));
  }
  let uses = 0;
  const lines = [...need].flatMap(([id, grams]): ShoppingLine[] => {
    const x = book.find(id);
    if (!x) return [];
    const pack = packGrams(x);
    const packs = Math.max(1, Math.ceil(grams / pack - 1e-6));
    uses += (grams / pack) * x.price;
    return [{ id, name: x.name, aisle: x.aisle, need: Math.round(grams), packs, amount: sayPack(x, packs * x.pack), price: Math.round(packs * x.price), mine: !!x.mine, state: marks.find((m) => m.ingredient_id === id)?.state ?? null }];
  });
  const order = AISLES.map((a) => a.value);
  lines.sort((a, b) => order.indexOf(a.aisle) - order.indexOf(b.aisle) || a.name.localeCompare(b.name));
  const pay = lines.reduce((n, l) => (l.state === 'have' ? n : n + l.price), 0);
  return { lines, pay, uses: Math.round(uses), over: budget === null ? 0 : Math.max(0, pay - budget * days) };
}

/** The list as a message. Only what still has to be bought. */
export function listText(list: ShoppingList, days: number): string {
  const open = list.lines.filter((l) => !l.state);
  const aisles = AISLES.flatMap(({ value, label }) => {
    const mine = open.filter((l) => l.aisle === value);
    return mine.length ? [`${label}\n${mine.map((l) => `- ${/^\d+ [a-z]/.test(l.amount) && !/ (g|kg|ml|litres?)$/.test(l.amount) ? l.amount : `${l.name}, ${l.amount}`}`).join('\n')}`] : [];
  });
  return [`Shopping list for ${days} ${days === 1 ? 'day' : 'days'}`, ...aisles, `About ₹${open.reduce((n, l) => n + l.price, 0).toLocaleString('en-IN')}. Prices are estimates. Check salt and spices at home.`].join('\n\n');
}

/** Planned meals of one day as ideas, so one of them can be swapped. */
export function plannedDay(plan: readonly Planned[], day: Day, book: Book) {
  return dayOf(SLOTS.flatMap(({ value }) => plan.filter((m) => m.day === day && m.meal === value)).flatMap((m) => { const food = book.food(m.food_id); return food ? [{ slot: m.meal, food, servings: m.servings }] : []; }));
}

/** Planned meals from today on. Earlier days don't need shopping any more. */
export const upcoming = (h: Pick<History, 'kitchen' | 'today'>): PlannedMeal[] => h.kitchen.plan.filter((m) => m.day >= h.today);

export type FoodToday = {
  /** The plan for today when there is one, or else ideas. Only meals that aren't logged yet. */
  day: DayIdeas; planned: boolean;
  target: DayTarget | null; left: ReturnType<typeof leftOver>; logged: Meal[]; book: Book;
};

/** What to eat today, for the Food tab and the coach, so both always say the same. */
export function foodToday(h: History, turn = 0): FoodToday {
  const book = bookOf(h.kitchen);
  const target = dayTarget(h, h.today);
  const logged = mealsOn(h.meals, h.today);
  const plan = plannedDay(h.kitchen.plan.filter((m) => !logged.some((l) => l.meal === m.meal)), h.today, book);
  const planned = plan.ideas.length > 0;
  return { day: planned ? plan : mealIdeas(h.profile, target, h.today, turn, logged, book), planned, target, left: leftOver(h.profile, target, logged, book), logged, book };
}
