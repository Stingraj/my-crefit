# Record: GPS recording for runs, walks, rides and skating

Date: 24 December 2026. Approved in chat. Two sessions had each built a recorder, so on the same day it was decided to keep the one on the default branch and to add walks, rides, auto-pause and the voice to it.

## Why

Someone goes for a run with the phone in a pocket and comes back to a distance they can trust, even if the phone locked itself or closed the app.

## Goals

1. Record a run, walk, ride or skate with time, distance and pace. Ride and skate show km/h.
2. Start, pause, resume, finish. Finish only appears after Pause, so nobody ends a run by accident.
3. Auto-pause, with a switch for each kind. It starts on for run, walk and ride, and off for skate, because you stand still between tricks.
4. Keep recording with the screen locked. After the app was closed, go on with the same activity.
5. Say time and pace after every kilometre, with a switch. Never repeat one after a restart.

**Done when** a simulated 5 km with a pause and a restart saves between 4.95 and 5.05 km.

## Must never happen

- Losing a run because the app closed.
- An invented distance. What GPS missed is said, not guessed.
- The route leaving the phone. Only totals sync.
- A walk or ride counting as a run in records, levels or the coach's running goals.

## Rules

They live in `src/domain/track.ts`, with tests.

| Rule | Value |
|---|---|
| Weak position | Accuracy worse than 35 m: ignored |
| Impossible jump | Faster than 12 m/s (run), 8 (walk), 30 (ride), 25 (skate): ignored |
| Engine | Faster than 7 m/s (run), 4 (walk), 18 (ride), 14 (skate) for a minute: neither distance nor time counts |
| Small movements | Distance is added once you are 10 m from the last counted position. Over 150 kinds of simulated GPS shaking, a 5 km run came out between 4.99 and 5.07 km, typically 5.03 |
| Auto-pause | Ten seconds within 7 m (run), 4 m (walk), 10 m (ride), 6 m (skate) stop the clock, from when you stopped until you leave that circle |
| No signal | A straight line, and the time counts. The app says for how long |
| App closed for up to a minute | Recording goes on by itself when the app opens |
| App closed for longer | Recording stops at the last position. The app says when, and Resume goes on |
| Voice | A kilometre is saved as said before it is spoken. One that was passed more than a minute ago is left out |

A very slow walk, under about 1 m/s, can lose a few percent of its time to auto-pause, because GPS can't tell it from standing. The switch turns that off.

## Where things are

| File | What |
|---|---|
| `src/domain/track.ts` | Which positions count, distance, time, auto-pause |
| `src/domain/voice.ts`, `src/lib/voice.ts` | What is said, and when |
| `src/lib/recording.ts` | Start, pause, resume, finish, and what happens after an interruption |
| `src/device/trackTask.ts` | Android and iPhone hand positions over here, also without a screen. The voice is started here for the same reason |
| `src/app/track.tsx` | The screen |

`tracks.auto_pause` and `tracks.spoken` are on the phone only. The server only had to learn the kinds `walk` and `ride`.

## What only a real phone can show

Locked screen, swiping the app away, voice with music and with the screen off, battery use. iPhone has never been compiled, and speech there may stop when the screen locks. Once Android has swiped the app away, recording goes on but the voice may stay silent.
