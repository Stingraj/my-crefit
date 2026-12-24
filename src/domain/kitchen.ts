import { cook, FOODS, type Food } from '@/content/foods';
import { INGREDIENT_BY_ID, type Ingredient } from '@/content/ingredients';
import type { Kitchen } from '@/db/repo';

export type BookFood = Food & { /** Added by the user. */ own?: boolean };
export type Priced = Ingredient & { /** The price is the user's own. */ mine?: boolean };
/** Everything there is to eat, with the user's own foods and prices in it. */
export type Book = {
  all: BookFood[];
  /** Food with known ingredients. Only this can be recommended, planned and shopped for. */
  dishes: BookFood[];
  food: (id: string) => BookFood | undefined; find: (id: string) => Priced | undefined;
  /** How many servings the written recipe makes. */
  portions: (id: string) => number;
};

export const EMPTY_KITCHEN: Kitchen = { own: [], prices: [], plan: [], marks: [] };

const known = new WeakMap<Kitchen, Book>();

export function bookOf(kitchen: Kitchen): Book {
  const old = known.get(kitchen);
  if (old) return old;
  const mine = new Map(kitchen.prices.flatMap(({ ingredient_id, pack, price }) => { const x = INGREDIENT_BY_ID.get(ingredient_id); return x && pack > 0 ? [[x.id, { ...x, pack, price, mine: true }] as const] : []; }));
  const find = (id: string): Priced | undefined => mine.get(id) ?? INGREDIENT_BY_ID.get(id);
  const standard: BookFood[] = mine.size ? FOODS.map((food) => (food.recipe.some((r) => mine.has(r.id)) ? cook(food, find) : food)) : FOODS;
  const own = kitchen.own.map((x): BookFood => {
    const dish = { id: x.id, name: x.name, serving: x.serving, slots: x.slots, look: 'bowl' as const, recipe: x.recipe };
    if (x.recipe.length) return { ...cook(dish, find, x.portions), own: true };
    // Nobody knows what is in it, so it counts as food that not everyone eats.
    return { ...dish, own: true, kcal: Math.round(x.kcal ?? 0), protein: x.protein ?? 0, carbs: x.carbs ?? 0, fat: x.fat ?? 0, price: Math.round(x.price ?? 0), fits: 'non_vegetarian' };
  });
  const all = [...own, ...standard];
  const portions = new Map(kitchen.own.map((x) => [x.id, x.portions]));
  const byId = new Map(all.map((food) => [food.id, food]));
  const book: Book = { all, dishes: all.filter((food) => food.recipe.length > 0), food: (id) => byId.get(id), find, portions: (id) => portions.get(id) ?? 1 };
  known.set(kitchen, book);
  return book;
}

/** The book of someone who added nothing yet. */
export const STANDARD_BOOK = bookOf(EMPTY_KITCHEN);

/** A shop amount in words: "6 eggs", "500 ml", "1.5 kg". */
export function sayPack(x: Pick<Ingredient, 'piece' | 'liquid'>, amount: number): string {
  if (x.piece) return `${amount} ${amount === 1 ? x.piece.one : x.piece.many}`;
  const [small, large] = x.liquid ? ['ml', 'litres'] : ['g', 'kg'];
  const big = Math.round(amount / 10) / 100;
  return amount >= 1000 ? `${big} ${x.liquid && big === 1 ? 'litre' : large}` : `${Math.round(amount)} ${small}`;
}

/** What goes into the pot, in words: "2 eggs", "60 g rice", "200 ml milk". */
export function sayPart(x: Ingredient, grams: number): string {
  if (x.piece) { const n = Math.round((grams / x.piece.grams) * 4) / 4; return n >= 0.25 ? `${n} ${n <= 1 ? x.piece.one : x.piece.many}` : `a little ${x.piece.one}`; }
  return `${Math.round(grams / (x.liquid ?? 1))} ${x.liquid ? 'ml' : 'g'} ${x.name.charAt(0).toLowerCase()}${x.name.slice(1)}`;
}
