# MOTION

Training app for Android and iPhone. Expo 58, React Native, TypeScript. Read `docs/STATUS.md` for what works today.

## Check your work

```bash
npm run typecheck
npm test
npm run web            # then, in another terminal:
node e2e/phase1.js     # the whole app
node e2e/phase2.js     # library, own skills, past workouts
node e2e/phase3.js     # GPS runs and skates, and what can go wrong
node e2e/history.js    # the history, running records, and correcting or deleting runs
node e2e/record.js     # 5 km with a pause and a restart, the voice, walks and rides
node e2e/run.js        # the page of a finished run: charts, a new name, the shared picture
node e2e/running.js    # running plans, goals, badges, shoes, midnight and time zones
node e2e/combos.js     # combining things, the record book, the whole body and Mo's answers about them
node e2e/yoga.js       # yoga sessions, poses, and yoga when something hurts
node e2e/challenges.js # long challenges, achievements and what Mo wears
node e2e/safety.js     # pain, health and serious messages
node e2e/careful.js    # double taps, leaving without saving, deleting by mistake, a full phone
node e2e/session.js    # doing sets: the timer, the rest, the voice, a small phone
node e2e/camera.js     # counting with the camera, with joints recorded from real videos
node e2e/food.js       # logging food, recipes, a meal plan and its shopping list
node e2e/talk.js       # talking with Mo: interrupting, voices, mute, a small phone
node e2e/friends.js    # four people following, sharing, blocking (needs local Supabase)
```

Put `WAIT=30000` in front on a computer without a graphics card, because Mo is slow to draw there.

`npm run test:db` checks who can read what. It needs Docker and `npx supabase start`. Run it when you touch `supabase/`.

`node e2e/account.js` and `node e2e/friends.js` need the same, and the app connected to it.

After solving merge conflicts, run `npm run typecheck` before you push. On GitHub's conflict page, branch names are easily left in the code.

Never say something works on a phone unless it ran on one. The browser can't test a locked screen, background GPS or the camera.

## Where things go

- `src/domain`: rules, as pure functions with tests. No React, no database.
- `src/db`: storage. Screens read with `useRepo` and write with `getRepo()`.
- GPS recording: rules in `src/domain/track.ts`, start to finish in `src/lib/recording.ts`, the phone's positions in `src/device/trackTask.ts`. There is one recorder. Extend it, don't add another.
- Talking with Mo: rules in `src/domain/talk.ts` and `turn.ts`, the conversation in `src/lib/talk`, his voices in `voice-server/`. Read `docs/VOICE.md` first.
- Camera counting: rules in `src/domain/repCount.ts`, the camera in `src/device/PoseCamera.tsx`. `docs/CAMERA.md` has what was measured. Never change a limit without measuring again.
- `src/app`: screens. `src/design`: the only place for colours, sizes and controls.

## Rules

- The phone's database is the main copy. Everything works offline and without an account.
- Never edit a migration that is already on the main branch. Add a new one, in `src/db/schema.ts` and in `supabase/migrations`.
- A new synced table needs: a line in `SYNCED`, a Supabase migration with owner-only access, and a row in `trainedPhone()` in `tests/supabase/access.test.ts`.
- A new phone-only table must be added to `exportAll()` and `wipe()`.
- Totals, records and levels are calculated from saved rows. A number on the screen is never invented.
- GPS positions never leave the phone unless the user shares them.
- Every control has a label and a role. Touch targets are at least 44 px, text contrast at least 4.5:1, and animations stop with "reduce motion".
- Copy is plain English with curly apostrophes, short, and says what to do next.
- Several sessions at once: one branch each, and don't change another session's tables.
