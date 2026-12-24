# Food and shopping: how it is built

Spec: `docs/superpowers/specs/2026-12-24-food-and-shopping-design.md`

| Part | Where | Proven by |
|---|---|---|
| Ingredients and recipes | `src/content/ingredients.ts`, `src/content/foods.ts` | `tests/food.test.ts` |
| Your foods and prices on top of them | `src/domain/kitchen.ts` | `tests/food.test.ts` |
| Target with real training | `src/domain/energy.ts` | `tests/food.test.ts` |
| Ideas and swaps | `src/domain/food.ts` | `tests/food.test.ts`, `tests/daily.test.ts` |
| Plan and list | `src/domain/shopping.ts` | `tests/food.test.ts` |
| Storage and sync: own foods, prices, planned meals, shopping marks | `src/db`, `supabase/migrations/20261224120000_food_and_shopping.sql` | `tests/storage.test.ts`, `npm run test:db` |
| Coach answers with the same numbers | `src/domain/chat.ts` | `tests/chat.test.ts` |
| Screens | `src/app/(tabs)/food.tsx`, `src/app/food` | `node e2e/food.js` |

## Merging

This adds one step to the phone database and one migration in Supabase. Other open branches add steps too. Keep all of them, and put this one after those that are already released.
