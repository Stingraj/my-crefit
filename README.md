# MOTION

Train your body. Master your skills.

MOTION is a training app for iPhone and Android. It finds your level with a short Body Check, gives you one session for today, teaches each exercise, and moves you up a ladder from Foundation to Elite when your own records show you are ready.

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

The browser version is good for looking around. The camera and GPS checks only run in the phone app, which needs a build (Expo Go can't run it, because the app contains its own camera code):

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

The publishable key is meant to be inside the app. Never put a secret key in this file: everything that starts with `EXPO_PUBLIC_` can be read by anyone who has the app.

Supabase's built-in email service is only for testing. Before a public release, connect your own email provider there.

## Test it

| Command | What it checks | Needs |
|---|---|---|
| `npm run typecheck` | Types | |
| `npm test` | Levels, coach rules, running plans, dates, storage and sync | |
| `npm run test:zones` | The same tests with the clock in India, New York, Auckland and UTC | macOS or Linux |
| `npm run test:db` | That one person can't read or change another's data | Docker, `npx supabase start` |
| `node e2e/phase1.js` | The whole app, tapped through like a new user | `npm run web`, Playwright |
| `node e2e/phase2.js` | Past workouts, corrections, own tricks, workouts with weights, trends, all without internet | The same |
| `node e2e/running.js` | A running plan, a missed week, midnight at the end of a month, a flight across time zones, goals, challenges, badges, shoes. It sets the browser's clock itself | The same |
| `node e2e/account.js` | No internet, password reset, logging a run | The same, with local Supabase connected |

For `e2e/account.js`, `.env.local` points to the local Supabase; `npx supabase status` prints its address and publishable key.

## Where things are

| Folder | What is in it |
|---|---|
| `src/app` | The screens. The file name is the address |
| `src/domain` | The rules: levels, evidence, what to train today. No screen code, fully tested |
| `src/content/path.ts` | Every ladder, exercise and lesson |
| `src/content/runPlans.ts` | The three running plans, week by week |
| `src/athlete` | The figure, drawn from joint angles |
| `src/design` | Colours, type, spacing and the shared controls |
| `src/db` | Storage on the phone |
| `src/sync` | Accounts and the copy in Supabase |
| `src/device` | The camera and GPS checks |
| `supabase/migrations` | The database and its access rules |

The Anek typeface is used under the SIL Open Font License (`assets/fonts/OFL.txt`).
