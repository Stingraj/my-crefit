# Activity history and running records

Approved on 24 December 2026.

## Why
Recorded runs should count everywhere. Today a 6 km "Easy run" adds to the running distance, but not to the running level, and there is no place to look back over a week, a month or a year.

## What it does
- **History**, opened from Progress, replaces the session list there. Week, Month and Year with arrows to step through periods. Filters: All, Runs, Skates, Workouts. A totals line, a comparison with the same stretch of the period before, and the list.
- **Running records**, all time: longest run, best 1 km, 5 km and 10 km. Each opens the run it came from.
- **Level and coach**: a run counts for every distance step it reaches.

## Rules
1. Level: a single run that reaches the distance of a step counts for that step, even with a pause. Walk-and-run, sprints and intervals count only for their own step. Two short runs never add up to one long one.
2. Coach: the same rule. "Why this?" shows the distance this week and the longest run.
3. Best times: the fastest stretch of a GPS run. A typed run counts when its distance is at most 5% over (5 to 5.25 km for the 5 km), with its full time. The Body Check 1 km counts for the 1 km. The first of two equal results keeps the record.
4. A GPS run whose distance or time was corrected by hand is treated as a typed run.
5. Deleting a run can lower the level.
6. Training time follows when a recorded time is changed, until the user sets the session length by hand.
7. Longest run: the longest single entry in the running category, so a recorded walk-and-run counts too.
8. A session with a run and strength work appears under Runs with its run, and under Workouts with the rest.

## Constraints
- Nothing calculated is ever stored. Every number comes from the saved entries, so an edit or a delete corrects all of them.
- Missing records say "Not yet". No number is estimated.
- Built on the GPS runs of Phase 3. Until those are merged, only typed runs exist, and GPS stretches arrive through one optional input.

## Approaches
- **On top of the GPS work (chosen):** real recorded runs, nothing built twice. Needs that work to be pushed.
- **Typed runs only:** no waiting, but a second way of saving runs would clash later.

## Done when
After an edit, every total, record, level and coach message equals that of a history where the run was right from the start. After a delete, they equal a history where the run never existed.

## As merged into version 0.11.0
The app had grown walks, rides, a page for each kind of outing and its own records in the meantime. What changed on the way in:
- One list. History replaces the session list in Progress and the separate page of all runs. It has filters for every kind you have used, and "All time".
- One set of records, in `src/domain/outings.ts`, for the running page, the end of a run, History and Mo. Missing records are left out instead of "Not yet".
- A typed run far beyond every earlier one is questioned before it is saved, because a single run can now prove a step. Times faster than the world record never become records.
- Adding a missing time to a saved run doesn't make its session longer. That time was always part of it.
- The coach's reasons are unchanged. He already looked at every run.
