# MOTION

Train your body. Master your skills. Combine them.

MOTION is a training app for iPhone and Android. Mo, a small 3D tiger, is your coach. The app finds your level with a short Body Check, gives you one session for today, shows each exercise, records runs, walks, rides and skates with GPS, and moves you up a ladder from Foundation to Elite when your own records show you are ready. Food, water, sleep and weight are part of the same day.

Everything is saved on the phone first, so it works without internet and without an account. An account adds a private copy that follows you to another phone, and lets you follow friends. Every session stays private until you share it.

- What works today, what doesn't yet, and what is blocked: [docs/STATUS.md](docs/STATUS.md)
- The full plan, phase by phase: [docs/PLAN.md](docs/PLAN.md)

## Run it

You need Node 22 or newer.

```bash
npm install
```

```bash
npm run web
```

The browser version is good for looking around. It can record a run only while the page is open, and it draws the route without a map. The camera, the map and recording with a locked screen need the phone app, which needs a build (Expo Go can't run it, because the app contains its own camera and map code):

```bash
npm run android
```

That needs Android Studio, or at least the Android SDK, and a phone connected by USB or an emulator. iPhone builds need a Mac with Xcode: `npm run ios`.

## Connect accounts (optional)

Without this step the app works as a guest and says that accounts aren't connected.

1. Create a project at supabase.com.
2. Link this folder to it and create the tables:

   ```bash
   npx supabase link
   ```

   ```bash
   npx supabase db push
   ```

3. In the Supabase dashboard, under Authentication, URL Configuration, add `motion://auth-callback*` to the redirect addresses. Without it, the links in the emails can't open the app.
4. Create a file named `.env.local` with the address and the **publishable** key from the project's API settings:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

5. Only if you want AI answers in the chat: put your Anthropic key on the server and upload the coach function. The key never goes into the app.

   ```bash
   npx supabase secrets set ANTHROPIC_API_KEY=your-key
   ```

   ```bash
   npx supabase functions deploy coach
   ```

   Each person still has to turn AI answers on in their profile. Until then, Mo answers by fixed rules and nothing is sent anywhere.

   With AI on, each question goes to Claude with the last messages and a summary of the person's training, food, sleep and health records. Their name and email are not added. Messages about pain, illness, an emergency, self-harm or crash diets are answered on the phone and not sent, and neither are the answers. The app recognises them by their words, so it can miss one. Anthropic bills you for each answer, one person can ask 40 questions a day, and the model needs 30 days of data retention at Anthropic.

6. Only if you want Mo to talk with his own five voices: start the voice server and tell Supabase where it is. [docs/VOICE.md](docs/VOICE.md) has the steps, the cost and the licences. Without it he talks with the phone's own voice.

The publishable key is meant to be inside the app. Never put a secret key in this file: everything that starts with `EXPO_PUBLIC_` can be read by anyone who has the app.

When an update adds tables, run `npx supabase db push` before you give people the new app. An app without its tables can't sync.

### Read reports

People can report a person, a session or a comment. In the Supabase dashboard, open Table Editor and choose the schema `private`, then the table `reports`. Each row has the reason, a note and a copy of what was reported. The app can't read this table, and nothing tells you when a report arrives, so look regularly.

The table `kept_comments` next to it holds comments that were deleted or went with a block, so a later report still has them. They are deleted after 90 days, the next time a comment is deleted, or with either account.

Supabase's built-in email service is only for testing. Before a public release, connect your own email provider there.

## Test it

| Command | What it checks | Needs |
|---|---|---|
| `npm run typecheck` | Types | |
| `npm test` | Levels, coach rules, combos, official records, the whole body, running plans, food, sleep, chat, GPS maths, recording, dates, storage and sync | |
| `npm run test:zones` | The same tests with the clock in India, New York, Auckland and UTC | macOS or Linux |
| `npm run test:db` | That one person can't read or change another's data, and that strangers and blocked people can't see shared sessions | Docker, `npx supabase start` |
| `node e2e/phase1.js` | The whole app, tapped through like a new user | `npm run web`, Playwright |
| `node e2e/phase2.js` | Past workouts, corrections, own tricks, workouts with weights, trends, all without internet | The same |
| `node e2e/phase3.js` | Runs and skates with a simulated GPS signal: pause, lost signal, closing the app, a car ride, refused or withdrawn permission, deleting routes | The same |
| `node e2e/history.js` | The history by week, month and year, running records from typed and recorded runs, a typing mistake, and how correcting or deleting a run changes totals, records, the level and Mo's answer | The same |
| `node e2e/record.js` | A simulated 5 km run with a red light, a pause and a restart, what the voice says, then a ride and a walk | The same |
| `node e2e/run.js` | The page of one finished run without internet: route, charts, a new name, the shared picture without the places near its start and finish, deleting | The same |
| `node e2e/food.js` | Logging and correcting food, your own recipe, ideas, a meal plan and its shopping list | The same |
| `node e2e/challenges.js` | A long challenge over several days by moving the clock, filling in yesterday, a refused task about skipping dinner, finishing, the celebration, achievements, and dressing Mo | The same |
| `node e2e/running.js` | A running plan, a missed week or long run, a long break, build-up weeks, pain in the shin, midnight at the end of a month, a flight across time zones, goals, challenges, badges, shoes, and a planned run recorded with a simulated GPS signal. It sets the browser's clock itself | The same |
| `node e2e/careful.js` | What goes wrong in real life: double taps, leaving without saving, deleting by mistake, midnight, and a phone that is too full to save | The same |
| `node e2e/combos.js` | Combining things from an idea to a record, the record book, the whole body, Mo's answers about them, and a narrow phone in the dark. All without internet | The same |
| `node e2e/yoga.js` | A yoga session from start to finish, the Yoga page, yoga in the chat, and yoga with a sore knee or calf | The same |
| `node e2e/session.js` | Doing sets: the timer that saves by itself, the rest, correcting a set, Mo's voice, a reload in between, and a small phone in the dark with less motion | The same |
| `node e2e/camera.js` | Counting with the camera: the guide, the live count, the voice, saving, correcting, no permission, and the Body Check. A browser has no body model, so it plays back joints from real videos. It says nothing about a phone's camera | The same |
| `node e2e/safety.js` | Pain during a workout, serious messages to Mo, health warnings, impossible numbers | The same |
| `node e2e/talk.js` | A conversation with Mo with a pretend microphone: interrupting, commands, mute, the five voices, settings, a small phone, and one that can't hear. `PART=4` needs local Supabase connected, and also checks the AI answers and his own voice | The same |
| `node e2e/mo.js` | That Mo asks a phone's graphics for nothing it can't do | Playwright |
| `node e2e/account.js` | No internet, password reset, typing in a run | The same, with local Supabase connected |
| `node e2e/friends.js` | Four people: following, sharing, kudos, comments, the week, reports, blocking | The same, with local Supabase connected |

Put `READABLE=1` in front of any walkthrough and it also measures every screen it photographs: contrast, names for screen readers and the size of what you tap. The findings are in `readable.jsonl` next to the pictures.

On a computer without a graphics card, put `WAIT=30000` in front, because Mo is slow to draw there.

For `account.js` and `friends.js`, `.env.local` points to the local Supabase; `npx supabase status` prints its address and publishable key.

## Where things are

| Folder | What is in it |
|---|---|
| `src/app` | The screens. The file name is the address |
| `src/domain` | The rules: levels, evidence, what to train today. No screen code, fully tested |
| `src/content` | Ladders, exercises and lessons, combos, ready workouts, training answers with their sources, running plans, and food: ingredients, and dishes made from them |
| `src/mo` | Mo: his body, his moves and the 3D stage. `node scripts/mo.js assets` makes his pictures in `assets/mo` again |
| `src/design` | Colours, type, spacing and the shared controls |
| `src/db` | Storage on the phone |
| `src/sync` | Accounts and the copy in Supabase |
| `src/social` | Friends: what the screens ask the server |
| `src/device` | Location, the camera that finds joints, and the check for both |
| `src/map` | The map. Only `RouteMap.tsx` and `cache.ts` know the map service, so it can be replaced there |
| `supabase/migrations` | The database and its access rules |
| `supabase/functions/coach` | Optional AI answers, typed and spoken. Runs on the server |
| `supabase/functions/speak`, `voice-server` | Mo's own voices. Run on servers too |
| `src/lib/talk` | The spoken conversation: listening, answering, speaking |

## Map

The phone app draws maps with MapLibre and loads them from OpenFreeMap, which uses OpenStreetMap data. It is free, also for commercial apps, and needs no key, but nobody promises that it is always online. Without it, the app shows the route as a plain line and recording works the same. The credit on the map must stay visible.

## Food data

The nutrients of the ingredients come from the USDA National Nutrient Database, release SR28, which is in the public domain. In `src/content/ingredients.ts`, 65 of the 68 ingredients name their USDA number, and `near` marks those where the closest match was used. Tea, samosa and vada pav are estimates. Dishes store only a recipe, so their totals are always the sum of what is in them. Prices are estimates in rupees.

## Fonts

Bricolage Grotesque and Inter are used under the SIL Open Font License (`assets/fonts/OFL.txt`).
