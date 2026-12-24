# The page for one finished run

Date: 24 December 2026. Approved in chat. Items marked **my call** were not discussed. Change any of them.

First built as a separate page with a made-up sample run. Then GPS recording and its own finished page arrived on the main branch, so the missing parts moved there. The separate page, its storage and the sample run in the app are gone. The made-up run lives on in the tests.

## Goals

1. Route on a map, a time for every kilometre, and pace and elevation charts by distance.
2. Rename the run, delete it, and share it as an image.
3. The first and last 200 m of the route are not in shared images.
4. Done when a browser test passes (`e2e/run.js`) and the route still shows without internet.

## Must never happen

- A shared image that contains any point from the hidden parts, also not covered up or outside the frame.
- A route leaving the phone without the user pressing Share.
- An empty map because there is no internet.

## Where it is

| Part | File |
|---|---|
| The page | `src/components/SessionReview.tsx`, with `RunCharts.tsx` for the charts |
| What a route says about pace and height, and which part may be shared | `src/domain/route.ts` |
| The shared picture and its page | `src/components/SharePicture.tsx`, `src/app/session/share.tsx` |
| A new name | `src/app/session/rename.tsx` |

## Rules

- 200 m is measured along the route from each end. The cut is made on the points, before anything is drawn, and the picture is framed on what is left.
- Close to a start or finish, the way counts only as far as it leads away from there. Otherwise GPS that wanders while someone stands at the door would use up the 200 m, and the rest of the way home would show.
- The visible part starts and ends at recorded points. An invented point in a gap would lie on the straight line to the start.
- A session can hold several recordings. Each has its own start and finish, so each loses both ends.
- When less than 100 m would be left, there is no route in the image, only the numbers. The same when no route is saved.
- A route that passes the start again in the middle still shows that part. The page says so.
- Pauses and rides are gaps: no line is drawn over them, and they count neither as distance nor as pace.
- Charts need a saved route, and numbers that weren't corrected by hand.
- Copies made for sharing are deleted whenever a run or its route is deleted, whichever way that happens. `src/db/repo.ts` takes care of it, not the screens.

## My calls

- The shared image has no start time, because time and place together say when someone is away from home. It has no streets.
- Pace is read over 200 m and height over 100 m, because single GPS points jump.
- A stop doesn't flatten the pace chart: its scale follows the parts where someone moved.
- Height is compared with the start. Android counts from a smooth earth, which in India is tens of metres away from the sea.
- Skates can be shared the same way, with their average speed. Charts are only for runs.

## Only a phone can confirm

The share sheet with the picture, and streets on the map.
