# The page for one finished run

Date: 24 December 2026. Approved in chat. Items marked **my call** were not discussed. Change any of them.

## Why

Phase 3 records runs with GPS. This is its first piece: the page a finished run opens on, built with a sample run, so it is ready when recording works.

## Goals

1. Route on a map, splits for every kilometre, and pace and elevation charts by distance.
2. Rename the run, delete it, and share it as an image.
3. The first and last 200 m of the route are not in shared images.
4. Done when a browser test passes and the route still shows without internet.

## Not in this step

Recording a run, skate sessions, uploading routes, a map you can zoom, and the orange look from the other branch.

## Must never happen

- The sample run counting in records, levels, streaks, totals or coach advice.
- A shared image that contains any point from the hidden parts, also not covered up or outside the frame.
- A route leaving the phone without the user pressing Share.
- An empty map because there is no internet.

## Approaches

| | Trade-off |
|---|---|
| **A. The app draws the route, streets go underneath (picked)** | The route never depends on a network or a map library. The map is fixed and can't be zoomed |
| B. The map library draws streets and route | Zooming works, but without the library or its files there is no route |
| C. Route only, no streets | Simplest, but not a map |

## The page

- **Opens from** Profile, "Test camera and GPS", "Open the sample run". After the sample was deleted, the same button makes a new one.
- **Head:** name, day, distance, time, average pace, climb. The sample says that it is a sample and doesn't count.
- **Map:** the whole route with a start and a finish mark. Streets from MapLibre with OpenFreeMap when there is internet, with the credit both require.
- **Splits:** one line for each kilometre with its pace, a bar and the height change. The last line is the part that is left over. The fastest full kilometre is marked.
- **Charts:** pace and elevation over distance. Tap to read a point.
- **Rename:** up to 60 characters, not empty. **Delete:** asks first. Both work without internet.
- **Shared image:** name, day, distance, time, pace and the route line. No streets and no start or finish mark. Distance and time are those of the whole run.

## Rules

- 200 m is measured along the route from each end. The cut is made on the points, before anything is drawn, and the picture is framed on what is left.
- With 400 m or less there is no route in the image, only the numbers.
- A route that passes the start again in the middle still shows that part.
- The run and its points are stored on the phone in tables that never sync. They are in the data export, and "Delete everything" removes them.
- The sample is a made-up run of 5.2 km around Cubbon Park in Bengaluru. The repository is public, so no real run goes in it.

## My calls

- The shared image has no start time, because time and place together say when someone is away from home.
- Pace is smoothed over about 200 m, because single GPS points jump.
- Climb ignores changes under 3 m for the same reason.

## Only a phone can confirm

Streets on the map, and the share sheet with the picture.
