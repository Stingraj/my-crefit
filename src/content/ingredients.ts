/** What someone has to eat for this to fit. */
export type FoodClass = 'vegan' | 'vegetarian' | 'eggs' | 'non_vegetarian';
export type Aisle = 'grains' | 'pulses' | 'dairy' | 'eggs_meat' | 'vegetables' | 'fruit' | 'nuts' | 'other';

export const AISLES: { value: Aisle; label: string }[] = [
  { value: 'vegetables', label: 'Vegetables' }, { value: 'fruit', label: 'Fruit' }, { value: 'dairy', label: 'Milk, curd and paneer' }, { value: 'eggs_meat', label: 'Eggs, chicken and fish' },
  { value: 'grains', label: 'Rice, flour and bread' }, { value: 'pulses', label: 'Dal and beans' }, { value: 'nuts', label: 'Nuts and dry fruit' }, { value: 'other', label: 'Oil, sugar and more' },
];

export type Ingredient = {
  id: string; name: string;
  /** Other names people search for, Hindi too. */
  also: string;
  /** Energy and nutrients of 100 g, raw and without peel or bones. */
  kcal: number; protein: number; carbs: number; fat: number;
  fits: FoodClass; aisle: Aisle;
  /** What a shop usually sells: grams, millilitres, or pieces for food that is counted. */
  pack: number;
  /** Rupees for one pack. An estimate until the user enters their own. */
  price: number;
  /** How much of the weight you pay for can be eaten. */
  edible: number;
  /** Set for food that is counted. `grams` is the part of one piece that can be eaten. */
  piece?: { one: string; many: string; grams: number };
  /** Grams in one millilitre, for what is sold by volume. */
  liquid?: number;
  /**
   * Where the nutrients come from: the number of the food in the USDA National Nutrient Database for Standard Reference,
   * release 28 (public domain). `near` is the closest food in it, for Indian food it doesn't have. No number: an estimate from usual recipes.
   */
  usda?: string; near?: boolean;
};

type Extra = Partial<Pick<Ingredient, 'edible' | 'piece' | 'liquid' | 'usda' | 'near'>>;
const i = (id: string, name: string, also: string, nutrients: [kcal: number, protein: number, carbs: number, fat: number], fits: FoodClass, aisle: Aisle, pack: number, price: number, extra: Extra = {}): Ingredient => ({
  id, name, also, kcal: nutrients[0], protein: nutrients[1], carbs: nutrients[2], fat: nutrients[3], fits, aisle, pack, price, edible: 1, ...extra,
});
const piece = (one: string, many: string, grams: number) => ({ one, many, grams });

export const INGREDIENTS: Ingredient[] = [
  i('rice', 'Rice', 'chawal bhaat', [365, 7.13, 79.95, 0.66], 'vegan', 'grains', 1000, 60, { usda: '20444' }),
  i('atta', 'Wheat flour (atta)', 'gehu roti chapati phulka', [340, 13.21, 71.97, 2.5], 'vegan', 'grains', 1000, 48, { usda: '20080' }),
  i('ragi', 'Ragi flour', 'nachni finger millet', [382, 10.75, 75.12, 4.25], 'vegan', 'grains', 500, 38, { usda: '20647', near: true }),
  i('poha', 'Poha', 'chivda aval flattened rice', [365, 7.13, 79.95, 0.66], 'vegan', 'grains', 500, 36, { usda: '20444', near: true }),
  i('rava', 'Rava (sooji)', 'suji semolina', [360, 12.68, 72.83, 1.05], 'vegan', 'grains', 500, 32, { usda: '20466' }),
  i('dalia', 'Dalia', 'broken wheat bulgur', [342, 12.29, 75.87, 1.33], 'vegan', 'grains', 500, 38, { usda: '20012' }),
  i('oats', 'Rolled oats', 'jai', [379, 13.15, 67.7, 6.52], 'vegan', 'grains', 500, 95, { usda: '08120' }),
  i('bread', 'Whole wheat bread', 'brown bread toast slice', [252, 12.45, 42.71, 3.5], 'vegan', 'grains', 400, 50, { usda: '18075' }),

  i('toor-dal', 'Toor dal', 'arhar tur pigeon pea', [343, 21.7, 62.78, 1.49], 'vegan', 'pulses', 500, 85, { usda: '16101' }),
  i('moong-dal', 'Moong dal', 'mung', [347, 23.86, 62.62, 1.15], 'vegan', 'pulses', 500, 68, { usda: '16080' }),
  i('masoor-dal', 'Masoor dal', 'red lentil', [358, 23.91, 63.1, 2.17], 'vegan', 'pulses', 500, 52, { usda: '16144' }),
  i('urad-dal', 'Urad dal', 'black gram', [341, 25.21, 58.99, 1.64], 'vegan', 'pulses', 500, 72, { usda: '16083' }),
  i('moong', 'Whole moong', 'green gram sprouts', [347, 23.86, 62.62, 1.15], 'vegan', 'pulses', 500, 65, { usda: '16080' }),
  i('chole', 'Chickpeas (kabuli chana)', 'chana chole chhole', [378, 20.47, 62.95, 6.04], 'vegan', 'pulses', 500, 75, { usda: '16056' }),
  i('kala-chana', 'Black chana', 'bengal gram kala chana', [378, 20.47, 62.95, 6.04], 'vegan', 'pulses', 500, 50, { usda: '16056', near: true }),
  i('roasted-chana', 'Roasted chana', 'bhuna chana', [378, 20.47, 62.95, 6.04], 'vegan', 'pulses', 200, 36, { usda: '16056', near: true }),
  i('rajma', 'Rajma', 'kidney bean', [337, 22.53, 61.29, 1.06], 'vegan', 'pulses', 500, 80, { usda: '16032' }),
  i('lobia', 'Lobia', 'black eyed pea chawli', [336, 23.52, 60.03, 1.26], 'vegan', 'pulses', 500, 65, { usda: '16062' }),
  i('besan', 'Besan', 'gram flour chickpea', [387, 22.39, 57.82, 6.69], 'vegan', 'pulses', 500, 55, { usda: '16157' }),
  i('sattu', 'Sattu', 'roasted gram flour', [387, 22.39, 57.82, 6.69], 'vegan', 'pulses', 500, 75, { usda: '16157', near: true }),
  i('soya', 'Soya chunks', 'soy nutrela meal maker', [327, 51.46, 33.92, 1.22], 'vegan', 'pulses', 200, 50, { usda: '16117', near: true }),
  i('tofu', 'Tofu', 'soya paneer', [144, 17.27, 2.78, 8.72], 'vegan', 'pulses', 200, 75, { usda: '16426' }),

  i('milk', 'Milk', 'doodh dudh', [61, 3.15, 4.8, 3.25], 'vegetarian', 'dairy', 500, 31, { usda: '01077', liquid: 1.03 }),
  i('soy-milk', 'Soy milk', 'soya doodh', [54, 3.27, 6.28, 1.75], 'vegan', 'dairy', 200, 30, { usda: '16120', liquid: 1.03 }),
  i('curd', 'Curd', 'dahi yogurt yoghurt', [61, 3.47, 4.66, 3.25], 'vegetarian', 'dairy', 400, 38, { usda: '01116' }),
  i('greek-yogurt', 'Greek yogurt', 'hung curd yoghurt', [97, 9, 3.98, 5], 'vegetarian', 'dairy', 400, 160, { usda: '01293' }),
  i('paneer', 'Paneer', 'cottage cheese', [310, 20.38, 2.53, 24.31], 'vegetarian', 'dairy', 200, 88, { usda: '01229', near: true }),
  i('butter', 'Butter', 'makhan', [717, 0.85, 0.06, 81.11], 'vegetarian', 'dairy', 100, 60, { usda: '01145' }),

  i('egg', 'Eggs', 'anda ande', [143, 12.56, 0.72, 9.51], 'eggs', 'eggs_meat', 6, 45, { usda: '01123', piece: piece('egg', 'eggs', 50) }),
  i('chicken', 'Chicken, boneless', 'murgh murg', [120, 22.5, 0, 2.62], 'non_vegetarian', 'eggs_meat', 500, 185, { usda: '05062' }),
  i('chicken-mince', 'Chicken mince', 'keema kheema', [143, 17.44, 0.04, 8.1], 'non_vegetarian', 'eggs_meat', 500, 190, { usda: '05332' }),
  i('fish', 'Rohu or other fish, cleaned', 'machli machhi rohu', [127, 17.83, 0, 5.6], 'non_vegetarian', 'eggs_meat', 500, 170, { usda: '15008', near: true, edible: 0.85 }),
  i('tuna', 'Tuna in water', 'canned fish machli', [86, 19.44, 0, 0.96], 'non_vegetarian', 'eggs_meat', 185, 170, { usda: '15121', edible: 0.7 }),

  i('onion', 'Onions', 'pyaz kanda', [40, 1.1, 9.34, 0.1], 'vegan', 'vegetables', 500, 20, { usda: '11282', edible: 0.9 }),
  i('tomato', 'Tomatoes', 'tamatar', [18, 0.88, 3.89, 0.2], 'vegan', 'vegetables', 500, 20, { usda: '11529', edible: 0.91 }),
  i('potato', 'Potatoes', 'aloo alu batata', [77, 2.05, 17.49, 0.09], 'vegan', 'vegetables', 500, 15, { usda: '11352', edible: 0.85 }),
  i('spinach', 'Spinach', 'palak', [23, 2.86, 3.63, 0.39], 'vegan', 'vegetables', 250, 15, { usda: '11457', edible: 0.72 }),
  i('cauliflower', 'Cauliflower', 'gobi gobhi phool', [25, 1.92, 4.97, 0.28], 'vegan', 'vegetables', 500, 28, { usda: '11135', edible: 0.6 }),
  i('okra', 'Bhindi', 'okra lady finger', [33, 1.93, 7.45, 0.19], 'vegan', 'vegetables', 250, 18, { usda: '11278', edible: 0.86 }),
  i('peas', 'Green peas', 'matar mutter', [81, 5.42, 14.45, 0.4], 'vegan', 'vegetables', 200, 32, { usda: '11304' }),
  i('carrot', 'Carrots', 'gajar', [41, 0.93, 9.58, 0.24], 'vegan', 'vegetables', 250, 14, { usda: '11124', edible: 0.89 }),
  i('beans', 'French beans', 'green beans', [31, 1.83, 6.97, 0.22], 'vegan', 'vegetables', 250, 20, { usda: '11052', edible: 0.88 }),
  i('capsicum', 'Capsicum', 'shimla mirch bell pepper', [20, 0.86, 4.64, 0.17], 'vegan', 'vegetables', 250, 20, { usda: '11333', edible: 0.82 }),
  i('cucumber', 'Cucumber', 'kheera kakdi', [15, 0.65, 3.63, 0.11], 'vegan', 'vegetables', 250, 12, { usda: '11205', edible: 0.97 }),
  i('sweet-potato', 'Sweet potatoes', 'shakarkand', [86, 1.57, 20.12, 0.05], 'vegan', 'vegetables', 500, 32, { usda: '11507', edible: 0.72 }),
  i('coriander', 'Fresh coriander', 'dhania cilantro', [23, 2.13, 3.67, 0.52], 'vegan', 'vegetables', 50, 10, { usda: '11165' }),
  i('ginger', 'Ginger', 'adrak', [80, 1.82, 17.77, 0.75], 'vegan', 'vegetables', 100, 14, { usda: '11216', edible: 0.93 }),
  i('garlic', 'Garlic', 'lahsun lehsun', [149, 6.36, 33.06, 0.5], 'vegan', 'vegetables', 100, 22, { usda: '11215', edible: 0.87 }),
  i('chilli', 'Green chillies', 'hari mirch', [40, 2, 9.46, 0.2], 'vegan', 'vegetables', 50, 6, { usda: '11670' }),
  i('lemon', 'Lemons', 'nimbu', [29, 1.1, 9.32, 0.3], 'vegan', 'vegetables', 2, 10, { usda: '09150', piece: piece('lemon', 'lemons', 40) }),

  i('banana', 'Bananas', 'kela', [89, 1.09, 22.84, 0.33], 'vegan', 'fruit', 1, 6, { usda: '09040', piece: piece('banana', 'bananas', 118) }),
  i('apple', 'Apples', 'seb', [52, 0.26, 13.81, 0.17], 'vegan', 'fruit', 1, 25, { usda: '09003', piece: piece('apple', 'apples', 182) }),
  i('papaya', 'Papaya', 'papita', [43, 0.47, 10.82, 0.26], 'vegan', 'fruit', 500, 32, { usda: '09226', edible: 0.62 }),
  i('mango', 'Mangoes', 'aam', [60, 0.82, 14.98, 0.38], 'vegan', 'fruit', 1, 30, { usda: '09176', piece: piece('mango', 'mangoes', 220) }),
  i('coconut-water', 'Fresh coconut for its water', 'nariyal pani', [19, 0.72, 3.71, 0.2], 'vegan', 'fruit', 1, 45, { usda: '12119', piece: piece('coconut', 'coconuts', 260) }),

  i('peanuts', 'Peanuts', 'moongfali groundnut', [567, 25.8, 16.13, 49.24], 'vegan', 'nuts', 200, 38, { usda: '16087' }),
  i('peanut-butter', 'Peanut butter', 'moongfali', [598, 22.21, 22.31, 51.36], 'vegan', 'nuts', 350, 160, { usda: '16398' }),
  i('almonds', 'Almonds', 'badam', [579, 21.15, 21.55, 49.93], 'vegan', 'nuts', 100, 95, { usda: '12061' }),
  i('makhana', 'Makhana', 'fox nut lotus seed phool', [332, 15.41, 64.47, 1.97], 'vegan', 'nuts', 100, 110, { usda: '12013' }),
  i('dates', 'Dates', 'khajur', [282, 2.45, 75.03, 0.39], 'vegan', 'nuts', 200, 65, { usda: '09087', edible: 0.9 }),

  i('oil', 'Cooking oil', 'tel', [884, 0, 0, 100], 'vegan', 'other', 500, 78, { usda: '04044', liquid: 0.92 }),
  i('sugar', 'Sugar', 'cheeni shakkar', [387, 0, 99.98, 0], 'vegan', 'other', 500, 24, { usda: '19335' }),
  i('jaggery', 'Jaggery', 'gud gur', [380, 0.12, 98.09, 0], 'vegan', 'other', 500, 38, { usda: '19334', near: true }),
  i('tea', 'Tea leaves', 'chai patti', [0, 0, 0, 0], 'vegan', 'other', 100, 42),
  i('whey', 'Whey protein powder', 'protein powder', [352, 78.13, 6.25, 1.56], 'vegetarian', 'other', 1000, 2200, { usda: '14066' }),
  // Bought ready to eat. Recipes differ from shop to shop.
  i('samosa', 'Samosas', '', [260, 4, 28, 14.5], 'vegan', 'other', 1, 15, { piece: piece('samosa', 'samosas', 100) }),
  i('vada-pav', 'Vada pav', 'batata vada', [200, 4.7, 28, 7.7], 'vegan', 'other', 1, 20, { piece: piece('vada pav', 'vada pav', 150) }),
  i('biscuits', 'Milk biscuits', 'glucose marie cookies', [446, 7.6, 71.73, 13.77], 'vegetarian', 'other', 75, 10, { usda: '18223', near: true }),
];

export const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((x) => [x.id, x]));
