# Counting with the camera

The camera counts push-ups and squats and times planks. It is a beta: **it has never been used on a real phone or by a real person training with it.** What is below was measured on videos and photos on a computer.

## How it works

1. Google's MediaPipe Pose Landmarker (the small "lite" model) finds the joints in up to 15 pictures a second. It runs on the phone. No picture is saved or sent.
2. `src/domain/repCount.ts` turns the joints into a count. It is a plain function with tests, and doesn't know about cameras.
3. `src/device/PoseCamera.tsx` is the only file that knows the camera library, so it can be replaced there. `src/components/CameraSet.tsx` is the screen.

What counts:

| Exercise | A full rep | Where to stand |
|---|---|---|
| Push-up, diamond push-up, on the knees | Elbows bend to about 105 degrees, then the arms are straight again. The hands stay where they are | Side to the phone |
| Incline and wall push-up | The same, with the body in one line | Side to the phone |
| Squat, goblet squat, barbell squat | The hips sink until the thighs are a little above level, then the legs are straight again. The straighter leg decides, so a lunge is not a squat | Any side |
| Plank | The clock runs while shoulder, hip and ankle are about in one line | Side to the phone |

A try that isn't deep enough, or not straight at the top, is shown as "not counted". A rep that was half out of sight is not guessed. The count ends when you leave the position for four seconds, and the set is saved. You can correct it during the rest.

Exercises that aren't in this list have no camera button. Counting by hand is always there.

## What was measured

**Videos.** 229 clips from PushUpBench (by anonymousatom on Hugging Face, CC BY 4.0), with the count in their label. Small model, 15 pictures a second.

| Clip | Label | Counted |
|---|---|---|
| Push-ups | 14 | 14 |
| Push-ups on the knees | 12 | 12 |
| Push-ups with the hands on a box | 11 | 9. The clip is cut, and only 9 can be seen |
| Burpees with a push-up | 16 | 15 |
| Wall push-ups | 10 | 10 |
| Squats, seven clips. Three of them show animated figures, one is with the back against a wall | 6, 15, 12, 15, 6, 11, 10 | 6, 15, 12, 15, 6, 11, 10 |
| Forearm plank and high plank | about 32 seconds each | 32 and 29 seconds |
| Jumping squats, four clips | 21, 10, 21, 23 | 12, 7, 9, 2. These are not offered in the app |
| Drop squats, quick and shallow | 40 | 0 |

At 5 pictures a second, as on a slow phone, the push-ups were counted the same, and one squat was missed in 75.

**Other exercises.** The last 57 clips were only looked at after the rules were final, and none of them shows a push-up, squat or plain plank. The push-up counter counted one rep in each of two of them. The squat counter counted 8 in a yoga warrior pose that bends one leg, and one rep in each of two others. The plank clock ran in several exercises on the elbows. So the camera doesn't know which exercise you do. It trusts that you do the one you chose.

**Photos.** 812 photos from Google's ML Kit sample (Apache 2.0):

| Photo | Recognised |
|---|---|
| Push-up, top | 141 of 201. 48 of the others were taken from the front, where the app asks you to turn |
| Push-up, bottom | 150 of 195. 14 were too shallow for a full rep, 30 were in a wrong position |
| Squat, top | 191 of 191 |
| Squat, bottom | 179 of 225. 35 were too shallow for a full rep |

**Why this isn't proof.** The limits were chosen with most of these videos and photos, so they fit them better than they will fit you. There are only four clips of floor push-ups and one against a wall, none with the hands on a bench or chair, and all have good light. Nobody checked other body shapes, loose clothes, dim rooms or a phone that leans back.

## Finding out how good it is on your phone

The app keeps two numbers for each set: what the camera counted (`camera_count`) and what you saved. Profile, then "Test camera and GPS", shows how often you corrected it. It stays a beta until it agrees with people who count along in 95 of 100 sets.

1. Do ten push-ups with your side to the phone, and count along.
2. Do two that go only halfway. They should show as "not counted".
3. Correct the number if it is wrong. Do the same with squats and a plank.

## Not there yet

- Pull-ups, lunges and one-legged squats.
- A phone on its side. It has to stand upright.
- Tips on form other than depth, straight arms, and the line of the body in a plank. The model can't see a rounded back or how much weight is on a joint.
- An iPhone. It has never been built.

## Test data

`tests/support/poses.json` has the positions of twelve joints from six of the clips. There are no pictures in it. The people who made the set and the licence are named inside. The videos themselves are not in this repository.
