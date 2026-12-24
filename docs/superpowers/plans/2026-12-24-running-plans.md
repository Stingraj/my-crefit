# Running plans Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Running plans on chosen weekdays, today's run on Today, weekly goal, monthly challenges, badges and shoe mileage.

**Architecture:** What the user chose (plan, goal, challenge, shoes) is stored and synced. Everything about progress is calculated by pure functions in `src/domain` from saved sets and the phone's date. Screens only show those results.

**Tech Stack:** Expo 58, TypeScript, SQLite, Supabase, Jest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-running-plans-design.md`

## Global Constraints

- Progress is never stored. Editing or deleting a run corrects plan, goal, challenge, badge and shoe.
- A run belongs to `training_sets.day`, the phone's date when the session started.
- Weeks run Monday to Sunday (`weekOf`). Dates go through `src/domain/dates.ts` only.
- 5 km: 8 weeks. 10 km: 9 weeks. Half: 12 weeks, at least 3 days. 2 to 4 running days.
- A run counts from 80% of the plan; the race itself from 98% of its distance in one run.
- Shoe reminder at 700 km by default. No new dependencies.

## Review Focus

- A run typed in without a time, against a plan in minutes (and the reverse): still counts, compared at 8 minutes per km.
- Running days changed in the middle of a plan: earlier weeks keep their result.
- Two phones each choosing a goal, challenge or current pair: the newest wins, nothing is counted twice.
- A run dated "tomorrow" after flying west: counts once, on its own date.
- Strength done in the morning of a running day: the run is still offered.

---

### Task 1: Plans and their position

**Files:** Create `src/content/runPlans.ts`, `src/domain/running.ts`, `src/domain/runPlan.ts`, `tests/support/zones.js`, `tests/runPlan.test.ts`. Modify `src/content/library.ts` (adds `run-long`).

**Interfaces (produces):**
- `RACES: Record<RaceId, RacePlan>`, `RaceId = '5k' | '10k' | 'half'`, `Workout = PlanItem & { title: string; unit: 'seconds' | 'metres'; race?: boolean }`
- `runsOf(sets, library): Run[]`, `Run = { session_id, day, metres, seconds, longest, like: { metres, seconds } }`
- `planState(plan: RunPlan, runs: Run[], today: Day): PlanState` with `status: 'waiting' | 'active' | 'finished'`, `week`, `runs: PlannedRun[]`, `changed: 'repeat' | 'back' | 'race' | null`, `finish: Day`
- `runToday(history): RunDay | null` with `due`, `doneToday`, `catchUp`, `next`, `paused`
- `travel(zone)` in tests that use the `zones` environment

- [ ] Write failing tests: weekday placement; missed one / most / two empty weeks / long break; run on another day; 23:50 to 00:20; Sunday to Monday; Kolkata, New York, Auckland, both clock changes, flights east and west; first week cut short; changed days; finish.
- [ ] Run `npx jest runPlan`, expect failures. Implement. Run again, expect pass. Commit.

### Task 2: Weekly goal, challenges, badges, shoes

**Files:** Extend `src/domain/running.ts`; create `src/domain/rewards.ts`, `tests/rewards.test.ts`.

**Interfaces (produces):** `goalOn(goals, day): number | null`, `distanceIn(runs, from, to): number`, `suggestGoal(...)`, `challengeState(challenge, runs, today)`, `suggestTarget(kind, runs, today)`, `badges(history): Badge[]`, `shoeMetres(shoe, sessions, sets, library)`, `currentShoe(shoes)`

- [ ] Failing tests: goal change keeps earlier weeks; month ends at midnight; leap February; badge disappears when its run is corrected; shoe total after moving and deleting a run. Implement, pass, commit.

### Task 3: Storage and sync

**Files:** Modify `src/db/schema.ts`, `src/db/repo.ts`, `src/db/index.ts`, `src/lib/history.ts`; create `supabase/migrations/20261224090000_running.sql`; extend `tests/storage.test.ts`, `tests/sync.test.ts`, `tests/supabase/access.test.ts`.

**Interfaces (produces):** tables `shoes`, `run_plans`, `distance_goals`, `run_challenges`, column `training_sessions.shoe_id`; repo `running()`, `startRunPlan`, `changeRunDays`, `endRunPlan`, `saveWeeklyGoal`, `saveChallenge`, `deleteChallenge`, `saveShoe`, `wearShoe`, `retireShoe`, `deleteShoe`, `setSessionShoe`.

- [ ] Failing tests, implement, pass, commit.

### Task 4: The coach

**Files:** Modify `src/domain/today.ts`, `tests/coach.test.ts`.

- [ ] Failing tests: run day; strength first; other days leave running out; paused plan; training days left after the runs. Implement, pass, commit.

### Task 5: Screens

**Files:** Create `src/components/RunCard.tsx`, `src/components/RunExtras.tsx`, `src/app/running/{index,plan,goal,challenge,badges,shoe}.tsx`. Modify Today, Train, session player, session review, `_layout.tsx`, category page.

- [ ] Build, `npm run typecheck`, then `e2e/running.js` with a fixed browser clock and time zone: set up a plan, do today's run, miss a week, cross midnight, change time zone, goal, challenge, badge, shoes, restart, dark look. Commit.

### Task 6: Check and write up

- [ ] Whole suite in four time zones, old walk-throughs, database access tests if a local database can run here. Update README and STATUS. Fresh review of the branch. Push, draft pull request.
