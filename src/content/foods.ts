import type { Diet, MealSlot } from '@/db/repo';

export type FoodLook = 'bowl' | 'plate' | 'bread' | 'thali' | 'toast' | 'drink' | 'fruit' | 'egg' | 'meat' | 'snack';
/** What someone has to eat for this to fit. */
export type FoodClass = 'vegan' | 'vegetarian' | 'eggs' | 'non_vegetarian';

/**
 * One usual serving. Energy, nutrients and prices are estimates for home cooking and simple shops in India.
 * Recipes and plates differ, so the app always calls them estimates.
 */
export type Food = {
  id: string; name: string; serving: string; kcal: number; protein: number; carbs: number; fat: number;
  /** Rupees. */
  price: number; fits: FoodClass; slots: MealSlot[]; look: FoodLook;
  /** `before`: quick energy an hour before training. `after`: protein and carbs after it. */
  good?: 'before' | 'after';
};

const f = (id: string, name: string, serving: string, kcal: number, protein: number, carbs: number, fat: number, price: number, fits: FoodClass, slots: string, look: FoodLook, good?: Food['good']): Food => ({
  id, name, serving, kcal, protein, carbs, fat, price, fits, look, good,
  slots: [...slots].map((s) => ({ b: 'breakfast', l: 'lunch', d: 'dinner', s: 'snack' } as const)[s as 'b' | 'l' | 'd' | 's']),
});

export const FOODS: Food[] = [
  // Breakfast
  f('poha', 'Poha with peanuts', '1 plate', 290, 7, 46, 9, 25, 'vegan', 'bs', 'plate', 'before'),
  f('upma', 'Vegetable upma', '1 plate', 265, 7, 42, 8, 25, 'vegan', 'b', 'plate'),
  f('idli-sambar', 'Idli with sambar', '3 idli', 275, 10, 52, 3, 40, 'vegan', 'bd', 'bowl', 'before'),
  f('masala-dosa', 'Masala dosa', '1 dosa', 370, 8, 56, 13, 60, 'vegetarian', 'bd', 'plate'),
  f('moong-chilla', 'Moong dal chilla with curd', '2 chilla', 310, 18, 40, 9, 30, 'vegetarian', 'bd', 'bread', 'after'),
  f('besan-chilla', 'Besan chilla', '2 chilla', 260, 12, 32, 9, 20, 'vegan', 'b', 'bread'),
  f('aloo-paratha', 'Aloo paratha with curd', '2 parathas', 510, 13, 72, 19, 50, 'vegetarian', 'b', 'bread'),
  f('paneer-paratha', 'Paneer paratha', '2 parathas', 540, 21, 60, 24, 70, 'vegetarian', 'bl', 'bread'),
  f('oats-milk', 'Oats with milk and banana', '1 bowl', 330, 13, 54, 7, 35, 'vegetarian', 'b', 'bowl', 'before'),
  f('oats-soy', 'Oats with soy milk and peanuts', '1 bowl', 360, 16, 46, 13, 45, 'vegan', 'b', 'bowl', 'after'),
  f('dalia', 'Vegetable dalia', '1 bowl', 230, 8, 42, 3.5, 20, 'vegan', 'bd', 'bowl'),
  f('sprout-salad', 'Moong sprout salad', '1 bowl', 150, 10, 25, 1.5, 20, 'vegan', 'bs', 'bowl'),
  f('peanut-toast', 'Peanut butter toast', '2 slices', 320, 12, 32, 16, 30, 'vegan', 'bs', 'toast', 'before'),
  f('paneer-toast', 'Paneer bhurji with toast', '1 plate', 390, 22, 32, 19, 70, 'vegetarian', 'b', 'plate', 'after'),
  f('tofu-toast', 'Tofu bhurji with toast', '1 plate', 340, 21, 33, 14, 70, 'vegan', 'bd', 'plate', 'after'),
  f('boiled-eggs', 'Boiled eggs', '2 eggs', 155, 13, 1, 11, 16, 'eggs', 'bs', 'egg', 'after'),
  f('egg-bhurji', 'Egg bhurji with roti', '3 eggs, 2 rotis', 430, 25, 34, 21, 45, 'eggs', 'bd', 'egg', 'after'),
  f('omelette-toast', 'Omelette with toast', '2 eggs, 2 slices', 330, 18, 29, 16, 35, 'eggs', 'b', 'egg', 'after'),
  f('bread-omelette-3', 'Three-egg omelette', '3 eggs', 270, 19, 2, 21, 30, 'eggs', 'bd', 'egg'),

  // Lunch and dinner, vegan
  f('dal-rice', 'Dal and rice', '1 plate', 420, 15, 73, 7, 35, 'vegan', 'ld', 'plate', 'after'),
  f('dal-roti', 'Dal with rotis', '2 rotis', 380, 16, 60, 8, 35, 'vegan', 'ld', 'thali'),
  f('rajma-rice', 'Rajma and rice', '1 plate', 470, 17, 82, 8, 45, 'vegan', 'ld', 'plate', 'after'),
  f('chole-rice', 'Chole and rice', '1 plate', 490, 16, 82, 11, 50, 'vegan', 'ld', 'plate'),
  f('chole-roti', 'Chole with rotis', '2 rotis', 430, 17, 65, 11, 45, 'vegan', 'ld', 'thali'),
  f('khichdi', 'Moong dal khichdi', '1 bowl', 340, 13, 56, 7, 30, 'vegan', 'ld', 'bowl'),
  f('soya-curry', 'Soya chunk curry with rotis', '2 rotis', 450, 32, 56, 11, 45, 'vegan', 'ld', 'thali', 'after'),
  f('soya-pulao', 'Soya pulao', '1 plate', 460, 24, 70, 9, 45, 'vegan', 'ld', 'plate', 'after'),
  f('sambar-rice', 'Sambar rice', '1 plate', 370, 11, 68, 6, 35, 'vegan', 'ld', 'plate'),
  f('lobia-roti', 'Lobia curry with rotis', '2 rotis', 400, 17, 62, 9, 40, 'vegan', 'ld', 'thali'),
  f('kala-chana', 'Black chana curry with rice', '1 plate', 450, 17, 77, 8, 40, 'vegan', 'ld', 'plate'),
  f('tofu-stir-fry', 'Tofu and vegetable stir-fry with rice', '1 plate', 450, 21, 60, 14, 90, 'vegan', 'ld', 'plate', 'after'),
  f('veg-pulao', 'Vegetable pulao', '1 plate', 350, 8, 60, 9, 40, 'vegan', 'ld', 'plate'),
  f('ragi-dal', 'Ragi roti with dal', '2 rotis', 370, 14, 62, 7, 35, 'vegan', 'ld', 'thali'),
  f('aloo-gobi', 'Aloo gobi with rotis', '2 rotis', 350, 10, 55, 10, 35, 'vegan', 'ld', 'thali'),
  f('bhindi-roti', 'Bhindi with rotis', '2 rotis', 330, 9, 48, 12, 40, 'vegan', 'ld', 'thali'),
  f('masoor-soup', 'Masoor dal soup with toast', '1 bowl, 2 slices', 290, 15, 48, 4, 30, 'vegan', 'd', 'bowl'),

  // Lunch and dinner, vegetarian
  f('curd-rice', 'Curd rice', '1 bowl', 320, 9, 54, 8, 30, 'vegetarian', 'ld', 'bowl'),
  f('kadhi-rice', 'Kadhi and rice', '1 plate', 400, 11, 64, 11, 40, 'vegetarian', 'ld', 'plate'),
  f('paneer-bhurji', 'Paneer bhurji with rotis', '2 rotis', 490, 26, 38, 26, 90, 'vegetarian', 'ld', 'thali', 'after'),
  f('palak-paneer', 'Palak paneer with rotis', '2 rotis', 460, 22, 40, 24, 90, 'vegetarian', 'ld', 'thali', 'after'),
  f('matar-paneer', 'Matar paneer and rice', '1 plate', 530, 21, 66, 20, 90, 'vegetarian', 'ld', 'plate'),
  f('paneer-tikka', 'Paneer tikka with salad', '150 g', 370, 26, 11, 25, 120, 'vegetarian', 'd', 'plate', 'after'),
  f('dal-makhani', 'Dal makhani with rotis', '2 rotis', 480, 17, 58, 20, 70, 'vegetarian', 'ld', 'thali'),
  f('veg-thali', 'Vegetarian thali', '1 thali', 680, 22, 102, 20, 100, 'vegetarian', 'l', 'plate'),
  f('curd-dal-roti', 'Dal, rotis and a bowl of curd', '2 rotis', 460, 21, 65, 12, 50, 'vegetarian', 'ld', 'thali', 'after'),
  f('besan-kadhi-roti', 'Kadhi with rotis', '2 rotis', 350, 12, 50, 11, 35, 'vegetarian', 'ld', 'thali'),

  // Lunch and dinner with eggs, fish and meat
  f('egg-curry', 'Egg curry and rice', '2 eggs', 500, 20, 60, 20, 60, 'eggs', 'ld', 'egg', 'after'),
  f('egg-fried-rice', 'Egg fried rice', '1 plate', 460, 16, 62, 16, 60, 'eggs', 'ld', 'egg'),
  f('egg-roll', 'Egg roll', '1 roll', 380, 14, 42, 17, 50, 'eggs', 'lds', 'bread'),
  f('chicken-curry', 'Chicken curry and rice', '1 plate', 540, 35, 58, 18, 120, 'non_vegetarian', 'ld', 'meat', 'after'),
  f('chicken-roti', 'Chicken curry with rotis', '2 rotis', 480, 36, 38, 20, 120, 'non_vegetarian', 'ld', 'meat', 'after'),
  f('grilled-chicken', 'Grilled chicken with salad', '150 g', 290, 43, 8, 9, 120, 'non_vegetarian', 'ld', 'meat', 'after'),
  f('chicken-biryani', 'Chicken biryani', '1 plate', 620, 30, 74, 22, 150, 'non_vegetarian', 'ld', 'meat'),
  f('fish-curry', 'Fish curry and rice', '1 plate', 480, 31, 58, 13, 130, 'non_vegetarian', 'ld', 'meat', 'after'),
  f('grilled-fish', 'Grilled fish with vegetables', '150 g', 260, 33, 11, 9, 150, 'non_vegetarian', 'd', 'meat', 'after'),
  f('keema-roti', 'Chicken keema with rotis', '2 rotis', 500, 36, 38, 22, 120, 'non_vegetarian', 'ld', 'meat', 'after'),
  f('tuna-sandwich', 'Tuna sandwich', '1 sandwich', 310, 25, 32, 9, 110, 'non_vegetarian', 'ls', 'toast', 'after'),

  // Snacks and drinks
  f('banana', 'Banana', '1 medium', 105, 1.3, 25, 0.4, 7, 'vegan', 's', 'fruit', 'before'),
  f('two-bananas', 'Bananas', '2 medium', 210, 2.6, 50, 0.8, 14, 'vegan', 's', 'fruit', 'before'),
  f('apple', 'Apple', '1 medium', 95, 0.5, 23, 0.3, 25, 'vegan', 's', 'fruit', 'before'),
  f('papaya', 'Papaya', '1 bowl', 65, 0.7, 15, 0.4, 20, 'vegan', 'bs', 'fruit'),
  f('dates', 'Dates', '4 dates', 110, 1, 27, 0.1, 15, 'vegan', 's', 'fruit', 'before'),
  f('mango', 'Mango', '1 medium', 135, 1.8, 31, 0.8, 30, 'vegan', 's', 'fruit', 'before'),
  f('roasted-chana', 'Roasted chana', '1 handful, 40 g', 150, 8, 23, 2.5, 8, 'vegan', 's', 'snack'),
  f('peanuts', 'Roasted peanuts', '1 handful, 30 g', 175, 8, 5, 14.5, 7, 'vegan', 's', 'snack'),
  f('almonds', 'Almonds', '15 almonds', 105, 4, 4, 9, 18, 'vegan', 's', 'snack'),
  f('makhana', 'Roasted makhana', '1 bowl', 130, 3, 23, 3, 25, 'vegan', 's', 'snack'),
  f('boiled-chana', 'Boiled chana chaat', '1 bowl', 200, 10, 33, 3.5, 20, 'vegan', 's', 'bowl', 'after'),
  f('peanut-chikki', 'Peanut chikki', '1 piece', 155, 4, 17, 8, 10, 'vegan', 's', 'snack', 'before'),
  f('sweet-potato', 'Boiled sweet potato', '1 medium', 125, 2, 28, 0.2, 15, 'vegan', 's', 'snack', 'before'),
  f('sattu', 'Sattu drink', '1 glass', 160, 9, 26, 2.5, 10, 'vegan', 'bs', 'drink', 'after'),
  f('soy-milk', 'Soy milk', '1 glass', 110, 8, 8, 5, 30, 'vegan', 's', 'drink', 'after'),
  f('coconut-water', 'Coconut water', '1 coconut', 50, 1, 11, 0.4, 45, 'vegan', 's', 'drink'),
  f('milk', 'Milk', '1 glass, 250 ml', 155, 8, 12, 8, 16, 'vegetarian', 'bs', 'drink', 'after'),
  f('banana-shake', 'Banana milkshake', '1 glass', 260, 9, 39, 8, 30, 'vegetarian', 'bs', 'drink', 'after'),
  f('curd', 'Curd', '1 bowl, 200 g', 125, 7, 10, 6.5, 18, 'vegetarian', 'ls', 'bowl'),
  f('greek-yogurt', 'Greek yogurt with fruit', '1 bowl', 170, 13, 21, 3.5, 60, 'vegetarian', 'bs', 'bowl', 'after'),
  f('lassi', 'Sweet lassi', '1 glass', 200, 7, 30, 6, 30, 'vegetarian', 's', 'drink'),
  f('buttermilk', 'Buttermilk', '1 glass', 40, 2.5, 4.5, 1.2, 10, 'vegetarian', 's', 'drink'),
  f('paneer-cubes', 'Paneer cubes', '75 g', 210, 14, 3, 16, 40, 'vegetarian', 's', 'snack', 'after'),
  f('whey', 'Whey protein in water', '1 scoop', 120, 24, 3, 1.5, 70, 'vegetarian', 's', 'drink', 'after'),
  f('masala-chai', 'Masala chai with sugar', '1 cup', 80, 2, 11, 3, 10, 'vegetarian', 'bs', 'drink'),
  f('samosa', 'Samosa', '1 piece', 260, 4, 28, 14.5, 15, 'vegan', 's', 'snack'),
  f('vada-pav', 'Vada pav', '1 piece', 300, 7, 42, 11.5, 20, 'vegan', 's', 'snack'),
  f('biscuits', 'Biscuits', '4 biscuits', 130, 2, 20, 4.5, 6, 'vegetarian', 's', 'snack'),
];

export const FOOD_BY_ID = new Map(FOODS.map((food) => [food.id, food]));

const ORDER: Record<FoodClass, number> = { vegan: 0, vegetarian: 1, eggs: 2, non_vegetarian: 3 };
const EATS: Record<Diet, number> = { vegan: 0, vegetarian: 1, eggs: 2, non_vegetarian: 3 };
export const fitsDiet = (food: Food, diet: Diet) => ORDER[food.fits] <= EATS[diet];
