import { DISHES, FOOD_BY_ID, FOODS, fitsDiet, packGrams, sumOf } from '@/content/foods';
import { INGREDIENT_BY_ID, INGREDIENTS } from '@/content/ingredients';
import { STANDARD } from '@/content/library';
import type { Diet, Kitchen, Meal, PlannedMeal, Profile, Session, TrainingSet } from '@/db/repo';
import { addDays } from '@/domain/dates';
import { burnedOn, dayTarget } from '@/domain/energy';
import { addUp, asMeal, mealIdeas, rescale, sameAsBefore, searchFoods, swapIdea, usualFoods, whyIdea } from '@/domain/food';
import { bookOf, EMPTY_KITCHEN, STANDARD_BOOK } from '@/domain/kitchen';
import { plannedDay, planDays, listText, planMeals, shoppingList } from '@/domain/shopping';
import type { History } from '@/domain/today';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const TODAY = '2026-03-06';
const me: Profile = { ...SAVED_PROFILE, height_cm: 170, birth_year: 1996, sex: 'male' };
const DIETS: Diet[] = ['vegan', 'vegetarian', 'eggs', 'non_vegetarian'];
const history = (h: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, profile: me, weights: [{ id: 'w', day: '2026-03-01', kg: 65 }], today: TODAY, ...h });
const session = (id: string, minutes: number, day = TODAY): Session => ({ id, day, title: id, plan: [], started_at: `${day}T08:00:00.000Z`, finished_at: new Date(Date.parse(`${day}T08:00:00.000Z`) + minutes * 60_000).toISOString(), shoe_id: null, feeling: null });
const set = (session_id: string, step_id: string, values: Partial<TrainingSet>, day = TODAY): TrainingSet => ({ ...EMPTY_SET, id: `${session_id}-${step_id}-${Math.random()}`, session_id, position: 0, step_id, day, ...values });
const meal = (values: Partial<Meal> = {}): Meal => ({ id: 'm', day: TODAY, meal: 'lunch', food_id: null, name: 'Thali', servings: 1, kcal: 700, protein: 20, carbs: 110, fat: 20, created_at: `${TODAY}T07:00:00.000Z`, ...values });
const kitchen = (k: Partial<Kitchen> = {}): Kitchen => ({ ...EMPTY_KITCHEN, ...k });
const plan = (food_id: string, day = TODAY, values: Partial<PlannedMeal> = {}): PlannedMeal => ({ id: `${food_id}-${day}`, day, meal: 'lunch', food_id, servings: 1, ...values });

describe('what is in the food', () => {
  it('only uses ingredients the app knows, and every total is the sum of them', () => {
    expect(new Set(INGREDIENTS.map((x) => x.id)).size).toBe(INGREDIENTS.length);
    for (const dish of DISHES) {
      for (const part of dish.recipe) { expect({ dish: dish.id, part: part.id, known: INGREDIENT_BY_ID.has(part.id) }).toEqual({ dish: dish.id, part: part.id, known: true }); expect(part.grams).toBeGreaterThan(0); }
      const by = (key: 'kcal' | 'protein' | 'carbs' | 'fat') => dish.recipe.reduce((n, r) => n + (INGREDIENT_BY_ID.get(r.id)![key] * r.grams) / 100, 0);
      const food = FOOD_BY_ID.get(dish.id)!;
      expect(food.kcal).toBe(Math.round(by('kcal')));
      for (const key of ['protein', 'carbs', 'fat'] as const) expect(Math.abs(food[key] - by(key))).toBeLessThanOrEqual(0.0501);
    }
  });

  it('knows who can eat a dish from what is in it', () => {
    const fits = (id: string) => FOOD_BY_ID.get(id)!.fits;
    expect([fits('dal-rice'), fits('oats-milk'), fits('egg-roll'), fits('fish-curry')]).toEqual(['vegan', 'vegetarian', 'eggs', 'non_vegetarian']);
    expect(fitsDiet(FOOD_BY_ID.get('egg-roll')!, 'vegetarian')).toBe(false);
  });

  it('counts pieces, millilitres and what can be eaten of a pack', () => {
    const pack = (id: string) => packGrams(INGREDIENT_BY_ID.get(id)!);
    expect(pack('egg')).toBe(300);
    expect(pack('milk')).toBeCloseTo(515);
    expect(pack('onion')).toBeCloseTo(450);
    expect(sumOf([{ id: 'egg', grams: 100 }], (id) => INGREDIENT_BY_ID.get(id))).toMatchObject({ kcal: 143, price: 15, fits: 'eggs' });
  });
});

describe('your own prices, foods and recipes', () => {
  const own = { slots: ['lunch' as const], portions: 1, kcal: null, protein: null, carbs: null, fat: null, price: null, recipe: [] };

  it('uses your price in every dish with that ingredient', () => {
    const book = bookOf(kitchen({ prices: [{ id: 'p', ingredient_id: 'toor-dal', pack: 1000, price: 240 }] }));
    const cost = (find: typeof book.find) => sumOf(FOOD_BY_ID.get('dal-rice')!.recipe, (id) => find(id)).price;
    expect(cost(book.find) - cost(STANDARD_BOOK.find)).toBeCloseTo(40 * (0.24 - 85 / 500));
    expect(book.food('dal-rice')!.kcal).toBe(FOOD_BY_ID.get('dal-rice')!.kcal);
    expect(book.food('banana')!.price).toBe(FOOD_BY_ID.get('banana')!.price);
  });

  it('works out a recipe from its ingredients, for one portion', () => {
    const book = bookOf(kitchen({ own: [{ ...own, id: 'mine', name: 'Family dal', serving: '1 bowl', portions: 4, recipe: [{ id: 'toor-dal', grams: 200 }, { id: 'oil', grams: 20 }] }] }));
    expect(book.food('mine')).toMatchObject({ name: 'Family dal', kcal: Math.round((343 * 2 + 884 * 0.2) / 4), protein: 10.9, fits: 'vegan', own: true });
    expect(book.dishes.map((f) => f.id)).toContain('mine'); // It can be recommended and shopped for.
  });

  it('keeps food with typed numbers, but never recommends or shops for it', () => {
    const book = bookOf(kitchen({ own: [{ ...own, id: 'bar', name: 'Protein bar', serving: '1 bar', kcal: 210, protein: 20, carbs: 22, fat: 6, price: 90 }] }));
    expect(book.food('bar')).toMatchObject({ kcal: 210, protein: 20, carbs: 22, fat: 6, price: 90 });
    expect(book.dishes.map((f) => f.id)).not.toContain('bar');
  });

  it('finds food by its Hindi name, its ingredients and in any order', () => {
    const ids = (q: string) => searchFoods(STANDARD_BOOK, q).map((f) => f.id);
    expect(ids('anda')).toEqual(expect.arrayContaining(['boiled-eggs', 'egg-curry']));
    expect(ids('rice dal')[0]).toBe('dal-rice');
    expect(ids('chawal')).toContain('rajma-rice');
    expect(ids('banana')[0]).toBe('banana'); // The name counts more than an ingredient.
    expect(ids('zzz')).toEqual([]);
  });
});

describe('the target follows training that was really done', () => {
  it('counts a run by its distance, and nothing without a weight', () => {
    const run = history({ sessions: [session('r', 31)], sets: [set('r', 'run-easy', { metres: 5000, seconds: 1860 })] });
    expect(burnedOn(run, TODAY)).toBe(325); // About one kilocalorie for each kilo and kilometre.
    expect(burnedOn({ ...run, weights: [] }, TODAY)).toBe(0);
    expect(burnedOn(run, '2026-03-05')).toBe(0);
    const walk = history({ sessions: [session('r', 60)], sets: [set('r', 'run-easy', { metres: 5000, seconds: 3600 })] });
    expect(burnedOn(walk, TODAY)).toBe(165); // Walking costs half.
  });

  it('counts a workout by its time', () => {
    const work = history({ sessions: [session('w', 40)], sets: [set('w', 'push-2', { reps: 12 })] });
    expect(burnedOn(work, TODAY)).toBe(150); // 3.5 more than rest, 65 kg, 40 minutes
    const by = (step: string) => burnedOn(history({ sessions: [session('w', 60)], sets: [set('w', step, { metres: 5000, seconds: 3600 })] }), TODAY);
    expect(by('walk-easy')).toBe(165); // 2.5 more than rest, 65 kg, one hour
    expect(by('ride-easy')).toBeGreaterThan(by('walk-easy'));
    const forgotten = history({ sessions: [session('w', 900)], sets: [set('w', 'push-2', { reps: 12 })] });
    expect(burnedOn(forgotten, TODAY)).toBeLessThanOrEqual(690); // A session left open is not a day of training.
  });

  it('raises the target on that day only, and takes it back when the run is corrected or deleted', () => {
    const with5 = history({ sessions: [session('r', 31)], sets: [set('r', 'run-easy', { metres: 5000, seconds: 1860 })] });
    const with3 = { ...with5, sets: [set('r', 'run-easy', { metres: 3000, seconds: 1116 })], sessions: [session('r', 19)] };
    const base = dayTarget(history(), TODAY)!;
    expect(dayTarget(with5, TODAY)!.kcal - base.kcal).toBe(dayTarget(with5, TODAY)!.trained);
    expect(dayTarget(with5, TODAY)!.trained).toBeGreaterThanOrEqual(320);
    expect(dayTarget(with3, TODAY)!.trained).toBeLessThan(dayTarget(with5, TODAY)!.trained);
    expect(dayTarget({ ...with5, sessions: [], sets: [] }, TODAY)).toEqual(base);
    expect(dayTarget(with5, '2026-03-05')).toEqual(base);
    expect(dayTarget(with5, TODAY)!.protein).toBe(base.protein);
  });

  it('uses the weight you had on that day', () => {
    const h = history({ weights: [{ id: 'a', day: '2026-02-01', kg: 80 }, { id: 'b', day: '2026-03-05', kg: 70 }] });
    expect(dayTarget(h, '2026-02-10')!.kcal).toBeGreaterThan(dayTarget(h, TODAY)!.kcal);
    expect(dayTarget(h, '2026-01-01')).toEqual(dayTarget(h, '2026-02-10')); // Before the first weight, that first one is the best guess.
  });
});

describe('logging', () => {
  it('corrects an amount without piling up rounding', () => {
    const food = FOOD_BY_ID.get('dal-rice')!;
    const one = meal(asMeal(food, 'lunch', 1));
    let m = one;
    for (const n of [0.5, 1.5, 0.25, 3, 1]) m = { ...m, ...rescale(m, n, food) };
    expect(m).toEqual(one);
    // A food that changed since keeps the numbers it was logged with.
    expect(rescale(meal({ food_id: 'dal-rice', kcal: 600, protein: 30, servings: 2 }), 1, food)).toMatchObject({ kcal: 300, protein: 15, servings: 1 });
    expect(rescale(meal(), 2, undefined)).toMatchObject({ kcal: 1400, protein: 40, carbs: 220, fat: 40, servings: 2 });
  });

  it('offers what you ate the last time for the same meal', () => {
    const meals = [meal({ id: '1', day: addDays(TODAY, -3), name: 'Old' }), meal({ id: '2', day: addDays(TODAY, -1), name: 'Poha', meal: 'breakfast' }), meal({ id: '3', day: addDays(TODAY, -1), name: 'Banana', meal: 'breakfast' })];
    expect(sameAsBefore(meals, 'breakfast', TODAY)).toMatchObject({ day: addDays(TODAY, -1), meals: [{ name: 'Poha' }, { name: 'Banana' }] });
    expect(sameAsBefore(meals, 'lunch', TODAY)).toMatchObject({ day: addDays(TODAY, -3) });
    expect(sameAsBefore(meals, 'dinner', TODAY)).toBeNull();
    expect(sameAsBefore([...meals, meal({ id: '4', meal: 'breakfast' })], 'breakfast', TODAY)).toBeNull(); // Already logged today.
    expect(sameAsBefore([meal({ day: addDays(TODAY, -20) })], 'lunch', TODAY)).toBeNull(); // Too long ago to be "the usual".
  });

  it('remembers the amount you usually take', () => {
    const list = [meal({ food_id: 'poha', servings: 1 }), meal({ food_id: 'dal-rice', servings: 1.5 }), meal({ food_id: 'dal-rice', servings: 2 })];
    expect(usualFoods(list)).toEqual([{ id: 'dal-rice', servings: 2 }, { id: 'poha', servings: 1 }]);
  });
});

describe('recommendations', () => {
  const target = { kcal: 2200, protein: 100 };
  const you = { diet: 'vegetarian' as Diet, food_budget_inr: 200 };

  it('takes bigger portions when that fits better, and never goes over budget or far over your energy', () => {
    for (const diet of DIETS) for (const food_budget_inr of [40, 80, 200, null]) for (const kcal of [1500, 2200, 3200]) {
      const day = mealIdeas({ diet, food_budget_inr }, { kcal, protein: 100 }, TODAY);
      expect(day.price).toBe(day.ideas.reduce((n, x) => n + Math.round(x.food.price * x.servings), 0));
      expect(day.price).toBeLessThanOrEqual(food_budget_inr ?? Infinity);
      expect(day.total).toEqual(addUp(day.ideas.map((x) => asMeal(x.food, x.slot, x.servings))));
      expect(day.total.kcal).toBeLessThanOrEqual(kcal * 1.15);
      if (food_budget_inr === null) expect(day.total.kcal).toBeGreaterThan(kcal * 0.8);
    }
  });

  it('swaps one meal and leaves the others alone', () => {
    const before = mealIdeas(you, target, TODAY);
    const lunch = before.ideas.find((x) => x.slot === 'lunch')!;
    const tried = [lunch.food.id];
    let now = before;
    for (let n = 0; n < 6; n++) {
      now = swapIdea(before, 'lunch', tried, you, target, TODAY);
      const next = now.ideas.find((x) => x.slot === 'lunch')!;
      expect(tried).not.toContain(next.food.id);
      expect(fitsDiet(next.food, 'vegetarian')).toBe(true);
      expect(now.price).toBeLessThanOrEqual(200);
      expect(now.ideas.filter((x) => x.slot !== 'lunch')).toEqual(before.ideas.filter((x) => x.slot !== 'lunch'));
      expect(now.price).toBe(now.ideas.reduce((sum, x) => sum + Math.round(x.food.price * x.servings), 0));
      tried.push(next.food.id);
    }
  });

  it('says so when there is nothing left to swap to', () => {
    const before = mealIdeas(you, target, TODAY);
    const now = swapIdea(before, 'lunch', FOODS.map((f) => f.id), you, target, TODAY);
    expect(now.ideas).toEqual(before.ideas);
    expect(now.note).toContain('nothing else');
  });

  it('gives a reason with numbers that are true', () => {
    const { ideas } = mealIdeas(you, target, TODAY);
    for (const idea of ideas) {
      const why = whyIdea(idea, { kcal: 2200, protein: 100 });
      const protein = Math.round(idea.food.protein * idea.servings);
      expect(why).toContain(`₹${Math.round(idea.food.price * idea.servings)}`);
      expect(why).toContain(protein >= 10 ? `${protein} of the 100 g` : `${Math.round(idea.food.kcal * idea.servings)} kcal`);
    }
    expect(whyIdea({ slot: 'snack', food: FOOD_BY_ID.get('banana')!, servings: 1 }, null)).toMatch(/₹6/);
  });

  it('can recommend your own recipe, with your own prices', () => {
    const book = bookOf(kitchen({ own: [{ id: 'mine', name: 'My super soya', serving: '1 bowl', slots: ['lunch', 'dinner', 'breakfast', 'snack'], portions: 1, kcal: null, protein: null, carbs: null, fat: null, price: null, recipe: [{ id: 'soya', grams: 60 }, { id: 'rice', grams: 60 }] }] }));
    const seen = new Set([0, 1, 2, 3, 4, 5, 6, 7].flatMap((turn) => mealIdeas({ diet: 'vegan', food_budget_inr: 100 }, target, TODAY, turn, [], book).ideas.map((x) => x.food.id)));
    expect(seen).toContain('mine');
  });
});

describe('planning and shopping', () => {
  const you = { ...me, food_budget_inr: 200 };

  it('plans whole days inside the diet and the budget, without the same dish two days in a row', () => {
    for (const diet of DIETS) for (const days of [1, 3, 7]) {
      const meals = planMeals({ ...you, diet }, () => ({ kcal: 2200, protein: 100 }), TODAY, days, STANDARD_BOOK);
      const byDay = Array.from({ length: days }, (_, n) => meals.filter((m) => m.day === addDays(TODAY, n)));
      for (const [n, list] of byDay.entries()) {
        expect(list).toHaveLength(4);
        expect(list.reduce((sum, m) => sum + STANDARD_BOOK.food(m.food_id)!.price * m.servings, 0)).toBeLessThanOrEqual(202);
        for (const m of list) {
          expect(fitsDiet(STANDARD_BOOK.food(m.food_id)!, diet)).toBe(true);
          expect(['samosa', 'vada-pav', 'biscuits', 'masala-chai', 'whey']).not.toContain(m.food_id);
          if (n) expect(byDay[n - 1]!.map((x) => x.food_id)).not.toContain(m.food_id);
        }
      }
    }
  });

  it('swaps a meal for something about as filling while there is energy left', () => {
    const target = { kcal: 2030, protein: 99 };
    const logged = [meal({ kcal: 531, protein: 26 }), meal({ kcal: 0, protein: 0, meal: 'breakfast' })];
    const now = mealIdeas(you, target, TODAY, 0, logged);
    const old = now.ideas.find((x) => x.slot === 'snack')!;
    const next = swapIdea(now, 'snack', [old.food.id], you, target, TODAY, logged).ideas.find((x) => x.slot === 'snack')!;
    expect(next.food.id).not.toBe(old.food.id);
    expect(next.food.kcal * next.servings).toBeGreaterThan(old.food.kcal * old.servings * 0.7);
  });

  it('gives enough to eat every day and keeps the bill in the shop down', () => {
    for (const diet of ['vegetarian', 'vegan', 'eggs', 'non_vegetarian'] as const) for (const days of [1, 3, 7]) {
      const plan = planMeals({ ...you, diet }, () => ({ kcal: 2100, protein: 99 }), TODAY, days, STANDARD_BOOK);
      expect(plan).toHaveLength(days * 4);
      for (const day of planDays(plan)) {
        const { total, price } = plannedDay(plan, day, STANDARD_BOOK);
        expect(total.kcal).toBeGreaterThan(2100 * 0.85);
        expect(total.protein).toBeGreaterThan(99 * 0.85);
        expect(price).toBeLessThanOrEqual(200);
      }
      // Whole packs cost more than what the meals use, most of all for a few days.
      expect(shoppingList(plan, STANDARD_BOOK, [], 200, days).pay).toBeLessThan({ 1: 480, 3: 960, 7: 1600 }[days]!);
    }
  });

  it('makes another plan when you ask for a new one', () => {
    for (const days of [1, 2, 7]) for (const turn of [0, 1, 2]) {
      const target = () => ({ kcal: 2100, protein: 99 });
      const old = planMeals(you, target, TODAY, days, STANDARD_BOOK, turn);
      const next = planMeals(you, target, TODAY, days, STANDARD_BOOK, turn, [], [], old);
      expect(next.map((m) => m.food_id).sort()).not.toEqual(old.map((m) => m.food_id).sort());
      expect(next).toHaveLength(old.length);
    }
  });

  it('plans the first day around what was already eaten, and uses what is at home', () => {
    const target = () => ({ kcal: 2200, protein: 100 });
    const lunch = meal({ kcal: 800, protein: 25 });
    const meals = planMeals(you, target, TODAY, 2, STANDARD_BOOK, 0, [], [lunch]);
    expect(meals.filter((m) => m.day === TODAY).map((m) => m.meal)).not.toContain('lunch');
    expect(meals.filter((m) => m.day === addDays(TODAY, 1))).toHaveLength(4);
    const home = ['rice', 'atta', 'oil', 'onion', 'tomato', 'ginger', 'garlic', 'chilli', 'coriander', 'toor-dal'];
    const cost = (atHome: string[]) => { const p = planMeals(you, target, TODAY, 3, STANDARD_BOOK, 0, atHome).map((m, n) => ({ ...m, id: String(n) })); return shoppingList(p, STANDARD_BOOK, home.map((ingredient_id) => ({ ingredient_id, state: 'have' as const })), 200, 3).pay; };
    expect(cost(home)).toBeLessThanOrEqual(cost([]));
  });

  it('adds up the ingredients of all meals and rounds up to whole packs', () => {
    const list = shoppingList([plan('dal-rice'), plan('dal-roti', TODAY, { servings: 2 }), plan('boiled-eggs')], STANDARD_BOOK, [], 200, 1);
    const line = (id: string) => list.lines.find((l) => l.id === id)!;
    expect(line('toor-dal')).toMatchObject({ need: 120, packs: 1, amount: '500 g', price: 85 });
    expect(line('egg')).toMatchObject({ need: 100, packs: 1, amount: '6 eggs', price: 45 });
    expect(line('rice')).toMatchObject({ need: 60, amount: '1 kg' });
    expect(list.pay).toBe(list.lines.reduce((n, l) => n + l.price, 0));
    expect(shoppingList(Array.from({ length: 4 }, (_, n) => plan('boiled-eggs', addDays(TODAY, n))), STANDARD_BOOK, [], null, 4).lines).toMatchObject([{ packs: 2, amount: '12 eggs', price: 90 }]);
    expect(shoppingList([plan('boiled-eggs', TODAY, { servings: 3 })], STANDARD_BOOK, [], null, 1).lines).toMatchObject([{ packs: 1, amount: '6 eggs' }]); // Exactly one pack.
  });

  it('leaves out what you have at home, and keeps counting what is in your basket', () => {
    const meals = [plan('dal-rice')];
    const all = shoppingList(meals, STANDARD_BOOK, [], 200, 1);
    const some = shoppingList(meals, STANDARD_BOOK, [{ ingredient_id: 'rice', state: 'have' }, { ingredient_id: 'oil', state: 'have' }, { ingredient_id: 'onion', state: 'bought' }], 200, 1);
    expect(all.pay - some.pay).toBe(60 + 78);
    expect(some.lines.find((l) => l.id === 'onion')!.state).toBe('bought');
    expect(some.uses).toBe(all.uses); // What the meals cost doesn't change.
  });

  it('never goes over the budget without saying so', () => {
    const meals = [plan('dal-rice')];
    const list = shoppingList(meals, STANDARD_BOOK, [], 100, 1);
    expect(list.over).toBe(list.pay - 100);
    expect(list.over).toBeGreaterThan(0);
    expect(shoppingList(meals, STANDARD_BOOK, [], 100, 7).over).toBe(0);
    expect(shoppingList(meals, STANDARD_BOOK, [], null, 1).over).toBe(0);
    for (const food_budget_inr of [60, 120, 250]) for (const days of [1, 3, 7]) {
      const planned = planMeals({ ...you, food_budget_inr }, () => ({ kcal: 2200, protein: 100 }), TODAY, days, STANDARD_BOOK).map((m, n) => ({ ...m, id: String(n) }));
      const shop = shoppingList(planned, STANDARD_BOOK, [], food_budget_inr, days);
      expect(shop.over).toBe(Math.max(0, shop.pay - food_budget_inr * days));
      expect(shop.uses).toBeLessThanOrEqual(shop.pay);
    }
  });

  it('follows every change to the plan', () => {
    const meals = [plan('dal-rice'), plan('egg-curry', addDays(TODAY, 1))];
    expect(shoppingList([meals[0]!], STANDARD_BOOK, [], 200, 2)).toEqual(shoppingList(meals.filter((m) => m.food_id !== 'egg-curry'), STANDARD_BOOK, [], 200, 2));
    expect(shoppingList(meals, STANDARD_BOOK, [], 200, 2).lines.map((l) => l.id)).toContain('egg');
    expect(shoppingList([], STANDARD_BOOK, [], 200, 2)).toMatchObject({ lines: [], pay: 0, uses: 0 });
    expect(shoppingList([plan('gone')], STANDARD_BOOK, [], 200, 1).lines).toEqual([]); // A recipe that was deleted since.
  });

  it('uses your own price and pack', () => {
    const book = bookOf(kitchen({ prices: [{ id: 'p', ingredient_id: 'rice', pack: 5000, price: 275 }] }));
    expect(shoppingList([plan('dal-rice')], book, [], 200, 1).lines.find((l) => l.id === 'rice')).toMatchObject({ amount: '5 kg', price: 275, mine: true });
  });

  it('writes a list you can send, without what you have or already took', () => {
    const list = shoppingList([plan('dal-rice'), plan('boiled-eggs')], STANDARD_BOOK, [{ ingredient_id: 'rice', state: 'have' }, { ingredient_id: 'onion', state: 'bought' }], 200, 1);
    const text = listText(list, 1);
    expect(text).toContain('Toor dal, 500 g');
    expect(text).toContain('- 6 eggs');
    expect(text).not.toContain('Rice');
    expect(text).not.toContain('Onions');
    expect(text).toMatch(/About ₹\d+/);
  });
});

describe('the library behind it', () => {
  it('has training kinds for every exercise, so each session can be counted', () => {
    for (const e of STANDARD.all) {
      const kcal = burnedOn(history({ sessions: [session('x', 30)], sets: [set('x', e.id, e.measure === 'distance' ? { metres: 1000 } : { reps: 5 })] }), TODAY);
      expect({ id: e.id, fine: Number.isFinite(kcal) && kcal > 0 }).toEqual({ id: e.id, fine: true });
    }
  });
});
