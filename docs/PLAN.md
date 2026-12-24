# MOTION: build plan

Train your body. Master your skills.

Status: **waiting for your approval.** No app code has been written yet. Date: 23 December 2026.

---

## 1. What I understood

You want a personal athletic coach in your pocket, not a gym log. It tracks your **body** (strength, running, food) and your **skills** (skating, handstands, spins), remembers everything, and tells you what to do today based on what you actually did.

Your last line added two things that were not in the main brief. I read them like this, so correct me if I am wrong:

| You wrote | I will build |
|---|---|
| "body analyser" | **Body Check**: a short movement test that finds your current level and your weak links |
| "continuous teachers and adviser, more like a personal trainer" | A **coach that teaches every session**: before, during and after training, not only a chat box |
| "foundation to mastery, Olympic level" | **The Path**: step-by-step ladders from complete beginner up to elite skills |

These three are the centre of the plan. The other features feed them.

**Added on 24 December 2026: combining is the heart of the app.** MOTION is about putting things together, such as skating while juggling. So Train opens on **Combos**, Today has one idea a day, a **record book** keeps national and world records next to your own bests, and the coach looks after the **whole body**: what should grow, and what only needs enough to stay. How it works: [the design](superpowers/specs/2026-12-24-combos-records-body-design.md).

---

## 2. The heart of the app

One loop runs forever:

```
 Body Check  ->  Your level  ->  Today's session  ->  Coach teaches it
     ^                                                      |
     |                                                      v
 Re-test every 4 weeks  <-  Weekly review  <-  What you actually did
```

### 2.1 Body Check (the body analyser)

About 8 minutes, at home, no equipment. You can use the camera or type the results in yourself.

| Test | What it tells us |
|---|---|
| Overhead squat | Ankle, hip and shoulder mobility, knee control |
| Overhead reach | Shoulder range, needed for handstands |
| Hip hinge / forward fold | Hamstring and back mobility |
| Single-leg balance, each side | Balance, and left-right difference |
| Plank hold | Core endurance |
| Push-ups to clean failure | Pushing strength |
| Pull-ups or dead hang | Pulling strength |
| Optional: 1 km run or walk | Engine |

You get a level for 8 areas (Push, Pull, Legs, Core, Balance, Mobility, Engine, Skill) and the **two weak links** that hold you back most. The plan is built from those.

Rules I will hold to:

- **No body score, no "ideal body", no body-fat guess from a photo.** Photo guesses are not reliable, and your brief says no appearance-based scoring.
- Weight, tape measurements and progress photos are optional and stay on your phone unless you choose otherwise.
- Joint angles are shown as estimates with a confidence level. Nothing is a medical diagnosis. If you report pain, the coach stops that exercise and suggests seeing a professional.

### 2.2 The Path: foundation to mastery

Five levels: **Foundation, Builder, Skilled, Advanced, Elite.** Every area has its own ladder, so you can be Advanced in Legs and Foundation in Pull.

| Area | Foundation | Builder | Skilled | Advanced | Elite |
|---|---|---|---|---|---|
| Push | Incline push-up | 3×12 push-ups | Archer push-up, dips | Pseudo-planche push-up | Tuck to full planche |
| Pull | 30 s dead hang, rows | 5 pull-ups | 10 pull-ups, chest-to-bar | Muscle-up | Front lever |
| Handstand | Wrist prep, wall plank | 45 s chest-to-wall | 10 s freestanding | 45 s, wall handstand push-up | Press, one-arm work |
| Legs | 3×15 squats | Split squat, Cossack | Shrimp squat | Pistol squat | Weighted pistol, big jumps |
| Running | Walk-run | 5 km non-stop | 10 km | Pace training | Half marathon and beyond |
| Skateboard | Stance, push, stop | Tic-tac, manual | Ollie, shove-it | Kickflip, 180s | Lines and combos |
| Katana spin | Grip, figure eight | Both directions | Hand changes | Behind the back | Flow sequences |

**How you move up:** by evidence, never by AI opinion. Example: "3×8 clean pull-ups on 3 different days". You can edit every rule. A manual override is allowed and is marked as manual.

**Honest limit:** the app can guide training toward elite skills, but it cannot promise Olympic level. From Advanced upward it will recommend a spotter, mats or an in-person coach for risky skills. Katana spin starts with a wooden or foam practice sword.

### 2.3 The coach as a teacher

| Moment | What the coach does |
|---|---|
| Morning | One recommendation, with the reason |
| Before an exercise | Setup, 3 cues, the most common mistake, an easier and a harder version |
| During | Rest timer, rep count, one correction at a time, spoken aloud if you want |
| After | What improved, what to fix next time |
| Sunday | Week review and next week's plan |
| Every 4 weeks | Re-test and an updated path |
| Any time | Chat: "why this exercise?", "I only have 15 minutes", "my wrist hurts" |

**How it never invents records.** It has three layers:

1. **Facts:** code reads your database and produces facts, such as "pull-up record went from 4 to 7", each linked to the real entries.
2. **Rules:** code picks the session (progression, recovery, neglected skills, time, budget).
3. **AI language:** the AI explains and talks. Any number in its reply must match a fact, or the reply is thrown away and the rule-based message is shown.

Layers 1 and 2 work offline and without any AI key, so the coach is useful from Phase 2.

---

## 3. Screens

Your brief named Today and Train and asked for five tabs. My proposal:

**Today · Train · Skills · Food · Progress**

The coach is not a tab. You open it by tapping your character, from any main screen. Challenges open from Today. Profile and settings open from your photo.

```
+------------------------------+
| Good morning                 |
| Day 12 · Builder             |
|                              |
|            o                 |
|           /|\      <- your   |
|           / \      athlete   |
|                              |
| "Pull-ups went 4 to 7.       |
|  Three clean sets today."    |
|                              |
| TODAY  Pull + balance  35min |
| [        Start session     ] |
|   Run         Skate          |
|                              |
| Water ---*---   Food --*---- |
| Challenge  day 12 of 30      |
|                              |
| Today Train Skills Food Prog |
+------------------------------+
```

One main action. No wall of cards.

---

## 4. Design direction

**The idea: one line.** Your character is drawn with a single stroke, using the same joints the camera uses to draw your skeleton. Your running route, progress charts and hold timer use the same stroke. So the character can perform the exercise you are about to do, and it feels like *your* movement.

| Part | Choice | Why |
|---|---|---|
| Ink | Indigo `#1A2148` | Indian dye colour; 14:1 contrast on the background |
| Background | Cool paper `#F5F7FA`, night `#0E1330` | Light and dark from day one |
| Accent | Turmeric `#F2B01E`, one accent only | Different from Strava orange and Nike black. Only for fills and lines, never for text on light, where contrast is too low |
| Type | Bricolage Grotesque for headlines and numbers, Inter for text | Bold and easy to read at a glance, open licence |
| Motion | Short, meaningful, respects "reduce motion" | No decoration that slows you down |

The character earns details from **consistency and skills** (wristband, sash, skateboard, practice sword), never from weight or looks.

**Reference research:** I looked at the public App Store screens of Strava and Nike Training Club. Mobbin's search needs a paid plan, so I could not use it. If you have a few favourite screens, send them. In Phase 1 I will show you Today, a workout and a skill screen before building the rest.

---

## 5. Three ways to build it

| | A. Expo + React Native (**my pick**) | B. Separate Swift and Kotlin apps | C. Flutter |
|---|---|---|---|
| Good | One codebase, matches your preference, scaffold already in the workspace | Best camera and background control | One codebase, smooth graphics |
| Bad | Camera AI needs native code and real-phone testing | Everything built twice | Throws away the scaffold and your preferred stack |

**Data:** the phone's own database is the main one, and Supabase is the synced copy. Workouts must save with no signal, so an online-first app would fail at the park.

---

## 6. Technology, checked today

| Need | Choice | What I found |
|---|---|---|
| App | Expo SDK 58, React Native 0.88, TypeScript | Already in your workspace. Runs on iOS 16.4+ and Android 7+ |
| Local data | SQLite with a sync queue | Works offline and as a guest without an account |
| Backend | Supabase: login, Postgres, private storage, server functions | Free plan is enough to start. It allows two active projects, and a free project is paused after about a week without use |
| Pose detection | Google MediaPipe Pose, on the phone | 33 joints, same model on both platforms. The best-matching library fits SDK 58 but is **one month old**, so I will put it behind my own interface and write our own module if it fails |
| Maps | MapLibre with OpenFreeMap tiles | No key, commercial use allowed, no uptime guarantee. Provider can be swapped in one file |
| GPS | Expo Location with a visible tracking notification on Android | Every point is saved as it arrives, so a crash does not lose your run |
| Health data | Apple HealthKit, Android Health Connect 5.x | The newest Health Connect package (6.0) needs React Native 0.89, so we stay on 5.x for now |
| AI | Server function with a swappable provider | The key stays on the server |

### Database groups

- **You:** profile, goals, Body Checks, coach notes (you can read and delete them)
- **Training:** exercises, ladders, workouts, sets, plans
- **Running:** plans with their weekdays, weekly goals, monthly challenges, shoes
- **Skills:** skills, milestones, sessions, attempts, media
- **Outdoor:** sessions and GPS points
- **Food:** foods, recipes, your local prices, meal and water logs
- **Challenges:** rules, days, checklist entries
- **System:** reminders, achievements, sync queue

Records and streaks are always **calculated** from real entries, never stored as a separate claim. Every personal row is locked to its owner in the database, with tests that try to break it.

---

## 7. Phases

Each phase ends with a runnable app and a short written status. Times are my own working time, roughly, not counting cloud build queues or your phone testing.

| Phase | You can do this at the end | Done when | Time |
|---|---|---|---|
| **1. Foundation** | Onboard, do a manual Body Check, see your levels, Today and profile, sign in | Data survives restart; one user cannot read another's data; **a test build proves camera pose and background GPS load on a phone** | ~40 min |
| **2. Training and skills** | Log any workout, follow ladders, track tricks, see records, get rule-based coaching | Records recalculate correctly after edits and deletes; everything works in airplane mode | ~40 min |
| **3. Outdoor** | Record runs and skate sessions with map, pace and history | Pause, resume, screen lock and app-kill all keep the session | ~25 min |
| **4. AI camera** | Counted push-ups and squats, timed planks, camera Body Check | Counting logic passes recorded tests; accuracy is measured on your phone and shown honestly | ~35 min |
| **5. Food** | Plan Indian meals for ₹100 to ₹400 or custom, log food and water | Totals match ingredient sums; the budget is never silently exceeded | ~35 min |
| **6. Challenges and character** | 75-day, 30-day, 7-day and custom challenges, achievements, reminders | Missed-day and restart rules pass date tests, including midnight and time zones | ~30 min |
| **7. AI coach and advanced** | Chat coach, weekly plan, trick video library, health data | Made-up numbers are rejected in tests; AI failure falls back cleanly | ~40 min |

Running plans, a weekly distance goal, monthly running challenges, running badges and shoe mileage were added between Phases 2 and 3. Their rules are in [the design](superpowers/specs/2026-12-24-running-plans-design.md).

I moved one thing: camera and GPS are **proven early in Phase 1**, because they are the riskiest parts. Finding a problem in Phase 4 would be expensive.

After Phase 4 the camera also gets pull-ups and lunges.

---

## 8. Honest limits

- **Rep counter:** labelled "Beta" until it reaches 95% agreement with manual counts on real phones. You can always correct it, and the app keeps both numbers so we know its true accuracy.
- **Trick recognition:** no reliable ready-made system exists that I can promise. The app will record, clip, tag and organise videos and suggest attempts. **You** confirm a landing.
- **Food data:** India's official food tables (IFCT 2017) must be requested from the National Institute of Nutrition, and the open Indian databank built on them shows no licence. So I will start with about 120 foods and meals calculated from USDA ingredient data (public domain) and standard recipes, marked "estimated". We can swap in the Indian tables with permission.
- **₹100 days:** sometimes the budget cannot reach the protein target. The app will say so and show the best option instead of hiding it.
- **Food prices:** starting prices are estimates until you enter your local ones.
- **75 Hard:** the preset will follow the official rules exactly, including going back to Day 1 after a miss. The official page publicly confirms two 45-minute workouts, one outdoors, and the restart rule, but puts the full task list behind a sign-up, so I will show you the complete checklist to confirm before it is locked in. The name is a registered trademark, so for a public store release we need permission or a different name.
- **Two workouts a day for 75 days is a lot.** The coach may suggest a walk or mobility as the second one, but it will not change the rules.
- **Wearables:** through Apple Health and Health Connect only. No separate watch app.
- **Not in this version:** payments, watch app. Friends (following, sharing, kudos, comments, a weekly leaderboard) was added after Phase 3, on request. Followers never get a route. If that ever changes, the phone must first cut at least 200 metres around the start and the end, wherever the route passes there.

---

## 9. How I will test

| Where | What |
|---|---|
| Here, automatically | Logic tests, database security tests, every screen clicked through in a browser at phone size |
| Cloud build and simulator | Android and iPhone builds, navigation, permissions, simulated GPS |
| **Only on your phone** | Camera counting, real GPS, battery, background tracking |

A feature is called "done" only after its last column passes. Until then the status list says "partial" or "blocked", with the reason.

---

## 10. What I need from you

| When | What | If you don't answer |
|---|---|---|
| Now | **Approve this plan** | I wait |
| Now | Your GitHub repository is **public**. Should it be private? | Work is pushed to the working branch, where anyone can see it |
| Phase 1 | Permission to create a new free Supabase project | I use a local test database |
| Phase 1 | An Expo account for phone builds | I can only test in the browser |
| Phase 1 | Android or iPhone? iPhone test builds need a paid Apple Developer account | I start with Android |
| Phase 2 | Skateboard, inline skates or roller skates? | I start with skateboard tricks, and you can add your own |
| Phase 7 | An AI provider key, saved on the server and never sent in chat | The coach runs on rules only and says so |

---

## Sources

- [Expo SDK 58 versions and platform support](https://docs.expo.dev/versions/latest/)
- [Expo Location](https://docs.expo.dev/versions/latest/sdk/location-next/) and [Expo Maps](https://docs.expo.dev/versions/latest/sdk/maps/)
- [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) and the [Expo pose library](https://www.npmjs.com/package/@yosefsabag/mediapipe-pose)
- [OpenFreeMap](https://openfreemap.org) and its [terms](https://openfreemap.org/tos/)
- [Supabase free plan pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [USDA FoodData Central](https://fdc.nal.usda.gov/faq)
- [Indian Nutrient Databank repository](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-)
- [75 Hard official page](https://andyfrisella.com/pages/75hard-info) and [trademark record](https://trademarks.justia.com/883/48/75-88348904.html)
- [Strava](https://apps.apple.com/us/app/strava-run-bike-walk/id426826309) and [Nike Training Club](https://apps.apple.com/us/app/nike-training-club/id301521403) on the App Store
