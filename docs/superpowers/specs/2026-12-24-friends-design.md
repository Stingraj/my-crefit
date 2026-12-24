# Friends: follow, share, kudos, comments, leaderboard

Date: 24 December 2026. Approved in chat. Items marked **my call** were not discussed. Change any of them.

## Why

Training with people you know keeps you going. The feature must never cost privacy: everything is private until you share it.

## Must never happen

- A stranger, a signed-out visitor, someone waiting for approval or a blocked person sees an activity, in any way.
- A follower sees something that wasn't shared.
- A location, a clock time, a note, pain or a feeling leaves the account through sharing.
- Someone learns that they were blocked.

## What it does

| Part | Rule |
|---|---|
| Username | 3 to 20 letters, numbers or `_`. Needed before following or sharing |
| Finding people | Exact username only. A stranger sees the username and name, nothing else |
| Follow | One way. The other person approves each request. Following back is a separate request |
| Share | Off by default, one finished activity at a time, after a preview. Can be stopped anytime. Works offline and goes out at the next sync |
| What is sent | Title, day, minutes, and for each exercise its name, a short result and whether it was a new best |
| Feed | Shared activities of people you follow, and your own, newest day first |
| Kudos | One per person per activity, not on your own. Can be taken back |
| Comments | Up to 500 characters, from people who can see the activity. The writer and the activity's owner can delete them |
| Leaderboard | You and the people you follow, Monday to Sunday. Training days first, then minutes. Shared activities only |
| Block | Ends following both ways, removes kudos and comments on each other's activities, hides each from the other everywhere. Unblocking brings nothing back |
| Report | A person, an activity or a comment, with a reason and a note. Saved in a private table with a copy of the reported text |

**My calls:** no comments or kudos in the data export, because they live on the server. Deleting an account deletes the reports about it. No notifications: a count on the Friends button shows waiting requests.

## Location

GPS routes stay on the phone. A shared run has its distance, time and pace, but no route, so there is no start or end to give away. A shared activity has no place for a location: the server accepts only the fields above and refuses anything else. If routes are ever shared, the phone must first cut at least 200 metres around the start and the end, wherever the route passes that area.

## Approaches

| | Trade-off |
|---|---|
| **A. A separate shared copy (picked)** | Private records keep their owner-only lock. Followers read a second table that holds only the fields above |
| B. A "shared" switch on the private record | Less work, but database rules hide rows and not fields, so followers would also get the feeling, the clock time and later the route |
| C. Checks in server code | The database would trust that code, and database tests couldn't prove the rules |

## How it fits the app

- `activity_shares` is the owner's private decision to share. It syncs like every other record, so sharing works offline.
- A database trigger copies it to `shared_activities`, the only table followers can read. Deleting the session or the share removes the copy, its kudos and its comments.
- Follow, block and report go through database functions, so a blocked person gets the same answer as for a username that doesn't exist.
- The Friends screens open from Today, not from a new tab, so they can move to the redesign.

## Not included

Notifications, photos or videos, public profiles, a screen for handling reports.
