# Status

Phase 2 of 7, plus the orange redesign with Mo, food, sleep and the coach chat, 24 December 2026.

"Works" means it was used in a browser by an automated walk-through and is covered by tests. **Nothing has run on a real phone yet.**

## Works

| Area | What you can do |
|---|---|
| Mo | The 3D coach. Shows every exercise, reacts to taps and to how you train, and stands still if your phone is set to reduce motion |
| Setup | Seven short questions: name, goals, experience, time, equipment, food, pain and health |
| Body Check | Eleven tests with a timer, by hand. Gives a level in eight areas and your two weakest links, and compares left and right |
| Today | What Mo suggests and why, today's plan with one play button, rings for training, water and sleep, the week, and a "+" that logs anything |
| Coach | Picks the session by fixed rules, and shows the reason and the records it used. Names what you haven't trained for two weeks |
| Coach chat | Ask Mo about training, food, sleep, water or an exercise. The answers come from fixed rules and your own records. Pain and emergencies always get a fixed safe answer |
| Training | Guided sessions: sets, reps, holds, distance, tries, weights, rest timer, spoken cues, "something hurts". Add an exercise on the way. Continue after closing the app |
| Exercise library | Eight categories. Every exercise has a lesson, a target and its own record. You can create your own |
| Ready workouts | 13 workouts, each with minutes, exercises, sets, a target and your record to beat. They leave out what hurts and what you have no equipment for |
| Your workouts | Build one from any exercises, with sets, amounts and rest, and start it with one tap |
| Past workouts | Type in a workout you did earlier. Correct or delete any session. Records, levels and streaks are worked out again each time |
| The Path | Ten ladders with 50 steps, each with a lesson. A step counts only when your sessions prove it |
| Skills | Handstand, skateboard and Katana spin, which you can rename, more tricks in the library, and your own. You mark each try as clean or missed yourself. You choose what counts as Consistent and Mastered |
| Skill records | Stage, next practice, tries, clean and missed, best, a chart, this month next to earlier, history and notes |
| Progress | Charts for training, sleep, energy, protein, water and weight by week, month and year, next to the same stretch before. Running distance and pace, clean tries, what got better, levels, best results |
| Food | 85 foods, mostly Indian, and your own. Energy, protein, carbs and fat next to a target. Ideas that fit your diet, your budget and that day's training. Water and weight |
| Sleep | Bedtime, wake time and how it felt. Shows the week and suggests a bedtime. After a short or bad night the next session has one set less |
| Profile | Change every answer, light or dark look, export or delete your data |
| Account | Sign up, sign in, password reset, sync, second phone, delete account. Tested with a database on the development machine |

## Built, but only you can confirm it

| What | How |
|---|---|
| Android app | Install the test build on a phone |
| AI answers in the chat | Needs a Supabase project in the cloud and your own Claude API key ([README](../README.md)). It was tested only against a stand-in for Claude |
| Practice videos | Open a skill, then "Your record", then "Film now" or "Choose a video". Play it, share a copy, delete it |
| Camera body tracking | Profile, then "Test camera and GPS". Look for a skeleton that follows you |
| GPS with a locked screen | Same page. "Recorded with the app hidden" must go up while the phone is locked |

The camera check does not count reps. The GPS check does not save a run.

## Not built yet

| Phase | What |
|---|---|
| 3 | GPS runs and skate sessions with map, pace and history |
| 4 | Counting reps with the camera, camera Body Check, form feedback |
| 6 | 75 Hard and other challenges, achievements, accessories for Mo, reminders |
| 7 | Trick video library, health data, sleep from a watch |

## Blocked or waiting

| What | Waiting for |
|---|---|
| Accounts in the phone app | A Supabase project in the cloud. Until then the phone app works as a guest |
| iPhone app | A Mac or a cloud build, and a paid Apple Developer account. The code is shared, but it has never been compiled for iPhone |
| Store release | Your own signing key. The test build uses a development key |
| "75 Hard" as a name in a public release | Permission from the owner of the trademark |

## Known limits

- Calories and food values are estimates for a usual portion. MOTION never plans less energy than your body needs at rest. It isn't medical advice.
- Sleep cycles are counted from the length of the night, about 90 minutes each. MOTION doesn't measure sleep stages.
- Mo needs a phone that can draw 3D. Where that fails, a picture of him is shown.
- The iPhone app would include a large camera model that isn't used. It is already left out on Android.
- `npm audit` lists problems in the build and test tools, and in the part of `react-native-svg` that reads SVG files. MOTION never uses that part: it only draws its own fixed shapes. The offered fixes would install years-old versions, so they wait for updates.
- Practice videos are never uploaded, so they don't move to a second phone and are not in the data export. On Android they are also left out of the phone's own backup. On iPhone they would be part of your iCloud backup.
- Skate sessions count tries and time. Speed, distance and route come with GPS in Phase 3.
- The timer needs the app to stay open. If the phone closes the app during a long run, type the time in by hand.
