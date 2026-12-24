# MOTION

Your coach for training, food and sleep.

MOTION is a training app for iPhone and Android with a 3D coach called Mo. It finds your level with a short Body Check and gives you one session for today. Mo shows every exercise. You log food, water and sleep next to your training, and a bad night makes the next session lighter. When your own records show you are ready, you move up a ladder from Foundation to Elite.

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

## Let Claude answer in the coach chat (optional)

The chat answers from your own records with fixed rules, and needs nothing for that. With this step, Claude answers the questions the rules don't know. It needs an account in MOTION, internet and your own Claude API key, and Anthropic bills you for each answer. One person can ask 40 questions a day.

1. Connect accounts as described above.
2. Save your key on the server and publish the function:

   ```bash
   npx supabase secrets set ANTHROPIC_API_KEY=your-key
   ```

   ```bash
   npx supabase functions deploy coach
   ```

3. In the app, sign in, open Profile and choose "With AI" under "Your coach".

The key stays on the server and never reaches the app. Each question goes to Claude with your last messages and a summary of your training, food, sleep and health records, such as painful areas. Your name and email are not added. Messages about pain, an emergency or self-harm always get a fixed safe answer, and neither they nor the answers are sent. An answer with a number that isn't in your records is replaced by the fixed rules. The model needs 30 days of data retention at Anthropic.

## Test it

| Command | What it checks | Needs |
|---|---|---|
| `npm run typecheck` | Types | |
| `npm test` | Levels, coach rules, food, sleep, chat, dates, storage and sync | |
| `npm run test:db` | That one person can't read or change another's data | Docker, `npx supabase start` |
| `node e2e/phase1.js` | The whole app, tapped through like a new user | `npm run web`, Playwright |
| `node e2e/phase2.js` | Past workouts, corrections, own tricks, workouts with weights, trends, all without internet | The same |
| `node e2e/account.js` | No internet, password reset, logging a run | The same, with local Supabase connected |
| `node e2e/mo.js` | That Mo only asks for what a phone's 3D can do, and stands still with reduced motion | `npm run web`, Playwright |

For `phase1.js` with accounts and `account.js`, `.env.local` points to the local Supabase; `npx supabase status` prints its address and publishable key.

## Where things are

| Folder | What is in it |
|---|---|
| `src/app` | The screens. The file name is the address |
| `src/domain` | The rules: levels, evidence, what to train today. No screen code, fully tested |
| `src/content` | Ladders, the exercise library, ready workouts and foods |
| `src/mo` | Mo, the 3D coach: his body, his moves and how he is drawn |
| `src/design` | Colours, type, spacing and the shared controls |
| `src/db` | Storage on the phone |
| `src/sync` | Accounts and the copy in Supabase |
| `src/device` | The camera and GPS checks |
| `supabase/migrations` | The database and its access rules |
| `supabase/functions/coach` | Asks Claude, with the key on the server |
| `assets/mo` | Pictures of Mo for lists, and `mo.glb` for other 3D programs |

After changing Mo's body or a move, make his pictures again with `node scripts/mo.js assets`. `node scripts/mo.js sheet out.png` puts every move on one page to check by eye.

Mo is drawn with three.js (MIT licence). The Bricolage Grotesque and Inter typefaces are used under the SIL Open Font License (`assets/fonts/OFL.txt`).
