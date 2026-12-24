# Status

Phase 1 of 7, and the recording part of phase 3. 24 December 2026. Version 0.1.0.

"Works" means it was used in a browser by an automated walk-through and is covered by tests. **Nothing has run on a real phone yet.**

## Works

| Area | What you can do |
|---|---|
| Setup | Seven short questions: name, goals, experience, time, equipment, food, pain and health |
| Body Check | Eleven tests with a timer, by hand. Gives a level in eight areas and your two weakest links, and compares left and right |
| Today | The week, one coach message, today's session, quick logging of a run or skate, water |
| Coach | Picks the session by fixed rules, and shows the reason and the records it used. It is not an AI yet |
| Training | Guided sessions: sets, reps, holds, distance, tries, rest timer, spoken cues, "something hurts". Continue after closing the app |
| Record | Run, walk, ride or skate with GPS: time, distance, pace or speed, pause, auto-pause, a voice every kilometre. Goes on after the app was closed. A simulated 5 km with a pause and a restart is saved as 4.95 to 5.05 km |
| The Path | Ten ladders with 50 steps, each with a lesson. A step counts only when your sessions prove it |
| Skills | Handstand, skateboard and Katana spin, which you can rename. You mark each try as clean or missed yourself |
| Progress | Levels, best results, past sessions |
| Food | Water only |
| Profile | Change every answer, light or dark look, export or delete your data |
| Account | Sign up, sign in, password reset, sync, second phone, delete account. Tested with a database on the development machine |

## Built, but only you can confirm it

| What | How |
|---|---|
| Android app | Install the test build on a phone |
| Camera body tracking | Profile, then "Test camera and GPS". Look for a skeleton that follows you |
| Recording a real run | Allow location, start a run, lock the phone and walk 1 km. Compare the distance with a map, and listen for the voice. Then swipe the app away during a run and open it again |
| GPS with a locked screen | Same page. "Recorded with the app hidden" must go up while the phone is locked |

The camera check does not count reps. The GPS check does not save a run.

## Not built yet

| Phase | What |
|---|---|
| 2 | Your own exercises and tricks, custom workouts, editing past sessions, notes and videos for skills, strength training with weights, charts by week, month and year |
| 3 | Map, splits, elevation and history for recorded activities. They don’t count towards your level, Progress or the coach yet |
| 4 | Counting reps with the camera, camera Body Check, form feedback |
| 5 | Indian food database, meals for your budget, calories and protein |
| 6 | 75 Hard and other challenges, achievements, the figure's accessories, reminders |
| 7 | AI chat coach, weekly plans, trick video library, health data |

## Blocked or waiting

| What | Waiting for |
|---|---|
| Accounts in the phone app | A Supabase project in the cloud. Until then the phone app works as a guest |
| iPhone app | A Mac or a cloud build, and a paid Apple Developer account. The code is shared, but it has never been compiled for iPhone |
| Store release | Your own signing key. The test build uses a development key |
| "75 Hard" as a name in a public release | Permission from the owner of the trademark |

## Known limits

- The iPhone app would include a large camera model that isn't used. It is already left out on Android.
- `npm audit` lists problems in the build and test tools, and in the part of `react-native-svg` that reads SVG files. MOTION never uses that part: it only draws its own fixed shapes. The offered fixes would install years-old versions, so they wait for updates.
- The timer in guided sessions needs the app to stay open. For a run, use Record: it goes on when the app is closed.
- Some Android phones stop apps in the background to save battery. If Record shows long gaps, turn battery saving off for MOTION. If that isn’t enough, the next step is a specialist GPS library.
- After you swipe the app away on Android, recording goes on but the voice may stay silent until you open MOTION again. On iPhone the voice may stop when the screen locks.
- Keep the phone’s clock on automatic. Positions carry the time from GPS and button presses the time from the phone.
- In a browser, Record only works while the page is open and the screen is on.
