# Orange redesign and Mo: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Ship the orange look, the 3D coach Mo, workouts, food, sleep, chat and charts in the existing MOTION app.

**Architecture:** Rules stay in `src/domain` as pure tested functions over rows from `src/db`. Mo is a renderer-independent three.js scene in `src/mo`, shown by one `<Mo>` component. Screens use only `src/design`.

**Tech Stack:** Expo 58, React Native 0.88, SQLite, three.js + expo-gl, react-native-svg, reanimated, gesture-handler, Supabase edge function.

**Spec:** `docs/superpowers/specs/2026-12-23-orange-redesign-and-mo-design.md`

## Global Constraints

- Works offline and as a guest. Existing rows survive the new schema version.
- Any number the coach says comes from a saved row or a fixed rule.
- Text contrast at least 4.5:1, or 3:1 at 19 px bold and larger. Touch targets at least 44 px.
- Every animation stops with "reduce motion". Every control has a label and a role.
- Every synced table has owner-only row security.

## Review Focus

- A night that crosses midnight, or one that doesn't (bed 00:30, awake 07:00): length must be right for both. (Task 2)
- An existing phone database at version 1: upgrades with all rows kept. (Task 1)
- A budget too small for any meal: no crash, never over budget, says so. (Task 2)
- Chat with pain or chest pain words mixed into a training question: safety answer wins. (Task 4)
- An AI reply with an invented number, or no internet: the rule-based answer is shown. (Task 4)

## Tasks

### Task 1: Storage
Files: `src/db/schema.ts`, `src/db/repo.ts`, `src/db/index.ts`, `supabase/migrations/*_coach.sql`, `tests/storage.test.ts`
Produces: profile fields `height_cm, weight_kg, birth_year, sex, food_goal, coach_name, sleep_goal_min, wake_time`; `training_sets.kg`; tables `sleep_logs(day, bed_time, wake_time, quality)`, `meal_logs(day, meal, food_id, name, servings, kcal, protein, carbs, fat)`, `weight_logs(day, kg)`, `chat_messages(role, body, card, source)`; repo methods `sleep()`, `saveSleep()`, `deleteSleep()`, `meals()`, `addMeal()`, `deleteMeal()`, `weights()`, `saveWeight()`, `chat()`, `addChat()`, `clearChat()`, `waterLogs()`.
- [ ] Test: a version 1 file opens, keeps its rows and gets the new columns
- [ ] Test: saving a night twice keeps one row; deletes hide rows; export holds all tables
- [ ] Implement, run, commit

### Task 2: Rules for sleep, food, workouts
Files: `src/domain/sleep.ts`, `src/domain/food.ts`, `src/domain/workouts.ts`, `src/domain/charts.ts`, `src/content/exercises.ts`, `src/content/workouts.ts`, `src/content/foods.ts`, `src/domain/today.ts`, tests for each
Produces: `sleepMinutes(bed, wake)`, `cyclesOf(min)`, `readiness(night)`, `bedtimeFor(wake, goal)`, `energyTarget(profile, trainingKcal)`, `suggestMeals(...)`, `buildWorkout(def, history)`, `workoutKcal()`, `recordToBeat()`, `buckets(range, today)`.
- [ ] Tests from Review Focus and the spec's rules, then implement, run, commit

### Task 3: Mo
Files: `src/mo/{model,moves,stage}.ts`, `src/mo/Mo.tsx`, `src/mo/MoView(.web).tsx`, `scripts/mo.js`, `assets/mo/*`
Produces: `<Mo move mood size talking onPress live />`, still pictures for every move, `assets/mo/mo.glb`.
- [ ] Test: every move used by content exists, and joints stay finite and above the floor
- [ ] Build, look at renders of every move, fix, commit

### Task 4: Chat rules and the AI function
Files: `src/domain/chat.ts`, `src/lib/ai.ts`, `supabase/functions/coach/index.ts`, `tests/chat.test.ts`
Produces: `reply(text, history): ChatReply`, `coachFacts(history): string[]`, `numbersAreKnown(reply, facts, question): boolean`.
- [ ] Tests for each topic, safety first, invented numbers rejected; implement, run, commit

### Task 5: Design system and tabs
Files: `src/design/{tokens,theme,ui,motion,charts}.tsx`, `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`
- [ ] Contrast test over tokens; implement; commit

### Task 6: Screens
Today, "+" sheet, Train, workout page, session, Coach, Food, add food, Sleep, Progress, Mo's page, onboarding, profile. Then the older pages on the new parts.
- [ ] Walk through every page at phone size, light and dark, fix what looks wrong, commit

### Task 7: Figma, documents, checks
- [ ] Main screens and colours in a Figma file
- [ ] `e2e/phase1.js` updated and passing, `e2e/coach.js` new
- [ ] `npm run typecheck`, `npm test`, `npm run test:db`, Android bundle and build
- [ ] README, STATUS, PLAN updated; push; pull request
