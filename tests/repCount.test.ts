import { cameraMove } from '@/content/camera';
import { STANDARD } from '@/content/library';
import { agreement, bodyFrom, callOut, hintText, JOINTS, startCount, watch, type Body, type CameraMove, type Count, type Hint } from '@/domain/repCount';

import { clips, framesOf, type Clip, type Frame } from './support/poses';

const play = (move: CameraMove, frames: readonly Frame[], from: Count = startCount(move)) => frames.reduce((count, f) => watch(count, f.body, f.at), from);
const every = (n: number, frames: readonly Frame[]) => frames.filter((_, i) => i % n === 0);

describe('people in real videos', () => {
  test.each(Object.entries(clips).filter(([name]) => name !== 'plank' && name !== 'lunges'))('%s are counted exactly as in the label', (_, clip: Clip) => {
    expect(play(clip.move, framesOf(clip))).toMatchObject({ reps: clip.counted, partial: 0 });
  });
  test.each(Object.entries(clips).filter(([name]) => name !== 'plank' && name !== 'lunges'))('%s are also counted by a slow phone that manages four pictures a second', (_, clip: Clip) => {
    expect(play(clip.move, every(2, framesOf(clip))).reps).toBe(clip.counted);
  });
  test('the front camera shows a mirror image, and the count is the same', () => {
    for (const clip of [clips.pushups, clips.squats]) {
      const mirrored = framesOf(clip).map((f) => ({ ...f, body: f.body && (Object.fromEntries(JOINTS.map((n) => [n, { ...f.body![n], x: clip.width - f.body![n].x }])) as Body) }));
      expect(play(clip.move, mirrored).reps).toBe(clip.counted);
    }
  });
  test('a plank is timed for as long as it is held', () => {
    const { seconds, reps } = play('plank', framesOf(clips.plank));
    expect(Math.abs(seconds - clips.plank.counted)).toBeLessThanOrEqual(1);
    expect(reps).toBe(0);
  });
  test('lunges are not squats', () => expect(play('squat', framesOf(clips.lunges)).reps).toBe(0));
  test('nothing is counted when somebody does another exercise', () => {
    const moves: CameraMove[] = ['pushup', 'incline', 'squat', 'plank'];
    for (const [name, clip] of Object.entries(clips)) for (const move of moves) {
      // A push-up starts in a high plank, so the plank clock may run at the top.
      if (move === clip.move || move === 'plank') continue;
      expect([name, move, play(move, framesOf(clip)).reps]).toEqual([name, move, 0]);
    }
  });
});

/** Someone in a push-up, seen from the side. `bend` runs from 0 for straight arms to 1 for deep enough. */
function pushup(bend: number, seen = 0.95): Body {
  const half = ((165 - 60 * bend) / 2) * (Math.PI / 180), arm = 45, high = 290 - 2 * arm * Math.sin(half), drop = high - 200;
  const at = { Shoulder: [200, high], Elbow: [200 + arm * Math.cos(half), (high + 290) / 2], Wrist: [200, 290], Hip: [330, 235 + drop * 0.6], Knee: [420, 260 + drop * 0.3], Ankle: [510, 285] } as Record<string, number[]>;
  return Object.fromEntries(JOINTS.map((n) => { const [x, y] = at[n.replace(/left|right/, '')]!; return [n, { x: x!, y: y!, seen }]; })) as Body;
}
/** Someone seen from the front. `depth` is 0 standing and 1 with the thighs about level. */
function squat(depth: number): Body {
  const sink = 60 * depth;
  const at = { Shoulder: [30, 100 + sink], Elbow: [40, 140 + sink], Wrist: [40, 180 + sink], Hip: [18, 200 + sink], Knee: [22 + 60 * depth, 280], Ankle: [20, 360] } as Record<string, number[]>;
  return Object.fromEntries(JOINTS.map((n) => { const [x, y] = at[n.replace(/left|right/, '')]!; return [n, { x: 300 + (n.startsWith('left') ? 1 : -1) * x!, y: y!, seen: 0.95 }]; })) as Body;
}
/** Goes from one value to the next in the given seconds, at 15 pictures a second. */
function motion(body: (v: number) => Body, path: readonly [seconds: number, to: number][], start = 0): Frame[] {
  const frames: Frame[] = [];
  let at = start, value = path[0]![1];
  for (const [seconds, to] of path) {
    const n = Math.max(1, Math.round(seconds * 15));
    for (let i = 1; i <= n; i++) frames.push({ at: Math.round((at += 1000 / 15)), body: body(value + ((to - value) * i) / n) });
    value = to;
  }
  return frames;
}
const blank = (seconds: number, start: number): Frame[] => Array.from({ length: Math.round(seconds * 15) }, (_, i) => ({ at: Math.round(start + ((i + 1) * 1000) / 15), body: null }));
const end = (frames: readonly Frame[]) => frames.at(-1)!.at;
const REP: [number, number][] = [[0.7, 1.2], [0.7, 0]];
const READY: [number, number] = [1, 0];

describe('what is a rep', () => {
  test('full reps count one by one', () => {
    expect(play('pushup', motion(pushup, [READY, ...REP, ...REP, ...REP]))).toMatchObject({ reps: 3, partial: 0, stage: 'counting' });
    expect(play('squat', motion(squat, [READY, ...REP, ...REP]))).toMatchObject({ reps: 2, partial: 0 });
  });
  test('a half rep is not counted, but it is noticed', () => {
    const count = play('pushup', motion(pushup, [READY, ...REP, [0.6, 0.6], [0.6, 0], ...REP]));
    expect(count).toMatchObject({ reps: 2, partial: 1 });
    expect(play('squat', motion(squat, [READY, [0.6, 0.6], [0.6, 0]]))).toMatchObject({ reps: 0, partial: 1, hint: 'deeper' });
  });
  test('coming only halfway up is not a new rep', () => {
    const count = play('pushup', motion(pushup, [READY, [0.7, 1.2], [0.4, 0.35], [0.3, 0.35], [0.4, 1.2], [0.7, 0]]));
    expect(count).toMatchObject({ reps: 1, partial: 1 });
    expect(play('squat', motion(squat, [READY, [0.7, 1.2], [0.4, 0.25], [0.3, 0.25], [0.4, 1.2]])).hint).toBe('stand');
  });
  test('resting at the bottom or the top changes nothing', () => {
    expect(play('pushup', motion(pushup, [READY, [0.7, 1.2], [3, 1.2], [0.7, 0], [6, 0], ...REP])).reps).toBe(2);
  });
  test('a joint that jumps for one picture is not a rep', () => {
    const frames = motion(pushup, [[3, 0]]);
    frames[25] = { ...frames[25]!, body: pushup(1.4) };
    expect(play('pushup', frames)).toMatchObject({ reps: 0, partial: 0 });
  });
  test('small bounces are nothing at all', () => expect(play('squat', motion(squat, [READY, [0.3, 0.25], [0.3, 0], [0.3, 0.25], [0.3, 0]]))).toMatchObject({ reps: 0, partial: 0 }));
});

describe('the start and the end of a set', () => {
  test('getting down to the floor is not a rep', () => {
    expect(play('pushup', motion(pushup, [[0.2, 1.2], [0.3, 0]]))).toMatchObject({ stage: 'waiting', reps: 0 });
    // Pushing up from the floor to the start position isn't one either.
    expect(play('pushup', motion(pushup, [[2, 1.2], [0.7, 0], ...REP]))).toMatchObject({ stage: 'counting', reps: 1, partial: 0 });
  });
  test('nobody has to hold still first', () => {
    const quick: [number, number][] = [[0.5, 1.2], [0.5, 0]];
    expect(play('pushup', motion(pushup, [[0.1, 0], ...quick, ...quick, ...quick, ...quick])).reps).toBeGreaterThanOrEqual(3);
  });
  test('arms that punch in front of a wall are not push-ups', () => {
    const wall = (v: number): Body => {
      const at = { Shoulder: [200, 100], Elbow: [240 - 20 * v, 105 + 30 * v], Wrist: [280 - 75 * v, 105], Hip: [185, 200], Knee: [175, 280], Ankle: [165, 360] } as Record<string, number[]>;
      return Object.fromEntries(JOINTS.map((n) => { const [x, y] = at[n.replace(/left|right/, '')]!; return [n, { x: x!, y: y!, seen: 0.95 }]; })) as Body;
    };
    const punches = motion(wall, [READY, [0.4, 1], [0.4, 0], [0.4, 1], [0.4, 0], [0.4, 1], [0.4, 0]]);
    expect(play('incline', punches.slice(0, 15)).stage).toBe('counting');
    expect(play('incline', punches).reps).toBe(0);
  });
  test('standing up after the last push-up ends the set without another rep', () => {
    const reps = motion(pushup, [READY, ...REP, ...REP]);
    const up = motion(squat, [[5, 0]], end(reps));
    expect(play('pushup', [...reps, ...up])).toMatchObject({ stage: 'done', reps: 2, partial: 0 });
  });
  test('walking out of the picture ends the set', () => {
    const reps = motion(squat, [READY, ...REP]);
    expect(play('squat', [...reps, ...blank(3, end(reps))]).stage).toBe('counting');
    expect(play('squat', [...reps, ...blank(4.5, end(reps))])).toMatchObject({ stage: 'done', reps: 1, hint: 'nobody' });
  });
  test('losing sight for a moment costs nothing', () => {
    const first = motion(pushup, [READY, ...REP]), gap = blank(1, end(first)), rest = motion(pushup, [[0.3, 0], ...REP], end(gap));
    expect(play('pushup', [...first, ...gap, ...rest]).reps).toBe(2);
  });
  test('a rep that was half out of sight is not guessed', () => {
    const down = motion(pushup, [READY, [0.7, 1.2]]), gap = blank(2, end(down)), up = motion(pushup, [[0.5, 0], [1, 0]], end(gap));
    expect(play('pushup', [...down, ...gap, ...up])).toMatchObject({ reps: 0, stage: 'counting', phase: 'top' });
  });
  test('without a rep, leaving goes back to waiting', () => {
    const ready = motion(pushup, [READY]);
    expect(play('pushup', [...ready, ...blank(5, end(ready))]).stage).toBe('waiting');
  });
  test('a finished set stays as it is', () => {
    const done: Count = { ...startCount('squat'), stage: 'done', reps: 5 };
    expect(play('squat', motion(squat, [READY, ...REP]), done)).toBe(done);
  });
  test('time with the app in the background is not added to a plank', () => {
    const [first, second] = [motion(pushup, [[10, 0]]), motion(pushup, [[5, 0]], 70_000)];
    const count = play('plank', [...first, ...second]);
    expect(count.stage).toBe('done');
    expect(count.seconds).toBeGreaterThanOrEqual(9);
    expect(count.seconds).toBeLessThanOrEqual(10);
  });
  test('a plank ends when the person gets up, at the time they were last in position', () => {
    const hold = motion(pushup, [[20, 0]]);
    const count = play('plank', [...hold, ...motion(squat, [[4, 0]], end(hold))]);
    expect(count).toMatchObject({ stage: 'done' });
    expect(count.seconds).toBeGreaterThanOrEqual(19);
    expect(count.seconds).toBeLessThanOrEqual(20);
  });
});

describe('bad pictures', () => {
  test('without a clear view nothing is counted', () => {
    expect(play('pushup', motion((v) => pushup(v, 0.3), [READY, ...REP, ...REP]))).toMatchObject({ reps: 0, stage: 'waiting', hint: 'step-back' });
    expect(play('squat', blank(3, 0))).toMatchObject({ stage: 'waiting', hint: 'nobody' });
  });
  test('joints outside the picture are guesses, and count as not seen', () => {
    const points = Object.fromEntries(JOINTS.map((n) => [n, { x: 0.5, y: 0.5, visibility: 0.9 }]));
    expect(bodyFrom(points, 720, 1280)!.leftKnee).toEqual({ x: 360, y: 640, seen: 0.9 });
    expect(bodyFrom({ ...points, leftKnee: { x: 0.5, y: 1.1, visibility: 0.9 } }, 720, 1280)!.leftKnee.seen).toBe(0);
    expect(bodyFrom({ ...points, leftKnee: null }, 720, 1280)).toBeNull();
    expect(bodyFrom({}, 720, 1280)).toBeNull();
  });
});

describe('what is said', () => {
  const spoken = (move: CameraMove, frames: readonly Frame[], target?: number) => {
    let count = startCount(move), hint = -Infinity;
    const words: string[] = [];
    for (const f of frames) {
      const next = watch(count, f.body, f.at), call = callOut(count, next, target, f.at, { hint });
      if (call) { words.push(call.say); if (call.hint) hint = f.at; }
      count = next;
    }
    return words;
  };
  test('go, every rep, and the target', () => expect(spoken('pushup', motion(pushup, [READY, ...REP, ...REP, ...REP]), 2)).toEqual(['Go', '1', '2. Target reached.', '3']));
  test('a half rep gets one short tip', () => expect(spoken('squat', motion(squat, [READY, [0.6, 0.6], [0.6, 0], ...REP]), 5)).toEqual(['Go', 'Go a little deeper', '1']));
  test('halfway and the target of a plank', () => expect(spoken('plank', motion(pushup, [[31, 0]]), 30)).toEqual(['Go', 'Halfway', 'Target reached. Stop when you like.']));
  test('without a target only the reps are said', () => expect(spoken('pushup', motion(pushup, [READY, ...REP]))).toEqual(['Go', '1']));
  test('someone who sets up the phone is not talked at all the time', () => {
    const words = spoken('squat', blank(20, 0), 5);
    expect(words.length).toBeGreaterThanOrEqual(2);
    expect(words.length).toBeLessThanOrEqual(3);
  });
  test('every hint has words', () => {
    const hints: Hint[] = ['nobody', 'step-back', 'get-down', 'hands-up', 'stand', 'arms-straight', 'body-straight', 'deeper', 'hips-up', 'hips-down', 'legs-straight'];
    for (const move of ['pushup', 'incline', 'squat', 'plank'] as const) for (const hint of hints) expect(hintText(move, hint)).toMatch(/^[A-Z].+[a-z]$/);
  });
});

test('the app only shows how often the camera was corrected', () => {
  const set = (camera_count: number | null, reps: number | null, seconds: number | null = null) => ({ camera_count, reps, seconds });
  expect(agreement([])).toEqual({ sets: 0, kept: 0 });
  expect(agreement([set(10, 10), set(9, 10), set(null, 12), set(30, null, 30)])).toEqual({ sets: 3, kept: 2 });
});

test('the camera is offered only for exercises that exist, and fits what they measure', () => {
  const filmed = STANDARD.all.filter((s) => cameraMove(s));
  expect(filmed.map((s) => s.id).sort()).toEqual(['cal-diamond', 'core-1', 'core-2', 'legs-1', 'push-1', 'push-2', 'str-back-squat', 'str-goblet-squat']);
  for (const s of filmed) { expect(s.measure).toBe(cameraMove(s) === 'plank' ? 'hold' : 'reps'); expect(s.perSide).toBeFalsy(); }
});
