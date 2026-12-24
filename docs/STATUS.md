# Status

Phase 3 of 7, plus Friends, 24 December 2026. Version 0.3.0.

"Works" means it was used in a browser by an automated walk-through and is covered by tests. For runs and skates, the walk-through used a simulated GPS signal. **Nothing has been confirmed on a real phone yet.**

## Works

| Area | What you can do |
|---|---|
| Setup | Seven short questions: name, goals, experience, time, equipment, food, pain and health |
| Body Check | Eleven tests with a timer, by hand. Gives a level in eight areas and your two weakest links, and compares left and right |
| Today | The week, one coach message, today's session, quick start for a run or skate, water |
| Coach | Picks the session by fixed rules, and shows the reason and the records it used. Names what you haven't trained for two weeks. It is not an AI yet |
| Training | Guided sessions: sets, reps, holds, distance, tries, weights, rest timer, spoken cues, "something hurts". Add an exercise on the way. Continue after closing the app |
| Exercise library | Eight categories. Every exercise has a lesson, a target and its own record. You can create your own |
| Your workouts | Build one from any exercises, with sets, amounts and rest, and start it with one tap |
| Past workouts | Type in a workout you did earlier. Correct or delete any session. Records, levels and streaks are worked out again each time |
| The Path | Ten ladders with 50 steps, each with a lesson. A step counts only when your sessions prove it |
| Skills | Handstand, skateboard and Katana spin, which you can rename, more tricks in the library, and your own. You mark each try as clean or missed yourself. You choose what counts as Consistent and Mastered |
| Skill records | Stage, next practice, tries, clean and missed, best, a chart, this month next to earlier, history and notes |
| Runs | Start, pause, resume and finish. Distance, time, current and average pace, time for each kilometre, a rough climb, and the route. Longest run and fastest 1, 5 and 10 km. Each run is compared with an earlier one of similar length |
| Skate sessions | The same recording with speed and top speed, and clean and missed tries for any trick on the way |
| Interrupted recording | Every position is saved as it arrives. If the phone closes the app, the run is still there, says when it stopped, and can go on |
| Location privacy | The app explains itself before it asks. Routes are never uploaded. You can turn off saving routes, turn off the map, and delete one route or all of them without losing the numbers |
| Progress | Training time by week, month and year next to the same stretch before, running distance and pace, distance skated, clean tries, what got better, levels, best results |
| Food | Water only |
| Profile | Change every answer, light or dark look, export or delete your data |
| Friends | Find someone by exact username, ask to follow, approve or decline. A feed, kudos, comments and a leaderboard for this week. Block and report |
| Sharing | Every session is private until you share it. You see exactly what followers get first: title, day, minutes and results. Stop at any time |
| Account | Sign up, sign in, password reset, sync, second phone, delete account. Tested with a database on the development machine |

## Built, but only you can confirm it

| What | How |
|---|---|
| Android app | Install the test build on a phone |
| Practice videos | Open a skill, then "Your record", then "Film now" or "Choose a video". Play it, share a copy, delete it |
| Camera body tracking | Profile, then "Test camera and GPS". Look for a skeleton that follows you |
| A run with a locked screen | Start a run outside, lock the phone, walk or run at least one kilometre you know, then finish. Compare the distance, and check that the route has no straight cuts |
| A run after closing the app | Start a run, swipe the app away, walk on for a few minutes, open it again. The run should still be recording. Some phones (Xiaomi, Oppo, Vivo and others) stop apps to save battery. Then MOTION says when it stopped |
| The map | It should follow you, and look right in light and dark |

The camera check does not count reps.

## Not built yet

| Phase | What |
|---|---|
| 4 | Counting reps with the camera, camera Body Check, form feedback |
| 5 | Indian food database, meals for your budget, calories and protein |
| 6 | 75 Hard and other challenges, achievements, the figure's accessories, reminders |
| 7 | AI chat coach, weekly plans, trick video library, health data |

## Blocked or waiting

| What | Waiting for |
|---|---|
| Accounts and Friends in the phone app | A Supabase project in the cloud. Until then the phone app works as a guest |
| Friends in a public release | Someone who reads reports and acts on them. Apple and Google ask for this in apps where people write to each other |
| iPhone app | A Mac or a cloud build, and a paid Apple Developer account. The code is shared, but it has never been compiled for iPhone |
| Store release | Your own signing key. The test build uses a development key |
| "75 Hard" as a name in a public release | Permission from the owner of the trademark |

## Known limits

- The iPhone app would include a large camera model that isn't used. It is already left out on Android.
- `npm audit` lists problems in the build and test tools, and in the part of `react-native-svg` that reads SVG files. MOTION never uses that part: it only draws its own fixed shapes. The offered fixes would install years-old versions, so they wait for updates.
- Practice videos are never uploaded, so they don't move to a second phone and are not in the data export. On Android they are also left out of the phone's own backup. On iPhone they would be part of your iCloud backup. The same is true for routes, except that the data export does include them.
- Phone GPS is a few metres off all the time. The app leaves out bad positions and standing still, but tall buildings and trees can still make a distance a few percent wrong. Climb is rougher still.
- When GPS has no signal, the route is a straight line there. The app says so and for how long.
- Sprints and intervals can't be recorded with GPS yet. They are too short for it, so you save them by hand.
- The map comes from OpenFreeMap, a free service without a promise that it is always online. Without it, the route is drawn as a plain line.
- The browser version records only while the page is open, and has no map.
- The hold timer needs the app to stay open.
- Friends needs the internet. Sharing without internet waits, and the session says so.
- Friends has no notifications. Today shows how many people wait for your answer.
- Someone you blocked can make a new account. It still can't see anything until you approve it.
- A shared run or skate has its distance, time and pace, but no route. A route is never sent to followers.
