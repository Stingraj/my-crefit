# Activity history Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A history of all activities with totals and running records, and runs that count for the level and the coach.

**Architecture:** Two new pure modules calculate everything from saved rows: `runs.ts` (what counts as a run, records, level evidence) and `activities.ts` (filters, totals, comparison). Screens only show their results. GPS stretches enter through `efforts`, a map from set id to best times.

**Tech Stack:** Expo, React Native, TypeScript, SQLite, Jest, Playwright.

**Merged differently:** see “As merged into version 0.11.0” in the spec. The names of files and functions below are those of the original branch.

**Spec:** `docs/superpowers/specs/2026-12-24-activity-history-design.md`

## Global Constraints
- Nothing calculated is stored. Best times: 1000, 5000 and 10000 metres. Typed match: distance to distance × 1.05.
- Copy: short plain sentences, "Not yet" for a missing record. No new dependencies.

## Review Focus
- A run typed without a time: counts for distance and longest run, never for a best time.
- A session with a run and strength work: its distance is counted once, its time is never counted twice.
- A run moved to another day or year: leaves the old period and enters the new one.
- An own exercise in the running category: counts as a run for the coach's rest rule and the totals.
- Deleting the only run: records go back to "Not yet", History stays usable.

### Task 1: Runs, records and level evidence
**Files:** Create `src/domain/runs.ts`, `tests/runs.test.ts`. Modify `src/domain/today.ts`, `src/app/exercise/[id].tsx`.
**Produces:** `type Efforts = Partial<Record<'1000' | '5000' | '10000', number>>`; `isRun(e)`; `proof(step, sets, library): TrainingSet[]`; `runRecords(history): RunRecords` with `longest` and `best[distance]`, each `{ value, day, open } | null`; `runFacts(history): Fact[]`.
- [x] Failing tests: 6 km easy run counts for 5 km, not 10 km; 10 km for both; 2 × 2.5 km, a sprint, an interval and a walk-and-run do not; typed match at 5000, 5250 and not 5251 or 4999; no time, no best; GPS stretch beats the typed rule; Body Check 1 km counts unless it hurt; earliest of equals wins.
- [x] Implement, use `proof` in `allProgress`, `decide` and the exercise record. Run `npx jest tests/runs.test.ts tests/coach.test.ts`: PASS. Commit.

### Task 2: Training time follows a corrected time
**Files:** Modify `src/domain/today.ts`, `src/app/log.tsx`. Test in `tests/coach.test.ts`.
**Produces:** `followTime(session: { minutes: number; seconds: number } | null, sets): number`.
- [x] Failing tests: 60 to 30 minutes gives 30; a 45 minute workout with a run cut from 20 to 10 minutes gives 35; a new timed run gives its own time; anything else new gives 30. Implement. Commit.

### Task 3: Activities, filters and totals
**Files:** Create `src/domain/activities.ts`, `tests/activities.test.ts`. Modify `src/domain/stats.ts` (`stretchBefore(period, today, back)`).
**Produces:** `type Filter = 'all' | 'run' | 'skate' | 'workout'`; `activities(history, filter, from, to): Activity[]`; `sumUp(list): { count, metres, seconds }`; `compareText(now, then, period, back, filter)`.
- [x] Failing tests: filters, a mixed session split without double time, newest first, totals equal to Progress, comparison wording. Implement. Commit.

### Task 4: Edits and deletes correct everything
**Files:** Create `tests/runHistory.test.ts`.
- [x] On the real storage code: snapshot all totals, records, levels, coach message and streak. Edited history equals one that was right from the start; deleted history equals one without the run; moving a run to last year moves its totals. Commit.

### Task 5: Screens
**Files:** Create `src/app/history.tsx`, `e2e/history.js`. Modify `src/app/(tabs)/progress.tsx`, `README.md`, `docs/STATUS.md`.
- [x] Build, type check, walk through in the browser: type a run, see totals, records and level, edit it, delete it. Look at the screenshots in light and dark. Commit.

### Task 6: GPS runs
- [x] When the GPS work is pushed: merge it, fill `efforts` from uncorrected recorded runs, use these record rules on its screens (its own list of runs stays), repeat Task 4 with a recorded run, and record, edit and delete a simulated run in the browser. Commit.
