# MOTION redesign: orange look, Mo the coach, workouts, food, sleep, chat

Date: 23 December 2026. Approved in chat: the orange and cream look, the features below, and a 3D character "like Duolingo".
Items marked **my call** were not discussed. Change any of them.

## Why

A coach you want to open every day. It plans training, food and sleep together, from what you really did, and it has a face.

## Goals

1. The whole app in the orange and cream look, light and dark, with controls that react when you touch them.
2. A 3D character that moves, reacts and performs every exercise.
3. Each workout lists its exercises, minutes, recommended sets and reps, your record to beat, and food that suits it.
4. Food: calories, protein, carbs and fat, quick logging, and meal ideas within diet and budget.
5. Sleep: log a night, see the week and an estimated number of cycles, get a bedtime. Sleep changes the day's intensity.
6. Chat with the coach. It answers from saved records.
7. Progress charts by week, month and year.

## Must never happen

- An invented number. No steps or heart rate, because nothing measures them yet. No "AI" label on rule-based answers.
- Losing training that is already saved, or needing internet to train.
- Shaming about weight or food. No calorie target below resting needs, and no weight-loss target for anyone under 18.
- A copy of someone else's mascot or screens.

## The look

| Part | Choice |
|---|---|
| Background / card | Cream `#FAF6F0` / white. Dark: `#12100E` / `#1E1B18` |
| Ink | `#14110F`. Dark cards in ink for the one main thing on a page |
| Accent | Orange `#FF5A1F` for fills. `#C23A00` for small orange text, so it stays readable |
| Data colours | Training orange, food green, sleep violet, water blue |
| Type | Bricolage Grotesque for titles and numbers, Inter for text. Both open licence |
| Touch | Cards press in, rings and bars fill, numbers count up, charts can be dragged. Everything respects "reduce motion" |

Tabs: **Today · Train · Coach · Food · Progress**, with Mo's face in the middle. Skills move into Train. A "+" button logs anything. Sleep opens from Today and Progress.

## Mo

An original tiger cub in a headband: big head, big eyes, short limbs. **My call:** a tiger because it is orange, strong and Indian; "Mo" from MOTION, and you can rename it.

- Built from code with three.js (open source), so it has no licence cost and you own it. Also exported as a `.glb` file that opens in Blender.
- Live 3D on large spots. Pictures made from the same model on small spots, and wherever live 3D isn't available.
- Blinks, breathes, follows your finger, jumps when tapped, looks sleepy after a short night, celebrates records, moves its mouth when it speaks.
- Performs all exercises in the app.

## Workouts

- About 12 ready workouts plus today's plan. Each exercise is chosen at your level, and avoids what hurts and equipment you don't have.
- About 25 extra exercises beyond the 50 ladder steps, including dumbbells. Weight in kg can be saved with a set.
- The page: Mo doing the exercise you tap, minutes, exercises, calories if your weight is known, the list with target and record to beat, food before and after, start.

## Food

- About 80 Indian foods and meals with calories, protein, carbs, fat and price for one serving. All are estimates and say so.
- Calorie target from height, weight, age and sex (all optional), by Mifflin-St Jeor. Without them the app counts what you eat and shows no target.
- Meal ideas follow diet, budget and whether you train today. The day's ideas never cost more than the budget. If protein falls short, the app says so.

## Sleep

- One entry per morning: to bed, awake, how it felt (4 choices). Set on a dial you can drag.
- Cycles are shown as an estimate from length, at about 90 minutes each. Real stages need a watch.
- Intensity rule: under 6 hours or "bad" means a light day: one set less per exercise, and no more than 3 exercises. 7 hours or more and "good" or better means a strong day: go for a record. Otherwise normal. With no entry, nothing changes.
- Bedtime idea: your wake time, minus your sleep goal, minus 15 minutes to fall asleep.

## Chat

- Works offline by rules: what to train, less time, tired, pain, food, sleep, water, records, how to do an exercise, plan the week. Answers can carry a workout, meal or sleep card with buttons.
- When it doesn't understand, it says so and offers topics.
- AI is optional: a server function holds the key. It is off until you turn it on in Profile, because it sends training, food and sleep facts to the AI company. Any number in an AI reply must be in the facts, or the rule-based answer is shown instead.

## Approaches for the 3D character

| | Trade-off |
|---|---|
| **A. Built in code, live 3D (picked)** | Original, small, can do every exercise, reacts to touch. Needs testing on real phones |
| B. A free ready-made model | Fast, but looks like other apps and can't do these exercises |
| C. Pre-made videos | Safest on phones, but can't react to you |

Pictures from A are the backup wherever live 3D fails.

## Left out

Watch data, steps, heart rate, barcode scan, photo meal scan, voice log, notifications. They need device features or paid services, and can follow.
