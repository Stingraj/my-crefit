/**
 * Counts push-ups and squats and times planks from the joints the camera finds.
 *
 * Everything is measured flat in the picture. The model also guesses depth, but on real push-ups that guess
 * separated "up" from "down" far worse than the plain angle did. The limits below come from 812 photos of
 * people at the top and the bottom of push-ups and squats, and were checked on videos with a known count.
 * docs/CAMERA.md has the numbers.
 */
export type CameraMove = 'pushup' | 'incline' | 'squat' | 'plank';

export const JOINTS = ['leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist', 'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle'] as const;
export type JointName = (typeof JOINTS)[number];
/** A joint in pixels. `seen` runs from 0 to 1, and is 0 outside the picture, where the model only guesses. */
export type Joint = { x: number; y: number; seen: number };
export type Body = Record<JointName, Joint>;

/** What to tell someone who stands two metres away from the phone. */
export type Hint =
  | 'nobody' | 'step-back' | 'get-down' | 'hands-up' | 'stand' | 'arms-straight' | 'body-straight'
  | 'deeper' | 'hips-up' | 'hips-down' | 'legs-straight';

/** The hand of the arm that is measured, and the length of the back to compare distances with. */
type Hand = { left: boolean; x: number; y: number; back: number };
/** `lost`: the position broke in the middle of a rep. The next one starts from the top again. */
type Phase = 'top' | 'going' | 'deep' | 'lost';
export type Count = {
  move: CameraMove;
  /** Waiting for the start position, counting, or finished because the position was left for good. */
  stage: 'waiting' | 'counting' | 'done';
  reps: number;
  /** Movements that were clearly a try, but not deep enough or not straight at the top. */
  partial: number;
  /** Seconds in position, for a plank. */
  seconds: number;
  hint: Hint | null;
  /** When the hint last changed, so a voice doesn't repeat it. */
  hintAt: number;
  // What follows is only for the next step of the count.
  phase: Phase;
  readyFrom: number | null;
  goodAt: number;
  from: number;
  topAt: number;
  deepest: number;
  /** The straightest moment since the bottom of the rep. */
  rise: number;
  /** Where the supporting hand was at the top, and in how many pictures it was somewhere else. */
  hand: Hand | null;
  slips: number;
  recent: readonly { at: number; bend: number }[];
};

/** In position this long before the count starts, so getting down to the floor isn't a rep. */
const SETTLE = 600;
/** Out of position this long is a lost start position. After reps it is the end of the set. */
const LOST = 1500;
const LEFT = 4000;
/** A wrong position this long breaks off the rep that was under way. A shorter one can be a slip of the model. */
const BROKEN = 200;
/** Nobody does a full rep faster than this. A jump of a joint can look like it. */
const FASTEST = 450;
const SEEN = 0.5;
/** 0 is straight, 1 is deep enough. */
const TOP = 0.3;
const HALF = 0.42;
/** In a push-up the hands stay where they are: in the videos within 0.24 lengths of the back, and in punches they went 0.45 or further. */
const SLIP = 0.3;

export const startCount = (move: CameraMove): Count => ({
  move, stage: 'waiting', reps: 0, partial: 0, seconds: 0, hint: null, hintAt: 0,
  phase: 'top', readyFrom: null, goodAt: 0, from: 0, topAt: 0, deepest: 0, rise: 1, hand: null, slips: 0, recent: [],
});

function angle(a: Joint, b: Joint, c: Joint): number {
  const [ux, uy, vx, vy] = [a.x - b.x, a.y - b.y, c.x - b.x, c.y - b.y];
  const size = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  return size ? (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / size))) * 180) / Math.PI : 180;
}

type Side = { shoulder: Joint; elbow: Joint; wrist: Joint; hip: Joint; knee: Joint; ankle: Joint };
const sideOf = (b: Body, left: boolean): Side => (left
  ? { shoulder: b.leftShoulder, elbow: b.leftElbow, wrist: b.leftWrist, hip: b.leftHip, knee: b.leftKnee, ankle: b.leftAnkle }
  : { shoulder: b.rightShoulder, elbow: b.rightElbow, wrist: b.rightWrist, hip: b.rightHip, knee: b.rightKnee, ankle: b.rightAnkle });
const clear = (...joints: Joint[]) => Math.min(...joints.map((j) => j.seen));
/** How far the back leans from upright: 0 standing, 90 level with the floor, more with the hips above the shoulders. */
const lean = ({ shoulder, hip }: Side) => (Math.atan2(Math.abs(shoulder.x - hip.x), hip.y - shoulder.y) * 180) / Math.PI;

/** What one picture says: either what is wrong with the position, or how deep the movement is. */
type Look = { wrong: Hint; bend?: undefined } | { wrong?: undefined; bend: number; form: Hint | null; hand?: Hand };

/** The bend of the elbow, for someone seen from the side. With `incline`, the hands are on something high, up to a wall. */
function lookAtPushup(body: Body, incline: boolean): Look {
  const [left, right] = [sideOf(body, true), sideOf(body, false)];
  const arm = (s: Side) => clear(s.shoulder, s.elbow, s.wrist, s.hip);
  const side = arm(left) >= arm(right) ? left : right;
  if (arm(side) < SEEN) return { wrong: 'step-back' };
  const { shoulder, elbow, wrist, hip, knee } = side;
  const back = lean(side);
  const bent = angle(shoulder, elbow, wrist);
  // A straight arm that holds the body up is square to the back. It hangs beside it when standing, and lies beside the head in a crunch.
  const square = angle(hip, shoulder, wrist);
  if (incline) {
    // One line from the shoulder to the knee. Someone who sits, or lies on the back, is folded there.
    if (knee.seen >= SEEN && angle(shoulder, hip, knee) < 145) return { wrong: 'body-straight' };
    if (back > 80 || (bent > 140 && (square < 45 || square > 130))) return { wrong: 'hands-up' };
  } else {
    if (back < 45) return { wrong: 'get-down' };
    // The hips high above the shoulders bend the elbows in the picture without a push-up.
    if (back > 110) return { wrong: 'hips-down' };
    const reach = wrist.y - shoulder.y;
    if (wrist.y < hip.y - 0.15 * Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y)) return { wrong: 'get-down' };
    if (bent > 140 && (square > 130 || reach < 0.6 * Math.hypot(wrist.x - shoulder.x, reach))) return { wrong: 'get-down' };
  }
  return { bend: (165 - bent) / 60, form: null, hand: { left: side === left, x: wrist.x, y: wrist.y, back: Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y) } };
}

/**
 * How far the hips have sunk towards the knees. It reads the same from the front, from the side and in between.
 * Deep enough is a thigh a little above level. Full squats in the videos go much deeper, and quick dips stay well above it.
 */
function lookAtSquat(body: Body): Look {
  const legs = [sideOf(body, true), sideOf(body, false)].filter((s) => clear(s.hip, s.knee, s.ankle, s.shoulder) >= SEEN);
  if (!legs.length) return { wrong: 'step-back' };
  if (legs.some((s) => lean(s) > 75 || s.hip.y > s.ankle.y)) return { wrong: 'stand' };
  // The straighter leg decides. In a high knee, a lunge or a step only one leg bends.
  const depth = Math.min(...legs.map((s) => {
    const shin = Math.hypot(s.knee.x - s.ankle.x, s.knee.y - s.ankle.y);
    const thigh = shin ? (s.knee.y - s.hip.y) / shin : 1;
    // Hips can only sink when the knees bend. Straight legs mean the person moved, not the hips. From the very front, a deep bend can look straight.
    return thigh > 0.6 && angle(s.hip, s.knee, s.ankle) > 165 ? 0 : (1 - thigh) / 0.55;
  }));
  return { bend: depth, form: null };
}

/** A straight line from shoulder to ankle, held up by the arms. */
function lookAtPlank(body: Body, told: Hint | null): Look {
  const [left, right] = [sideOf(body, true), sideOf(body, false)];
  const all = (s: Side) => clear(s.shoulder, s.elbow, s.hip, s.ankle);
  const side = all(left) >= all(right) ? left : right;
  if (all(side) < SEEN) return { wrong: 'step-back' };
  const { shoulder, elbow, hip, ankle } = side;
  if (lean(side) < 50) return { wrong: 'get-down' };
  // Lying on the floor, the upper arm is flat too. In a plank it stands upright.
  if (elbow.y - shoulder.y < 0.6 * Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y)) return { wrong: 'get-down' };
  if ([left, right].some((s) => clear(s.hip, s.knee, s.ankle) >= SEEN && angle(s.hip, s.knee, s.ankle) < 135)) return { wrong: 'legs-straight' };
  // Feet in the air are a leg lift.
  if (ankle.y < hip.y) return { wrong: 'get-down' };
  const line = angle(shoulder, hip, ankle);
  const middle = shoulder.y + ((ankle.y - shoulder.y) * (hip.x - shoulder.x)) / (ankle.x - shoulder.x || 1);
  const off: Hint = hip.y < middle ? 'hips-down' : 'hips-up';
  // Raised hips only make it easier. Sagging hips load the lower back, so the clock stops sooner.
  if (line < (off === 'hips-up' ? 145 : 130)) return { wrong: off };
  // Once it is said, the line has to get clearly straighter before it counts as put right.
  return { bend: 0, form: line < (told === off ? 156 : 150) ? off : null };
}

const look = ({ move, hint }: Count, body: Body): Look => (move === 'squat' ? lookAtSquat(body) : move === 'plank' ? lookAtPlank(body, hint) : lookAtPushup(body, move === 'incline'));
/** The middle one of the last three, so a single wild picture doesn't count. On a slow phone three pictures are too long ago, and the newest decides. */
const steady = (recent: Count['recent']) => [...recent.map((r) => r.bend)].sort((a, b) => a - b)[Math.floor(recent.length / 2)]!;

/** Takes one more picture into the count. `at` is in milliseconds. `body` is null when nobody was found. */
export function watch(count: Count, body: Body | null, at: number): Count {
  if (count.stage === 'done') return count;
  const seen: Look = body ? look(count, body) : { wrong: 'nobody' };
  const hinted = (next: Count, hint: Hint | null): Count => (hint === count.hint ? next : { ...next, hint, hintAt: at });

  if (seen.wrong !== undefined) {
    const gone = at - count.goodAt;
    if (count.stage === 'waiting') return hinted({ ...count, readyFrom: null, recent: [] }, seen.wrong);
    // A plank is over when the hips drop. When the camera only lost sight for a moment, it goes on.
    const plank = count.move === 'plank';
    const wait = plank ? (seen.wrong === 'nobody' || seen.wrong === 'step-back' ? 3000 : LOST) : LEFT;
    if (gone >= wait) return plank && count.seconds < 3 ? { ...startCount(count.move), hint: seen.wrong, hintAt: at } : hinted({ ...count, stage: plank || count.reps || count.partial ? 'done' : 'waiting', readyFrom: null, recent: [] }, seen.wrong);
    // A rep that was interrupted halfway doesn't count.
    const blind = seen.wrong === 'nobody' || seen.wrong === 'step-back';
    const broken = gone >= (blind ? LOST : BROKEN) && !plank;
    return hinted(broken ? { ...count, phase: 'lost', deepest: 0, recent: [] } : count, gone >= LOST || (plank && !blind) ? seen.wrong : count.hint);
  }

  const recent = [...count.recent, { at, bend: seen.bend }].filter((r) => at - r.at < 250).slice(-3);
  const bend = steady(recent.length < 3 ? recent.slice(-1) : recent);
  if (count.stage === 'waiting') {
    // The count starts at the top, after a moment in position. Nobody has to hold still: some start right away.
    const readyFrom = count.readyFrom ?? at;
    if (bend >= TOP) return hinted({ ...count, readyFrom, recent }, count.move === 'squat' ? 'stand' : 'arms-straight');
    if (at - readyFrom < SETTLE) return hinted({ ...count, readyFrom, recent }, null);
    return hinted({ ...count, stage: 'counting', readyFrom, recent, goodAt: at, from: readyFrom, topAt: at, phase: 'top', deepest: 0, hand: seen.hand ?? null }, seen.form);
  }

  // No picture for a while, for example with the app in the background. Nothing is known about that time.
  const gap = at - count.goodAt;
  if (count.move === 'plank' && gap > 3000) return count.seconds < 3 ? startCount('plank') : { ...count, stage: 'done' };
  const next = { ...count, recent, goodAt: at, ...(gap > LOST && { phase: 'lost' as const }) };
  if (count.move === 'plank') return hinted({ ...next, seconds: Math.floor((at - count.from) / 1000) }, seen.form);

  const { hand = null } = seen;
  if (next.phase === 'lost') return bend < TOP ? hinted({ ...next, phase: 'top', topAt: at, deepest: 0, hand, slips: 0 }, null) : next;
  // Hands that move are punching or reaching. They don't carry the body.
  const slipped = !!hand && hand.left === count.hand?.left && Math.hypot(hand.x - count.hand.x, hand.y - count.hand.y) > SLIP * hand.back;
  next.slips = slipped ? count.slips + 1 : 0;
  if (count.phase !== 'top' && next.slips > 1) return { ...next, phase: 'lost', deepest: 0 };
  const deepest = Math.max(count.deepest, bend);
  if (count.phase === 'top') {
    // The clock of a rep starts when the body leaves the top.
    if (bend < TOP) return { ...next, topAt: at, deepest: 0, hand };
    return { ...next, phase: 'going', deepest };
  }
  if (count.phase === 'going') {
    if (bend >= 1) return { ...next, phase: 'deep', deepest, rise: 1 };
    if (bend >= TOP) return { ...next, deepest };
    // Back at the top without having been deep.
    const tried = deepest >= HALF && at - count.topAt >= FASTEST;
    const up: Count = { ...next, phase: 'top', topAt: at, deepest: 0, hand, partial: count.partial + (tried ? 1 : 0) };
    return tried ? { ...up, hint: 'deeper', hintAt: at } : up;
  }
  // From the bottom, only a full way up finishes the rep.
  if (bend < TOP) {
    const real = at - count.topAt >= FASTEST;
    return hinted({ ...next, phase: 'top', topAt: at, deepest: 0, hand, reps: count.reps + (real ? 1 : 0) }, null);
  }
  // Clearly on the way up and down again without having been straight: that was no full rep.
  if (bend >= 1 && count.rise < HALF) return { ...next, partial: count.partial + 1, rise: 1, hint: count.move === 'squat' ? 'stand' : 'arms-straight', hintAt: at };
  return { ...next, deepest, rise: Math.min(count.rise, bend) };
}

/** What someone two metres away should hear about the step from one count to the next. */
export function callOut(before: Count, now: Count, target: number | undefined, at: number, last: { hint: number }): { say: string; hint?: boolean } | null {
  if (now.stage === 'counting' && before.stage === 'waiting') return { say: 'Go' };
  if (now.reps > before.reps) return { say: now.reps === target ? `${now.reps}. Target reached.` : String(now.reps) };
  if (now.seconds > before.seconds) {
    const passed = (n: number) => before.seconds < n && now.seconds >= n;
    if (target && passed(target)) return { say: 'Target reached. Stop when you like.' };
    if (target && target >= 20 && passed(Math.round(target / 2))) return { say: 'Halfway' };
  }
  if (!now.hint || now.stage === 'done') return null;
  // Someone who is still getting ready gets a moment first. During a set a mistake is said at once, but not over and over.
  const due = now.stage === 'waiting' ? at - now.hintAt > 2500 && at - last.hint > 8000 : now.hintAt === at && at - last.hint > 4000;
  return due ? { say: hintText(now.move, now.hint), hint: true } : null;
}

const HINTS: Record<CameraMove | 'any', Partial<Record<Hint, string>>> = {
  any: {
    nobody: 'I can’t see you yet', 'step-back': 'Step back until I see all of you', 'get-down': 'Get into position, side to the phone', 'hands-up': 'Hands on the edge, side to the phone',
    stand: 'Stand up straight', 'arms-straight': 'Straighten your arms', 'body-straight': 'One line from shoulders to knees', deeper: 'Go a little deeper',
    'hips-up': 'Lift your hips', 'hips-down': 'Lower your hips', 'legs-straight': 'Straighten your legs',
  },
  pushup: { 'get-down': 'Get into a push-up, side to the phone' },
  incline: {},
  squat: { stand: 'Stand up all the way' },
  plank: { 'get-down': 'Get into your plank, side to the phone' },
};
export const hintText = (move: CameraMove, hint: Hint): string => HINTS[move][hint] ?? HINTS.any[hint]!;

/**
 * How often the camera's number was left as it was, over all sets it counted. This is the only accuracy the app shows.
 * A set that nobody checked also looks right, so it is an upper limit and not proof.
 */
export function agreement(sets: readonly { camera_count: number | null; reps: number | null; seconds: number | null }[]): { sets: number; kept: number } {
  const counted = sets.filter((s) => s.camera_count !== null);
  return { sets: counted.length, kept: counted.filter((s) => s.camera_count === (s.reps ?? s.seconds)).length };
}

type Point = { x: number; y: number; visibility: number } | null | undefined;
/** The joints of one picture, in pixels. The model also places joints outside the picture. Those are guesses, so they count as not seen. */
export function bodyFrom(points: Partial<Record<JointName, Point>>, width: number, height: number): Body | null {
  const body = {} as Body;
  for (const name of JOINTS) {
    const p = points[name];
    if (!p) return null;
    body[name] = { x: p.x * width, y: p.y * height, seen: p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1 ? 0 : p.visibility };
  }
  return body;
}
