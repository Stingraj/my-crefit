# MOTION

Train your body. Master your skills.

MOTION is a training app for iPhone and Android. Mo, a small 3D tiger, is your coach. The app finds your level with a short Body Check, gives you one session for today, shows each exercise, records runs and skates with GPS, and moves you up a ladder from Foundation to Elite when your own records show you are ready. Food, water, sleep and weight are part of the same day.

Everything is saved on the phone first, so it works without internet and without an account. An account adds a private copy that follows you to another phone.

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

The publishable key is meant to be inside the app. Never put a secret key in this file: everything that starts with `EXPO_PUBLIC_` can be read by anyone who has the app.

Supabase's built-in email service is only for testing. Before a public release, connect your own email provider there.

## Test it

| Command | What it checks | Needs |
|---|---|---|
| `npm run typecheck` | Types | |
| `npm test` | Levels, coach rules, running plans, food, sleep, chat, GPS maths, recording, dates, storage and sync | |
| `npm run test:zones` | The same tests with the clock in India, New York, Auckland and UTC | macOS or Linux |
| `npm run test:db` | That one person can't read or change another's data | Docker, `npx supabase start` |
| `node e2e/phase1.js` | The whole app, tapped through like a new user | `npm run web`, Playwright |
| `node e2e/phase2.js` | Past workouts, corrections, own tricks, workouts with weights, trends, all without internet | The same |
| `node e2e/phase3.js` | Runs and skates with a simulated GPS signal: pause, lost signal, closing the app, a car ride, refused or withdrawn permission, deleting routes | The same |
 claude/food-and-shopping
| `node e2e/food.js` | Logging and correcting food, your own recipe, ideas, a meal plan and its shopping list | The same |
| `node e2e/safety.js` | Pain during a workout, serious messages to Mo, health warnings, impossible numbers | The same |

| `node e2e/run.js` | The page of one finished run without internet: route, charts, a new name, the shared picture without the places near its start and finish, deleting | The same |
 claude/relaxed-gauss-vybf06
| `node e2e/running.js` | A running plan, a missed week or long run, a long break, build-up weeks, pain in the shin, midnight at the end of a month, a flight across time zones, goals, challenges, badges, shoes, and a planned run recorded with a simulated GPS signal. It sets the browser's clock itself | The same |
| `node e2e/yoga.js` | A yoga session from start to finish, the Yoga page, yoga in the chat, and yoga with a sore knee or calf | The same |
| `node e2e/safety.js` | Pain during a workout, serious messages to Mo, health warnings, impossible numbers | The same |
| `node e2e/mo.js` | That Mo asks a phone's graphics for nothing it can't do | Playwright |
| `node e2e/account.js` | No internet, password reset, typing in a run | The same, with local Supabase connected |

On a computer without a graphics card, put `WAIT=30000` in front, because Mo is slow to draw there.

For `account.js`, `.env.local` points to the local Supabase; `npx supabase status` prints its address and publishable key.

## Where things are

| Folder | What is in it |
|---|---|
| `src/app` | The screens. The file name is the address |
| `src/domain` | The rules: levels, evidence, what to train today. No screen code, fully tested |
| `src/content` | Ladders, exercises and lessons, ready workouts, running plans, and food: ingredients, and dishes made from them |
| `src/mo` | Mo: his body, his moves and the 3D stage. `node scripts/mo.js assets` makes his pictures in `assets/mo` again |
| `src/design` | Colours, type, spacing and the shared controls |
| `src/db` | Storage on the phone |
| `src/sync` | Accounts and the copy in Supabase |
| `src/device` | Location, and the camera and GPS checks |
| `src/map` | The map. Only `RouteMap.tsx` and `cache.ts` know the map service, so it can be replaced there |
| `supabase/migrations` | The database and its access rules |
| `supabase/functions/coach` | Optional AI answers. Runs on the server |

## Map

The phone app draws maps with MapLibre and loads them from OpenFreeMap, which uses OpenStreetMap data. It is free, also for commercial apps, and needs no key, but nobody promises that it is always online. Without it, the app shows the route as a plain line and recording works the same. The credit on the map must stay visible.

## Food data

The nutrients of the ingredients come from the USDA National Nutrient Database, release SR28, which is in the public domain. In `src/content/ingredients.ts`, 65 of the 68 ingredients name their USDA number, and `near` marks those where the closest match was used. Tea, samosa and vada pav are estimates. Dishes store only a recipe, so their totals are always the sum of what is in them. Prices are estimates in rupees.

## Fonts

Bricolage Grotesque and Inter are used under the SIL Open Font License (`assets/fonts/OFL.txt`).
