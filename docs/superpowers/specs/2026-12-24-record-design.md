# Record: GPS recording for runs, walks, rides and skating

Date: 24 December 2026. Approved in chat. Items marked **my call** were not discussed. Change any of them.

## Why

Someone goes for a run with the phone in a pocket and comes back to a distance they can trust, even if the phone locked itself or closed the app.

## Goals

1. Record a run, walk, ride or skate with time, distance and pace. Ride and skate show km/h.
2. Start, pause, resume, finish. Finish only appears after Pause, so nobody ends a run by accident.
3. Auto-pause, with a switch. On for run, walk and ride. Off for skate, because you stand still between tricks.
4. Keep recording with the screen locked. After the app was closed, go on with the same activity.
5. Say time and pace after every kilometre. Never repeat one after a restart.

**Done when** a simulated 5 km with a pause and a restart saves between 4.95 and 5.05 km.

## Not in this version

Map, splits, elevation, renaming, sharing (Activity page). Runs counting towards levels, Progress and the coach (History). Until History exists, the Record screen lists the last five activities, so a saved run can be opened again (**my call**).

## Must never happen

- Losing a run because the app closed.
- An invented distance. What GPS missed is said, not guessed.
- The route leaving the phone. Only totals sync.

## Approaches

| | Good | Bad |
|---|---|---|
| **Save every position and button press, and work the totals out from them (picked)** | A crash loses nothing. The rules can be tested without a phone, and later features use the same positions | A long ride is thousands of rows |
| Keep running totals in memory | Least code | A crash loses the run |
| A specialist background GPS library | Fights battery savers best | Costs money for Android releases. The fallback if real walks show gaps |

## Rules

| Rule | Value |
|---|---|
| Weak position | Accuracy worse than 40 m: ignored |
| Impossible jump | Faster than 12 m/s (run, walk), 30 m/s (ride), 22 m/s (skate): ignored. After four in a row, recording goes on from there and the jump itself isn't counted |
| Small movements | Distance is added once you are 14 m from the last counted position, or the GPS error if that is larger, up to 25 m. Otherwise GPS shaking adds metres. A real corner inside such a step is counted. Measured on 300 kinds of simulated shaking: 299 within 1% over 5 km. A corner every 80 m: 99.9% |
| Auto-pause | Ten seconds within 7 m (run), 4 m (walk), 10 m (ride), 6 m (skate). Those ten seconds are taken back. Moving out of that circle resumes, from the moment you left |
| Gap up to 60 seconds | Straight line, time counts |
| Longer gap | Neither distance nor time counts, and the app says how long it was |
| Pause | Movement isn't counted and positions aren't saved. After 15 minutes GPS goes off to save the battery, and Resume turns it on again (**my call**) |

Everything is ordered by the time a position was measured. Android hands positions over in groups when the screen is locked, so one can arrive after a later button press.

## Data

- `activities`, synced: `day, sport, auto_pause, started_at, finished_at, metres, moving_seconds, lost_seconds`.
- `activity_points` and `activity_presses`, phone only: in the export, removed with the activity and by "Delete everything".
- An unfinished activity belongs to the phone that has its presses, so a second phone never offers to continue it.
- An activity without a sign of life for six hours is finished at its last position, or removed if it has no distance.

## Background

- Android: a foreground service with a notification, which doesn't need the "all the time" location permission. It carries on when the app is swiped away.
- The phone can start MOTION without a screen to hand over positions. The recorder is therefore loaded by the app's entry file, not by a screen.
- Browser: GPS works while the page is open. The screen is kept on.

## What only a real phone can show

Locked screen, swiping the app away, voice with music and with the screen off, battery use. iPhone has never been compiled, and speech there may stop when the screen locks. Once Android has swiped the app away, recording goes on but the voice may stay silent.
