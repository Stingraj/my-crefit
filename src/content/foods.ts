import type { Diet, MealSlot } from '@/db/repo';

import { INGREDIENT_BY_ID, type FoodClass, type Ingredient } from './ingredients';

export type { FoodClass };
export type FoodLook = 'bowl' | 'plate' | 'bread' | 'thali' | 'toast' | 'drink' | 'fruit' | 'egg' | 'meat' | 'snack';
/** Grams of each ingredient, raw and without peel or bones. */
export type Recipe = { id: string; grams: number }[];

/** A dish as the app knows it. What is in it decides its energy, its nutrients, its price and who can eat it. */
export type Dish = {
  id: string; name: string; serving: string; slots: MealSlot[]; look: FoodLook; recipe: Recipe;
  /** `before`: quick energy an hour before training. `after`: protein and carbs after it. */
  good?: 'before' | 'after';
};

const d = (id: string, name: string, serving: string, slots: string, look: FoodLook, recipe: string, good?: Dish['good']): Dish => ({
  id, name, serving, look, good,
  slots: [...slots].map((s) => ({ b: 'breakfast', l: 'lunch', d: 'dinner', s: 'snack' } as const)[s as 'b' | 'l' | 'd' | 's']),
  recipe: recipe.split(' ').map((part) => { const at = part.lastIndexOf(':'); return { id: part.slice(0, at), grams: Number(part.slice(at + 1)) }; }),
});

/** Onion, tomato, ginger and garlic: the start of most gravies. */
const MASALA = 'onion:40 tomato:50 ginger:4 garlic:4 chilli:3';

/** One usual serving, cooked at home. Salt and spices are left out, because they hardly change energy or price. */
export const DISHES: Dish[] = [
  // Breakfast
  d('poha', 'Poha with peanuts', '1 plate', 'bs', 'plate', 'poha:50 peanuts:8 onion:40 potato:30 oil:5 chilli:3 coriander:4 lemon:10', 'before'),
  d('upma', 'Vegetable upma', '1 plate', 'b', 'plate', 'rava:50 onion:30 carrot:20 peas:20 oil:6 chilli:3 coriander:4'),
  d('idli-sambar', 'Idli with sambar', '3 idli', 'bd', 'bowl', 'rice:38 urad-dal:14 toor-dal:18 onion:20 tomato:25 carrot:20 oil:3 coriander:4', 'before'),
  d('masala-dosa', 'Masala dosa', '1 dosa', 'bd', 'plate', 'rice:42 urad-dal:14 potato:80 onion:25 oil:11 chilli:3 coriander:4'),
  d('moong-chilla', 'Moong dal chilla with curd', '2 chilla', 'bd', 'bread', 'moong-dal:60 curd:80 onion:20 oil:5 ginger:3 chilli:3 coriander:4', 'after'),
  d('besan-chilla', 'Besan chilla', '2 chilla', 'b', 'bread', 'besan:50 onion:25 tomato:25 oil:6 chilli:3 coriander:4'),
  d('aloo-paratha', 'Aloo paratha with curd', '2 parathas', 'b', 'bread', 'atta:80 potato:100 curd:80 oil:13 chilli:3 coriander:4'),
  d('paneer-paratha', 'Paneer paratha', '2 parathas', 'bl', 'bread', 'atta:80 paneer:50 oil:10 onion:15 chilli:3 coriander:4'),
  d('oats-milk', 'Oats with milk and banana', '1 bowl', 'b', 'bowl', 'oats:40 milk:200 banana:60', 'before'),
  d('oats-soy', 'Oats with soy milk and peanuts', '1 bowl', 'b', 'bowl', 'oats:45 soy-milk:200 peanuts:14', 'after'),
  d('dalia', 'Vegetable dalia', '1 bowl', 'bd', 'bowl', 'dalia:50 carrot:20 peas:20 beans:15 onion:20 oil:3'),
  d('sprout-salad', 'Moong sprout salad', '1 bowl', 'bs', 'bowl', 'moong:35 onion:20 tomato:30 cucumber:40 lemon:15 coriander:4'),
  d('peanut-toast', 'Peanut butter toast', '2 slices', 'bs', 'toast', 'bread:60 peanut-butter:28', 'before'),
  d('paneer-toast', 'Paneer bhurji with toast', '1 plate', 'b', 'plate', 'paneer:65 bread:60 onion:30 tomato:40 oil:4 chilli:3 coriander:4', 'after'),
  d('tofu-toast', 'Tofu bhurji with toast', '1 plate', 'bd', 'plate', 'tofu:100 bread:60 onion:30 tomato:40 oil:4 chilli:3 coriander:4', 'after'),
  d('boiled-eggs', 'Boiled eggs', '2 eggs', 'bs', 'egg', 'egg:100', 'after'),
  d('egg-bhurji', 'Egg bhurji with roti', '3 eggs, 2 rotis', 'bd', 'egg', 'egg:150 atta:50 onion:30 tomato:30 oil:5 chilli:3 coriander:4', 'after'),
  d('omelette-toast', 'Omelette with toast', '2 eggs, 2 slices', 'b', 'egg', 'egg:100 bread:60 onion:20 oil:4 chilli:3', 'after'),
  d('bread-omelette-3', 'Three-egg omelette', '3 eggs', 'bd', 'egg', 'egg:150 onion:25 tomato:15 oil:5 chilli:3 coriander:4'),

  // Lunch and dinner, vegan
  d('dal-rice', 'Dal and rice', '1 plate', 'ld', 'plate', `rice:60 toor-dal:40 oil:5 ${MASALA}`, 'after'),
  d('dal-roti', 'Dal with rotis', '2 rotis', 'ld', 'thali', `atta:55 toor-dal:40 oil:5 ${MASALA}`),
  d('rajma-rice', 'Rajma and rice', '1 plate', 'ld', 'plate', `rice:65 rajma:50 oil:5 ${MASALA}`, 'after'),
  d('chole-rice', 'Chole and rice', '1 plate', 'ld', 'plate', `rice:65 chole:50 oil:5 ${MASALA}`),
  d('chole-roti', 'Chole with rotis', '2 rotis', 'ld', 'thali', `atta:55 chole:50 oil:5 ${MASALA}`),
  d('khichdi', 'Moong dal khichdi', '1 bowl', 'ld', 'bowl', 'rice:45 moong-dal:35 oil:5 onion:20 tomato:20 ginger:3'),
  d('soya-curry', 'Soya chunk curry with rotis', '2 rotis', 'ld', 'thali', `soya:45 atta:55 oil:8 ${MASALA}`, 'after'),
  d('soya-pulao', 'Soya pulao', '1 plate', 'ld', 'plate', 'rice:65 soya:35 oil:7 onion:40 carrot:20 peas:20 ginger:4 garlic:4', 'after'),
  d('sambar-rice', 'Sambar rice', '1 plate', 'ld', 'plate', 'rice:60 toor-dal:30 onion:25 tomato:35 carrot:25 beans:20 oil:5 coriander:4'),
  d('lobia-roti', 'Lobia curry with rotis', '2 rotis', 'ld', 'thali', `atta:55 lobia:45 oil:5 ${MASALA}`),
  d('kala-chana', 'Black chana curry with rice', '1 plate', 'ld', 'plate', `rice:60 kala-chana:45 oil:5 ${MASALA}`),
  d('tofu-stir-fry', 'Tofu and vegetable stir-fry with rice', '1 plate', 'ld', 'plate', 'rice:55 tofu:110 capsicum:40 carrot:40 beans:40 oil:6 garlic:5 ginger:4', 'after'),
  d('veg-pulao', 'Vegetable pulao', '1 plate', 'ld', 'plate', 'rice:65 carrot:25 peas:30 beans:25 onion:30 oil:7 ginger:3'),
  d('ragi-dal', 'Ragi roti with dal', '2 rotis', 'ld', 'thali', `ragi:50 toor-dal:35 oil:3 ${MASALA}`),
  d('aloo-gobi', 'Aloo gobi with rotis', '2 rotis', 'ld', 'thali', 'atta:55 potato:80 cauliflower:100 oil:8 onion:30 tomato:30 ginger:4 coriander:4'),
  d('bhindi-roti', 'Bhindi with rotis', '2 rotis', 'ld', 'thali', 'atta:55 okra:120 onion:40 oil:9 chilli:3'),
  d('masoor-soup', 'Masoor dal soup with toast', '1 bowl, 2 slices', 'd', 'bowl', 'masoor-dal:35 bread:55 carrot:20 onion:20 tomato:30 garlic:4 oil:1'),

  // Lunch and dinner, vegetarian
  d('curd-rice', 'Curd rice', '1 bowl', 'ld', 'bowl', 'rice:55 curd:160 oil:3 ginger:3 chilli:3 coriander:4'),
  d('kadhi-rice', 'Kadhi and rice', '1 plate', 'ld', 'plate', 'rice:60 curd:120 besan:18 oil:6 onion:20 ginger:3 chilli:3'),
  d('paneer-bhurji', 'Paneer bhurji with rotis', '2 rotis', 'ld', 'thali', `paneer:80 atta:50 oil:4 ${MASALA}`, 'after'),
  d('palak-paneer', 'Palak paneer with rotis', '2 rotis', 'ld', 'thali', 'paneer:65 spinach:150 atta:50 oil:5 onion:30 tomato:30 ginger:4 garlic:4', 'after'),
  d('matar-paneer', 'Matar paneer and rice', '1 plate', 'ld', 'plate', `paneer:60 peas:50 rice:55 oil:4 ${MASALA}`),
  d('paneer-tikka', 'Paneer tikka with salad', '1 plate', 'd', 'plate', 'paneer:100 curd:30 capsicum:50 onion:40 cucumber:50 lemon:10 garlic:3', 'after'),
  d('dal-makhani', 'Dal makhani with rotis', '2 rotis', 'ld', 'thali', `urad-dal:40 rajma:10 atta:50 butter:12 oil:3 milk:30 ${MASALA}`),
  d('veg-thali', 'Vegetarian thali', '1 thali', 'l', 'plate', 'rice:45 atta:50 toor-dal:35 potato:60 cauliflower:60 curd:100 cucumber:40 onion:40 tomato:40 oil:12'),
  d('curd-dal-roti', 'Dal, rotis and a bowl of curd', '2 rotis', 'ld', 'thali', `atta:55 toor-dal:40 curd:130 oil:5 ${MASALA}`, 'after'),
  d('besan-kadhi-roti', 'Kadhi with rotis', '2 rotis', 'ld', 'thali', 'atta:50 curd:120 besan:18 oil:6 onion:20 ginger:3 chilli:3'),

  // Lunch and dinner with eggs, fish and meat
  d('egg-curry', 'Egg curry and rice', '2 eggs', 'ld', 'egg', `egg:100 rice:65 oil:8 ${MASALA}`, 'after'),
  d('egg-fried-rice', 'Egg fried rice', '1 plate', 'ld', 'egg', 'egg:100 rice:65 carrot:30 beans:30 onion:20 oil:8 garlic:3'),
  d('egg-roll', 'Egg roll', '1 roll', 'lds', 'bread', 'egg:75 atta:60 onion:30 capsicum:20 oil:8 lemon:5'),
  d('chicken-curry', 'Chicken curry and rice', '1 plate', 'ld', 'meat', `chicken:130 rice:65 oil:9 ${MASALA}`, 'after'),
  d('chicken-roti', 'Chicken curry with rotis', '2 rotis', 'ld', 'meat', `chicken:130 atta:55 oil:9 ${MASALA}`, 'after'),
  d('grilled-chicken', 'Grilled chicken with salad', '1 plate', 'ld', 'meat', 'chicken:180 oil:4 cucumber:60 tomato:50 onion:20 lemon:15 garlic:4', 'after'),
  d('chicken-biryani', 'Chicken biryani', '1 plate', 'ld', 'meat', 'chicken:110 rice:85 curd:40 onion:60 tomato:20 oil:14 ginger:5 garlic:5 coriander:5'),
  d('fish-curry', 'Fish curry and rice', '1 plate', 'ld', 'meat', `fish:140 rice:62 oil:6 ${MASALA}`, 'after'),
  d('grilled-fish', 'Grilled fish with vegetables', '1 plate', 'd', 'meat', 'fish:160 oil:3 beans:60 carrot:50 lemon:10 garlic:3', 'after'),
  d('keema-roti', 'Chicken keema with rotis', '2 rotis', 'ld', 'meat', `chicken-mince:140 atta:55 peas:25 oil:4 ${MASALA}`, 'after'),
  d('tuna-sandwich', 'Tuna sandwich', '1 sandwich', 'ls', 'toast', 'tuna:80 bread:70 curd:30 cucumber:30 onion:15 oil:3', 'after'),

  // Snacks and drinks
  d('banana', 'Banana', '1 medium', 's', 'fruit', 'banana:118', 'before'),
  d('two-bananas', 'Bananas', '2 medium', 's', 'fruit', 'banana:236', 'before'),
  d('apple', 'Apple', '1 medium', 's', 'fruit', 'apple:182', 'before'),
  d('papaya', 'Papaya', '1 bowl', 'bs', 'fruit', 'papaya:150'),
  d('dates', 'Dates', '5 dates', 's', 'fruit', 'dates:38', 'before'),
  d('mango', 'Mango', '1 medium', 's', 'fruit', 'mango:220', 'before'),
  d('roasted-chana', 'Roasted chana', '1 handful, 40 g', 's', 'snack', 'roasted-chana:40'),
  d('peanuts', 'Roasted peanuts', '1 handful, 30 g', 's', 'snack', 'peanuts:30'),
  d('almonds', 'Almonds', '15 almonds', 's', 'snack', 'almonds:18'),
  d('makhana', 'Roasted makhana', '1 bowl', 's', 'snack', 'makhana:30 oil:3'),
  d('boiled-chana', 'Boiled chana chaat', '1 bowl', 's', 'bowl', 'kala-chana:45 onion:20 tomato:25 lemon:10 coriander:4', 'after'),
  d('peanut-chikki', 'Peanut chikki', '1 piece', 's', 'snack', 'peanuts:15 jaggery:16', 'before'),
  d('sweet-potato', 'Boiled sweet potato', '1 medium', 's', 'snack', 'sweet-potato:145', 'before'),
  d('sattu', 'Sattu drink', '1 glass', 'bs', 'drink', 'sattu:40 lemon:10 onion:10', 'after'),
  d('soy-milk', 'Soy milk', '1 glass, 200 ml', 's', 'drink', 'soy-milk:206', 'after'),
  d('coconut-water', 'Coconut water', '1 coconut', 's', 'drink', 'coconut-water:260'),
  d('milk', 'Milk', '1 glass, 250 ml', 'bs', 'drink', 'milk:258', 'after'),
  d('banana-shake', 'Banana milkshake', '1 glass', 'bs', 'drink', 'milk:220 banana:100 sugar:8', 'after'),
  d('curd', 'Curd', '1 bowl, 200 g', 'ls', 'bowl', 'curd:200'),
  d('greek-yogurt', 'Greek yogurt with fruit', '1 bowl', 'bs', 'bowl', 'greek-yogurt:130 banana:50', 'after'),
  d('lassi', 'Sweet lassi', '1 glass', 's', 'drink', 'curd:200 sugar:20'),
  d('buttermilk', 'Buttermilk', '1 glass', 's', 'drink', 'curd:70 coriander:3 ginger:2'),
  d('paneer-cubes', 'Paneer cubes', '75 g', 's', 'snack', 'paneer:75', 'after'),
  d('whey', 'Whey protein in water', '1 scoop, 32 g', 's', 'drink', 'whey:32', 'after'),
  d('masala-chai', 'Masala chai with sugar', '1 cup', 'bs', 'drink', 'milk:80 sugar:8 tea:3 ginger:2'),
  d('samosa', 'Samosa', '1 piece', 's', 'snack', 'samosa:100'),
  d('vada-pav', 'Vada pav', '1 piece', 's', 'snack', 'vada-pav:150'),
  d('biscuits', 'Biscuits', '4 biscuits', 's', 'snack', 'biscuits:28'),
];

export type Nutrients = { kcal: number; protein: number; carbs: number; fat: number };
/** A dish with everything that follows from its recipe, for one serving. */
export type Food = Dish & Nutrients & { /** Rupees. */ price: number; fits: FoodClass };

/** Grams that can be eaten in one pack. */
export const packGrams = (x: Ingredient) => x.pack * (x.piece?.grams ?? (x.liquid ?? 1) * x.edible);

const ORDER: Record<FoodClass, number> = { vegan: 0, vegetarian: 1, eggs: 2, non_vegetarian: 3 };
const round1 = (n: number) => Math.round(n * 10) / 10;

/** The exact sum of what is in a recipe, before rounding. Ingredients the app doesn't know count for nothing. */
export function sumOf(recipe: Recipe, find: (id: string) => Ingredient | undefined): Nutrients & { price: number; fits: FoodClass } {
  const sum = { kcal: 0, protein: 0, carbs: 0, fat: 0, price: 0, fits: 'vegan' as FoodClass };
  for (const { id, grams } of recipe) {
    const x = find(id);
    if (!x) continue;
    for (const key of ['kcal', 'protein', 'carbs', 'fat'] as const) sum[key] += (x[key] * grams) / 100;
    sum.price += (x.price * grams) / packGrams(x);
    if (ORDER[x.fits] > ORDER[sum.fits]) sum.fits = x.fits;
  }
  return sum;
}

/** One serving of a recipe that makes `portions`. */
export function cook(dish: Dish, find: (id: string) => Ingredient | undefined, portions = 1): Food {
  const sum = sumOf(dish.recipe, find);
  return { ...dish, fits: sum.fits, kcal: Math.round(sum.kcal / portions), protein: round1(sum.protein / portions), carbs: round1(sum.carbs / portions), fat: round1(sum.fat / portions), price: Math.max(1, Math.round(sum.price / portions)) };
}

/** Every dish with the prices the app starts with. */
export const FOODS: Food[] = DISHES.map((dish) => cook(dish, (id) => INGREDIENT_BY_ID.get(id)));
export const FOOD_BY_ID = new Map(FOODS.map((food) => [food.id, food]));

const EATS: Record<Diet, number> = { vegan: 0, vegetarian: 1, eggs: 2, non_vegetarian: 3 };
export const fitsDiet = (food: Pick<Food, 'fits'>, diet: Diet) => ORDER[food.fits] <= EATS[diet];
