# Status

Phase 2 of 7, with running plans added. 24 December 2026. Version 0.2.0.

"Works" means it was used in a browser by an automated walk-through and is covered by tests. **Nothing has run on a real phone yet.**

## Works

| Area | What you can do |
|---|---|
| Setup | Seven short questions: name, goals, experience, time, equipment, food, pain and health |
| Body Check | Eleven tests with a timer, by hand. Gives a level in eight areas and your two weakest links, and compares left and right |
| Today | The week, one coach message, today's session, quick logging of a run or skate, water |
| Coach | Picks the session by fixed rules, and shows the reason and the records it used. Names what you haven't trained for two weeks. It is not an AI yet |
| Training | Guided sessions: sets, reps, holds, distance, tries, weights, rest timer, spoken cues, "something hurts". Add an exercise on the way. Continue after closing the app |
| Running plans | A first 5 km in 8 weeks, 10 km in 9 or a half marathon in 12, on 2 to 4 weekdays you choose. Today shows the run and starts it. A run on another day of the week still counts. Miss most of a week and it repeats; two empty weeks take you back one. A sore knee, ankle or hip, or a health warning, pauses the plan |
| Running goals | A weekly distance goal, up to three challenges a month, and 21 badges worked out from your saved runs |
| Running shoes | Each run counts for the pair in use and can be moved to another. A reminder at 700 km, which you can change |
| Exercise library | Eight categories. Every exercise has a lesson, a target and its own record. You can create your own |
| Your workouts | Build one from any exercises, with sets, amounts and rest, and start it with one tap |
| Past workouts | Type in a workout you did earlier. Correct or delete any session. Records, levels and streaks are worked out again each time |
| The Path | Ten ladders with 50 steps, each with a lesson. A step counts only when your sessions prove it |
| Skills | Handstand, skateboard and Katana spin, which you can rename, more tricks in the library, and your own. You mark each try as clean or missed yourself. You choose what counts as Consistent and Mastered |
| Skill records | Stage, next practice, tries, clean and missed, best, a chart, this month next to earlier, history and notes |
| Progress | Training time by week, month and year next to the same stretch before, running distance and pace, clean tries, what got better, levels, best results |
| Food | Water only |
| Profile | Change every answer, light or dark look, export or delete your data |
| Account | Sign up, sign in, password reset, sync, second phone, delete account. Tested with a database on the development machine |

## Built, but only you can confirm it

| What | How |
|---|---|
| Android app | Install the test build on a phone |
| Practice videos | Open a skill, then "Your record", then "Film now" or "Choose a video". Play it, share a copy, delete it |
| Camera body tracking | Profile, then "Test camera and GPS". Look for a skeleton that follows you |
| GPS with a locked screen | Same page. "Recorded with the app hidden" must go up while the phone is locked |

The camera check does not count reps. The GPS check does not save a run.

## Not built yet

| Phase | What |
|---|---|
| 3 | GPS runs and skate sessions with map, pace and history |
| 4 | Counting reps with the camera, camera Body Check, form feedback |
| 5 | Indian food database, meals for your budget, calories and protein |
| 6 | 75 Hard and other long challenges, achievements outside running, the figure's accessories, reminders |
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
- Practice videos are never uploaded, so they don't move to a second phone and are not in the data export. On Android they are also left out of the phone's own backup. On iPhone they would be part of your iCloud backup.
- You type in the distance of a run yourself until GPS comes in Phase 3. A run saved with only its time counts for the plan, but adds no kilometres to goals, badges or shoes.
- Running plans don't aim at a fixed race date.
- If two phones run different versions of the app, the older one can remove which shoes a run was done in. Fix this before accounts go live.
- Skate sessions count tries and time. Speed, distance and route come with GPS in Phase 3.
- The timer needs the app to stay open. If the phone closes the app during a long run, type the time in by hand.
