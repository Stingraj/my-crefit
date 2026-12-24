# Status

Phase 3 of 7, with parts of phases 5 to 7. 24 December 2026. Version 0.8.0: combining skills, a record book for national and world records, and a coach for the whole body.

"Works" means it was used in a browser by an automated walk-through and is covered by tests. For runs and skates, the walk-through used a simulated GPS signal. **Nothing has been confirmed on a real phone yet.**

## Works

| Area | What you can do |
|---|---|
| Setup | Eight short questions: name, goals, experience, time, equipment, food, body, pain and health |
| Body Check | Eleven tests with a timer, by hand. Gives a level in eight areas and your two weakest links, and compares left and right |
| Today | One message from Mo, today's plan, quick start for a run or skate, rings for training, water and sleep, food, the week. The plus button logs anything in two taps |
| Mo | A 3D tiger who shows the exercises, reacts to what you do and stands still when your phone asks for less motion |
| Coach | Picks the session by fixed rules, and shows the reason and the records it used. Names what you haven't trained for two weeks. Chat with Mo about your training, food and sleep: he answers by fixed rules from your own records. A cry for help, an emergency, pain, illness and crash diets get a safe answer instead of a workout |
| Training | Guided sessions: sets, reps, holds, distance, tries, weights, rest timer, spoken cues. "Something hurts" takes everything that loads the painful place out of the session. Add an exercise on the way. Continue after closing the app |
| Running plans | A first 5 km in 8 weeks, 10 km in 9 or a half marathon in 12, on 2 to 4 weekdays you choose. Today shows the run and starts it, with GPS or typed in. A run on another day of the week still counts. Miss most of a week, or its long run, and it repeats |
| Safe running plans | A long run is never planned at more than a quarter above your longest single run of the last six weeks. After a break the plan starts lower, down to build-up weeks of 3 km. The 10 km plan needs a recent run of 3 km and the half marathon one of 5 km and an age of 16. Pain in the hip, knee, shin, calf, foot or ankle, a Body Check test that hurt there, or a health warning pauses the plan. No fast run beside the long run, and no leg training the day before or after it |
| Running goals | A weekly distance goal, up to three challenges a month, and 21 badges worked out from your saved runs |
| Running shoes | Each run counts for the pair in use and can be moved to another. A reminder at 700 km, which you can change |
| Combos | Two to five things at the same time or one after another, such as skating while juggling. Fifteen ready ones with a lesson, and your own from any exercises. Each has steps that tick when your records show them, its own record and stage, and a new twist once it works. Mo shows many of them |
| Combo ideas | One a day on Today, and more in Train and in the chat. They fit your equipment, level, goals and weak areas, leave out what hurts, and never put a swinging or heavy thing on a moving board. Nobody who hasn't skated yet gets an idea on a rolling board |
| Record book | National, world and other records you hold, held before or want to break. You type them in. A goal shows your best in training next to the mark, what to aim for next, what to do in the weeks before the attempt, and a checklist for the proof |
| Whole body | Eight areas: what grows, what you keep, what is fading, from the last seven days of records. One tap makes a session from what is missing. Active minutes next to the 150 a week of the World Health Organization. No score, nothing about looks |
| Training questions | Mo answers ten common ones, such as warming up, rest, sets, getting stuck and the weeks before a competition, and names and links the study |
| Yoga | Fifteen new poses and five sessions from 5 to 15 minutes, with seven older poses listed next to them. Sanskrit names, shown by Mo. Poses count as training, breathing alone doesn't. Poses that load or stretch a sore place, or that need a doctor's okay with a health condition, are left out. Mo answers questions about pregnancy, eyes, bones, heart and cramps with a doctor, not with a pose |
| Exercise library | Nine categories, and combos. Every exercise has a lesson, a target and its own record. You can create your own |
| Ready workouts | Eighteen, from 5 minutes of breathing to full body. Targets follow your level, equipment and sleep |
| Your workouts | Build one from any exercises, with sets, amounts and rest, and start it with one tap |
| Past workouts | Type in a workout you did earlier. Correct or delete any session. Records, levels and streaks are worked out again each time |
| The Path | Ten ladders with 50 steps, each with a lesson. A step counts only when your sessions prove it |
| Skills | Handstand, skateboard and Katana spin, which you can rename, more tricks in the library, and your own. You mark each try as clean or missed yourself. You choose what counts as Consistent and Mastered |
| Skill records | Stage, next practice, tries, clean and missed, best, a chart, this month next to earlier, history and notes |
| Runs | Start, pause, resume and finish. Distance, time, current and average pace, time for each kilometre, a rough climb, and the route. Charts of pace and height along the way. Longest run and fastest 1, 5 and 10 km. Each run is compared with an earlier one of similar length |
| Skate sessions | The same recording with speed and top speed, and clean and missed tries for any trick on the way |
| Sharing a picture | A picture of a run or skate with its name, day, distance, time, pace and the line of the route. Everything near a start or finish is cut out before anything is drawn, also when you pass it again: at least 200 metres, and up to about 400. A short run, or laps around one block or track, is shared without a route. No streets and no time of day |
| Honest recording | A car or train ride during a run isn't counted, neither its distance nor its time. The app says so when the signal is gone, when location is turned off, or when its permission is taken away |
| Safe running goals | The distance to aim for grows by about one kilometre a week from what you really ran. Typed runs that can't be true are questioned before they are saved |
| Interrupted recording | Every position is saved as it arrives. If the phone closes the app, the run is still there, says when it stopped, and can go on |
| Location privacy | The app explains itself before it asks. MOTION never uploads a route. The map service sees which area is on the screen. You can turn off saving routes, turn off the map, and delete one route or all of them without losing the numbers |
| Food | 85 common Indian and everyday foods with estimated energy, protein, carbs, fat and price. Log meals, add your own, and get suggestions that fit your diet, your budget and what is left today. No weight-loss target for people with a health condition, from 70 years, or with a low weight |
| Sleep and weight | One entry a night and a day. A short night makes today's session lighter |
| Progress | Charts for training, sleep, energy, protein, water and weight. Training time by week, month and year next to the same stretch before, running distance and pace, distance skated, clean tries, what got better, levels, best results |
| Profile | Change every answer, light or dark look, export or delete your data |
| Account | Sign up, sign in, password reset, sync, second phone, delete account. Tested with a database on the development machine |

## Built, but only you can confirm it

| What | How |
|---|---|
| Mo on a real phone | He should move smoothly on Today and not make the phone hot. The browser test draws him without a graphics card, so it says nothing about speed |
| AI answers in the chat | Off until there is a cloud project with an Anthropic key, and you turn them on in your profile. Your records, also the record book, are then sent to Claude, but no places or routes. Numbers in an answer are checked against your records. Messages about emergencies, pain, illness and crash diets are answered on the phone and not sent. No list of words catches every such message |
| Android app | Install the test build on a phone |
| Practice videos | Open a skill, then "Your record", then "Film now" or "Choose a video". Play it, share a copy, delete it |
| Camera body tracking | Profile, then "Test camera and GPS". Look for a skeleton that follows you |
| A run with a locked screen | Start a run outside, lock the phone, walk or run at least one kilometre you know, then finish. Compare the distance, and check that the route has no straight cuts |
| A run after closing the app | Start a run, swipe the app away, walk on for a few minutes, open it again. The run should still be recording. Some phones (Xiaomi, Oppo, Vivo and others) stop apps to save battery. Then MOTION says when it stopped |
| The map | It should follow you, and look right in light and dark |
| Sharing a picture | Open a finished run, then "Share as image", then "Share". The list of apps should open with a complete picture in the same letters as on the page |

The camera check does not count reps.

## Not built yet

| Phase | What |
|---|---|
| 4 | Counting reps with the camera, camera Body Check, form feedback |
| 5 | Recipes with ingredients and steps, cheaper swaps, your own local prices, a whole day planned for one budget |
| 6 | 75 Hard and other long challenges, achievements outside running, Mo's accessories, reminders |
| 7 | Weekly plans for strength, trick video library, health data |

## Blocked or waiting

| What | Waiting for |
|---|---|
| Accounts in the phone app | A Supabase project in the cloud. Until then the phone app works as a guest |
| iPhone app | A Mac or a cloud build, and a paid Apple Developer account. The code is shared, but it has never been compiled for iPhone |
| Store release | Your own signing key. The test build uses a development key |
| "75 Hard" as a name in a public release | Permission from the owner of the trademark |

## Known limits

- Energy, nutrients and prices of foods are estimates for a usual serving, not values from the official Indian food tables.
- The iPhone app would include a large camera model that isn't used. It is already left out on Android.
- `npm audit` lists problems in the build and test tools, and in the part of `react-native-svg` that reads SVG files. MOTION never uses that part: it only draws its own fixed shapes. The offered fixes would install years-old versions, so they wait for updates.
- Practice videos are never uploaded, so they don't move to a second phone and are not in the data export. On Android they are also left out of the phone's own backup. On iPhone they would be part of your iCloud backup. The same is true for routes, except that the data export does include them.
- Phone GPS is a few metres off all the time. The app leaves out bad positions and standing still, but tall buildings and trees can still make a distance a few percent wrong. Climb is rougher still.
- When GPS has no signal, the route is a straight line there. The app says so and for how long.
- Sprints and intervals can't be recorded with GPS yet. They are too short for it, so you save them by hand.
- The map comes from OpenFreeMap, a free service without a promise that it is always online. Without it, the route is drawn as a plain line.
- A shared picture hides the places around each start and finish. If a run starts somewhere else and only passes your home, that part still shows, and the page says so. Someone who knows the area well can still guess the neighbourhood from the shape of the line.
- The height chart compares every place with your start, because Android and iPhone don't count height from the same level.
- The browser version records only while the page is open, and has no map.
- The hold timer needs the app to stay open.
- A very slow car ride in heavy traffic can still look like running. You can correct or delete the run afterwards.
- Changing how many days a week you train also changes how earlier weeks count for the streak.
- Warnings about pain and health are simple rules. They are not medical advice.
- A run saved with only its time counts for the running plan, but adds no kilometres to goals, badges or shoes.
- No yoga teacher or doctor has checked the poses. There is no place for neck pain in the profile yet, so Mo can't leave out poses for it.
- Official records are only what you type in. MOTION can’t check them, and the checklist follows Guinness World Records. The rules of your organisation come first.
- For combinations nobody has studied, the steps are careful rules of thumb. No coach has checked them. One day a week to keep balance, mobility and skills is also MOTION’s own rule.
- The active minutes don’t know how hard you worked. The World Health Organization counts hard minutes double.
- If two phones run different versions of the app, the older one doesn’t show the record book and can fail to open a combo. Update both before accounts go live. The combo itself is kept.
- The server needs its new tables (`npx supabase db push`) before this version of the app goes out. Without them, sync stops at the record book.
- How to build up for a heavy, long or fast record is general training advice, not from one study, and no coach has checked it.
- Running plans don’t aim at a fixed race date.
- The rules for running plans are careful general rules, not medical advice, and no coach or doctor has checked them. They only know the runs that are saved in the app.
- A long run has to be one run. Two halves on the same day don’t count as one.
- If two phones run different versions of the app, the older one can remove which shoes a run was done in. Fix this before accounts go live.
