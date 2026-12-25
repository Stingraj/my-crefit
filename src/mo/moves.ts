/**
 * Everything Mo can do. A move is a short loop of key poses.
 *
 * Mo looks along +z. x is his left, y is up and the ground is at 0. Standing, he is about two units tall.
 * Hands and feet are given as places, and elbows and knees follow from them.
 */
export type V3 = readonly [number, number, number];

type Key = {
  hip: V3;
  /** Degrees the back leans forward. 0 is upright, 90 is face down, -90 is on his back, 180 is upside down. */
  lean?: number; roll?: number; yaw?: number;
  /** Degrees: nod down, turn left, tilt. */
  head?: V3;
  /** One place means both sides, mirrored. Two places are left and right. */
  hands: V3 | readonly [V3, V3];
  feet: V3 | readonly [V3, V3];
  /** Degrees each foot points down. */
  toes?: number | readonly [number, number];
  /** Degrees each knee and its foot turn out to the side. */
  knees?: number | readonly [number, number];
};

export type Prop = 'bar' | 'board' | 'sword' | 'wall' | 'box' | 'dumbbells' | 'oneDumbbell' | 'mat' | 'balls' | 'staff' | 'bike';

export type Move = {
  keys: readonly Key[];
  /** Seconds for one round. */
  time: number;
  /** Degrees Mo is turned. 0 faces you. */
  turn: number;
  props?: readonly Prop[];
  /** Runs round and round, instead of resting a moment on each pose. */
  flow?: boolean;
  /** The pose that explains the move best, for still pictures. */
  best?: number;
  /** Turns the sword or staff around. */
  spin?: boolean;
};

/** One pose as plain numbers, so any two poses can be mixed. */
export const POSE_SIZE = 25;

const FRONT = 12, SIDE = 62;
const down = { hip: [0, 0.62, 0], hands: [0.4, 0.62, 0.08], feet: [0.15, 0, 0.02] } as const;
const two = (l: V3, r: V3) => [l, r] as const;
const PLANK = { hip: [0, 0.33, -0.2], lean: 70, head: [-6, 0, 0], hands: [0.27, 0.03, 0.24], feet: [0.12, 0.05, -0.76], toes: 70 } as const;
const HANG = { hip: [0, 0.7, 0], hands: [0.56, 1.74, 0], feet: [0.12, 0.12, -0.06], toes: 40 } as const;
const LYING = { hip: [0, 0.2, 0], lean: -88, head: [-52, 0, 0] } as const;
/** Hands together in front of the chest. Hands are round, so they meet a little beside the middle. */
const PALMS = [0.07, 0.98, 0.3] as const;
const LUNGE = { hip: [0, 0.42, 0.02], lean: 52, head: [-14, 0, 0], hands: [0.3, 0.03, 0.42] } as const;
const CROSSED = { hip: [0, 0.2, -0.06], feet: [-0.13, 0.02, 0.26], toes: 30, knees: 55 } as const;
const FOURS = { hip: [0, 0.46, -0.24], lean: 82, head: [-4, 0, 0], hands: [0.22, 0.03, 0.18], feet: [0.14, 0.1, -0.62], toes: 95 } as const;

/** Every move of its own. Combined moves are made from these, at the end of this file. */
const SINGLE = {
  // Being himself
  idle: { keys: [{ ...down }, { ...down, hip: [0, 0.605, 0], head: [2, 0, 0], hands: [0.405, 0.6, 0.09] }], time: 2.8, turn: FRONT, best: 0 },
  wave: { keys: [{ ...down, head: [0, 0, 7], hands: two([0.74, 1.38, 0.14], [-0.4, 0.62, 0.08]) }, { ...down, head: [0, 0, 11], hands: two([0.62, 1.58, 0.14], [-0.4, 0.62, 0.08]) }], time: 0.62, turn: FRONT, best: 0 },
  cheer: { keys: [{ ...down, hip: [0, 0.5, 0], lean: 6, hands: [0.42, 0.5, 0.05] }, { ...down, hip: [0, 0.92, 0], lean: -4, head: [-10, 0, 0], hands: [0.6, 1.8, 0.08], feet: [0.22, 0.26, -0.08], toes: 35 }], time: 0.78, turn: FRONT, best: 1 },
  flex: { keys: [{ ...down, hands: [0.6, 1.2, 0.16] }, { ...down, hip: [0, 0.6, 0], head: [-4, 0, 4], hands: [0.55, 1.28, 0.18] }], time: 1.3, turn: FRONT, best: 1 },
  think: { keys: [{ ...down, head: [-4, -10, 8], hands: two([0.16, 1.06, 0.42], [-0.12, 0.72, 0.3]) }, { ...down, head: [-7, 8, 10], hands: two([0.16, 1.08, 0.42], [-0.12, 0.73, 0.3]) }], time: 3, turn: FRONT, best: 0 },
  point: { keys: [{ ...down, head: [4, 14, 4], hands: two([0.72, 1.02, 0.26], [-0.34, 0.66, 0.1]) }, { ...down, head: [2, 14, 6], hands: two([0.76, 1.05, 0.28], [-0.34, 0.66, 0.1]) }], time: 1.2, turn: FRONT, best: 1 },
  // Talking with you: his hands explain, one after the other.
  chat: { keys: [
    { ...down, hip: [0, 0.615, 0], head: [2, 4, 3], hands: two([0.46, 0.98, 0.32], [-0.36, 0.72, 0.18]) }, { ...down, head: [-3, 6, 5], hands: two([0.56, 1.08, 0.3], [-0.36, 0.7, 0.18]) },
    { ...down, hip: [0, 0.61, 0], head: [2, -4, -3], hands: two([0.38, 0.74, 0.2], [-0.44, 0.96, 0.32]) }, { ...down, head: [-2, -7, -4], hands: two([0.36, 0.7, 0.18], [-0.56, 1.1, 0.3]) },
  ], time: 5.2, turn: FRONT, best: 1 },
  // All ears: he leans in, with a hand behind one of them.
  listen: { keys: [
    { ...down, lean: 7, head: [0, -4, -11], hands: two([0.53, 1.56, 0.12], [-0.36, 0.66, 0.12]) }, { ...down, hip: [0, 0.608, 0], lean: 9, head: [3, -2, -13], hands: two([0.54, 1.55, 0.14], [-0.36, 0.65, 0.12]) },
  ], time: 3.4, turn: FRONT, best: 0 },
  sleep: { keys: [{ hip: [0, 0.24, 0], lean: 12, head: [20, 0, 12], hands: [0.26, 0.4, 0.3], feet: [0.24, 0.02, 0.46], toes: -40 }, { hip: [0, 0.24, 0], lean: 15, head: [24, 0, 13], hands: [0.26, 0.41, 0.31], feet: [0.24, 0.02, 0.46], toes: -40 }], time: 4, turn: 18, best: 0 },
  sit: { keys: [{ hip: [0, 0.24, 0], lean: 2, hands: [0.3, 0.34, 0.24], feet: [0.24, 0.02, 0.46], toes: -40 }, { hip: [0, 0.24, 0], lean: 4, head: [2, 0, 3], hands: [0.3, 0.33, 0.25], feet: [0.24, 0.02, 0.46], toes: -40 }], time: 3, turn: 18, best: 0 },
  eat: { keys: [{ ...down, head: [6, 0, 0], hands: [0.15, 0.94, 0.4] }, { ...down, head: [0, 0, 4], hands: [0.13, 1.1, 0.42] }], time: 0.9, turn: FRONT, best: 0 },

  // Legs
  squat: { keys: [{ ...down, feet: [0.2, 0, 0], hands: [0.24, 1.0, 0.44] }, { hip: [0, 0.32, -0.2], lean: 34, head: [-4, 0, 0], hands: [0.22, 0.86, 0.6], feet: [0.2, 0, 0] }], time: 2.4, turn: SIDE - 14, best: 1 },
  overheadSquat: { keys: [{ ...down, feet: [0.22, 0, 0], hands: [0.58, 1.62, 0.04] }, { hip: [0, 0.32, -0.1], lean: 14, hands: [0.58, 1.34, 0.06], feet: [0.24, 0, 0] }], time: 2.8, turn: FRONT, best: 1 },
  splitSquat: { keys: [{ hip: [0, 0.6, 0], hands: [0.34, 0.72, 0.12], feet: two([0.12, 0, 0.3], [-0.12, 0.05, -0.34]), toes: [0, 35] }, { hip: [0, 0.37, 0], lean: 5, hands: [0.34, 0.5, 0.12], feet: two([0.12, 0, 0.3], [-0.12, 0.07, -0.36]), toes: [0, 60] }], time: 2.4, turn: SIDE, best: 1 },
  pistol: { keys: [{ ...down, feet: two([0.08, 0, 0], [-0.12, 0.24, 0.38]), toes: [0, -20], hands: [0.22, 1.0, 0.42] }, { hip: [0, 0.32, -0.16], lean: 34, head: [-4, 0, 0], feet: two([0.08, 0, 0], [-0.12, 0.26, 0.5]), toes: [0, -25], hands: [0.22, 0.84, 0.58] }], time: 2.8, turn: SIDE, best: 1 },
  jumpSquat: { keys: [{ hip: [0, 0.34, -0.16], lean: 32, head: [-4, 0, 0], hands: [0.36, 0.42, -0.24], feet: [0.2, 0, 0] }, { hip: [0, 1.0, 0], lean: 0, head: [-6, 0, 0], hands: [0.58, 1.6, 0.12], feet: [0.17, 0.36, -0.02], toes: 45 }], time: 1.2, turn: SIDE - 14, best: 1 },
  calfRaise: { keys: [{ ...down }, { ...down, hip: [0, 0.72, 0.03], hands: [0.38, 0.74, 0.1], feet: [0.15, 0.07, 0.02], toes: 42 }], time: 1.8, turn: SIDE, best: 1 },
  wallSit: { keys: [{ hip: [0, 0.4, -0.16], hands: [0.22, 0.47, 0.18], feet: [0.17, 0, 0.26] }, { hip: [0, 0.395, -0.16], head: [3, 0, 0], hands: [0.22, 0.465, 0.18], feet: [0.17, 0, 0.26] }], time: 2.2, turn: SIDE + 8, props: ['wall'], best: 0 },
  gluteBridge: { keys: [{ ...LYING, hip: [0, 0.2, 0.05], hands: [0.34, 0.04, 0.02], feet: [0.17, 0, 0.44] }, { hip: [0, 0.44, 0.1], lean: -58, head: [-20, 0, 0], hands: [0.34, 0.04, 0.02], feet: [0.17, 0, 0.44] }], time: 2.2, turn: SIDE + 18, props: ['mat'], best: 1 },
  stepUp: { keys: [{ ...down, hip: [0, 0.62, -0.16], feet: two([0.14, 0.26, 0.24], [-0.14, 0, -0.18]), hands: two([0.36, 0.66, -0.16], [-0.36, 0.84, 0.14]) }, { ...down, hip: [0, 0.88, 0.2], feet: two([0.14, 0.26, 0.24], [-0.14, 0.42, 0.4]), hands: two([0.36, 1.08, 0.44], [-0.36, 0.86, 0.06]), toes: [0, 20] }], time: 1.8, turn: SIDE, props: ['box'], best: 0 },

  // Push
  pushup: { keys: [{ ...PLANK }, { ...PLANK, hip: [0, 0.27, -0.2], lean: 87, head: [-10, 0, 0], hands: [0.36, 0.03, 0.16] }], time: 1.9, turn: SIDE, props: ['mat'], best: 0 },
  inclinePushup: { keys: [{ hip: [0, 0.54, -0.22], lean: 48, hands: [0.26, 0.45, 0.42], feet: [0.12, 0.03, -0.62], toes: 45 }, { hip: [0, 0.48, -0.18], lean: 62, head: [-6, 0, 0], hands: [0.34, 0.45, 0.42], feet: [0.12, 0.03, -0.62], toes: 50 }], time: 1.9, turn: SIDE, props: ['box'], best: 0 },
  plank: { keys: [{ ...PLANK, hip: [0, 0.29, -0.2], lean: 80, hands: [0.2, 0.05, 0.4] }, { ...PLANK, hip: [0, 0.3, -0.2], lean: 80, hands: [0.2, 0.05, 0.4] }], time: 2.6, turn: SIDE, props: ['mat'], best: 0 },
  dip: { keys: [{ hip: [0, 0.5, 0.2], lean: -4, hands: [0.3, 0.46, -0.08], feet: [0.14, 0.02, 0.66], toes: -30 }, { hip: [0, 0.28, 0.24], lean: -2, hands: [0.3, 0.46, -0.08], feet: [0.14, 0.02, 0.66], toes: -30 }], time: 1.9, turn: SIDE, props: ['box'], best: 1 },
  press: { keys: [{ ...down, hands: [0.56, 1.1, 0.16] }, { ...down, head: [-4, 0, 0], hands: [0.6, 1.72, 0.08] }], time: 2, turn: FRONT, props: ['dumbbells'], best: 1 },
  bench: { keys: [{ ...LYING, hip: [0, 0.5, 0.12], hands: [0.5, 0.66, -0.26], feet: [0.28, 0, 0.4] }, { ...LYING, hip: [0, 0.5, 0.12], hands: [0.26, 1.06, -0.28], feet: [0.28, 0, 0.4] }], time: 2.2, turn: SIDE - 6, props: ['dumbbells', 'box'], best: 1 },
  punch: { keys: [{ ...down, hip: [0, 0.58, 0], yaw: 22, feet: two([0.16, 0, 0.2], [-0.16, 0, -0.16]), hands: two([0.14, 1.12, 0.32], [-0.06, 1.08, 0.72]) }, { ...down, hip: [0, 0.58, 0], yaw: -22, feet: two([0.16, 0, 0.2], [-0.16, 0, -0.16]), hands: two([0.06, 1.08, 0.72], [-0.14, 1.12, 0.32]) }], time: 0.8, turn: 40, best: 0 },

  // Pull
  hang: { keys: [{ ...HANG }, { ...HANG, hip: [0, 0.705, 0.03], feet: [0.12, 0.12, 0.02] }], time: 2.6, turn: FRONT, props: ['bar'], best: 0 },
  pullup: { keys: [{ ...HANG }, { ...HANG, hip: [0, 1.12, 0], head: [-10, 0, 0], feet: [0.12, 0.56, -0.12] }], time: 2.1, turn: FRONT, props: ['bar'], best: 1 },
  row: { keys: [{ hip: [0, 0.58, -0.12], lean: 58, head: [-8, 0, 0], hands: [0.26, 0.34, 0.3], feet: [0.16, 0, 0] }, { hip: [0, 0.58, -0.12], lean: 58, head: [-8, 0, 0], hands: [0.34, 0.66, 0.02], feet: [0.16, 0, 0] }], time: 1.9, turn: SIDE - 14, props: ['dumbbells'], best: 1 },
  curl: { keys: [{ ...down, hands: [0.36, 0.62, 0.14] }, { ...down, hands: [0.34, 1.1, 0.28] }], time: 1.9, turn: 34, props: ['dumbbells'], best: 1 },
  deadlift: { keys: [{ hip: [0, 0.54, -0.2], lean: 60, head: [-10, 0, 0], hands: [0.24, 0.24, 0.2], feet: [0.15, 0, 0] }, { ...down, hands: [0.32, 0.56, 0.16] }], time: 2.5, turn: SIDE - 10, props: ['dumbbells'], best: 0 },
  gobletSquat: { keys: [{ ...down, feet: [0.22, 0, 0], hands: [0.1, 0.9, 0.36] }, { hip: [0, 0.32, -0.14], lean: 20, hands: [0.1, 0.68, 0.36], feet: [0.24, 0, 0] }], time: 2.5, turn: SIDE - 24, props: ['oneDumbbell'], best: 1 },
  carry: { keys: [{ ...down, hands: two([0.42, 0.46, 0.05], [-0.42, 0.46, 0]), feet: two([0.13, 0.02, 0.2], [-0.13, 0.06, -0.22]), toes: [-14, 40] }, { ...down, hands: two([0.42, 0.46, 0], [-0.42, 0.46, 0.05]), feet: two([0.13, 0.06, -0.22], [-0.13, 0.02, 0.2]), toes: [40, -14] }], time: 1.2, turn: 48, props: ['dumbbells'], best: 0 },
  superman: { keys: [{ hip: [0, 0.24, -0.1], lean: 88, head: [2, 0, 0], hands: [0.2, 0.14, 0.76], feet: [0.12, 0.12, -0.66], toes: 120 }, { hip: [0, 0.25, -0.1], lean: 74, head: [-10, 0, 0], hands: [0.22, 0.5, 0.74], feet: [0.13, 0.34, -0.62], toes: 130 }], time: 2.2, turn: SIDE, props: ['mat'], best: 1 },

  // Core
  hollow: { keys: [{ hip: [0, 0.22, 0], lean: -66, head: [-30, 0, 0], hands: [0.2, 0.62, -0.76], feet: [0.1, 0.36, 0.52], toes: 10 }, { hip: [0, 0.22, 0], lean: -62, head: [-28, 0, 0], hands: [0.2, 0.68, -0.74], feet: [0.1, 0.4, 0.51], toes: 10 }], time: 2.4, turn: SIDE + 14, props: ['mat'], best: 0 },
  lsit: { keys: [{ hip: [0, 0.4, 0], lean: 4, hands: [0.3, 0.05, 0.02], feet: [0.1, 0.4, 0.56], toes: -20 }, { hip: [0, 0.42, 0], lean: 5, hands: [0.3, 0.05, 0.02], feet: [0.1, 0.45, 0.55], toes: -20 }], time: 2.4, turn: SIDE, best: 0 },
  situp: { keys: [{ ...LYING, hands: [0.24, 0.46, -0.6], feet: [0.17, 0, 0.44] }, { hip: [0, 0.22, 0], lean: 4, head: [4, 0, 0], hands: [0.26, 0.7, 0.4], feet: [0.17, 0, 0.44] }], time: 2.4, turn: SIDE + 14, props: ['mat'], best: 1 },
  deadBug: { keys: [{ ...LYING, hands: two([0.24, 0.72, -0.36], [-0.24, 0.3, -0.86]), feet: two([0.12, 0.12, 0.56], [-0.12, 0.5, 0.3]), toes: [0, -10] }, { ...LYING, hands: two([0.24, 0.3, -0.86], [-0.24, 0.72, -0.36]), feet: two([0.12, 0.5, 0.3], [-0.12, 0.12, 0.56]), toes: [-10, 0] }], time: 2.8, turn: SIDE + 14, props: ['mat'], best: 0 },
  mountainClimber: { keys: [{ ...PLANK, hip: [0, 0.38, -0.2], lean: 74, feet: two([0.12, 0.06, 0.02], [-0.12, 0.05, -0.76]) }, { ...PLANK, hip: [0, 0.38, -0.2], lean: 74, feet: two([0.12, 0.05, -0.76], [-0.12, 0.06, 0.02]) }], time: 0.8, turn: SIDE, props: ['mat'], best: 0 },
  sidePlank: { keys: [{ hip: [0, 0.38, 0], roll: -62, head: [0, 0, -14], hands: two([-0.24, 1.2, 0.06], [-0.6, 0.06, 0.12]), feet: two([0.56, 0.18, 0.02], [0.56, 0.05, 0]), toes: 0 }, { hip: [0, 0.4, 0], roll: -60, head: [0, 0, -14], hands: two([-0.24, 1.25, 0.06], [-0.6, 0.06, 0.12]), feet: two([0.56, 0.18, 0.02], [0.56, 0.05, 0]), toes: 0 }], time: 2.4, turn: 0, props: ['mat'], best: 0 },
  birdDog: { keys: [{ ...FOURS }, { ...FOURS, head: [-10, 0, 0], hands: two([0.24, 0.56, 0.68], [-0.22, 0.03, 0.18]), feet: two([0.14, 0.1, -0.62], [-0.12, 0.52, -0.78]), toes: [95, 80] }], time: 2.6, turn: SIDE, props: ['mat'], best: 1 },

  // Balance and mobility
  balance: { keys: [{ ...down, hands: [0.66, 1.08, 0.02], feet: two([0.04, 0, 0], [-0.1, 0.3, 0.12]), toes: [0, 30] }, { ...down, roll: 3, hands: [0.66, 1.04, 0.02], feet: two([0.04, 0, 0], [-0.1, 0.32, 0.14]), toes: [0, 30] }], time: 2.4, turn: FRONT, best: 0 },
  airplane: { keys: [{ ...down, hands: [0.4, 0.66, 0], feet: two([0.06, 0, 0], [-0.1, 0.02, -0.12]) }, { hip: [0, 0.62, -0.04], lean: 72, head: [-12, 0, 0], hands: [0.76, 0.84, 0.26], feet: two([0.06, 0, 0], [-0.1, 0.78, -0.62]), toes: [0, 90] }], time: 2.8, turn: 40, best: 1 },
  reach: { keys: [{ ...down }, { ...down, hip: [0, 0.66, 0], head: [-12, 0, 0], hands: [0.5, 1.84, 0.02], feet: [0.15, 0.04, 0.02], toes: 25 }], time: 2.6, turn: FRONT, best: 1 },
  fold: { keys: [{ ...down }, { hip: [0, 0.68, -0.2], lean: 122, head: [34, 0, 0], hands: [0.34, 0.1, 0.3], feet: [0.14, 0, -0.04] }], time: 3.4, turn: SIDE, best: 1 },
  seatedFold: { keys: [{ hip: [0, 0.22, -0.22], lean: 4, hands: [0.24, 0.46, 0.2], feet: [0.13, 0.1, 0.4], toes: -78 }, { hip: [0, 0.22, -0.22], lean: 56, head: [-6, 0, 0], hands: [0.2, 0.26, 0.38], feet: [0.13, 0.1, 0.4], toes: -78 }], time: 3.4, turn: SIDE, props: ['mat'], best: 1 },
  hipFlexor: { keys: [{ hip: [0, 0.42, -0.04], hands: two([0.24, 0.56, 0.3], [-0.38, 0.6, 0.02]), feet: two([0.14, 0, 0.32], [-0.14, 0.1, -0.44]), toes: [0, 95] }, { hip: [0, 0.38, 0.08], lean: -6, head: [-4, 0, 0], hands: two([0.24, 0.52, 0.36], [-0.62, 1.2, 0.1]), feet: two([0.14, 0, 0.32], [-0.14, 0.1, -0.44]), toes: [0, 95] }], time: 3.4, turn: SIDE, props: ['mat'], best: 1 },
  middleSplit: { keys: [{ hip: [0, 0.36, -0.06], lean: 24, head: [-8, 0, 0], hands: [0.16, 0.05, 0.34], feet: [0.46, 0.02, 0] }, { hip: [0, 0.2, -0.04], lean: 12, head: [-4, 0, 0], hands: [0.17, 0.05, 0.34], feet: [0.62, 0.04, 0] }], time: 3.6, turn: FRONT, best: 1 },
  bridge: { keys: [{ ...LYING, hip: [0, 0.2, 0.05], hands: [0.32, 0.05, -0.62], feet: [0.17, 0, 0.44] }, { hip: [0, 0.66, 0.1], lean: -112, head: [-64, 0, 0], hands: [0.3, 0.05, -0.62], feet: [0.17, 0, 0.44] }], time: 3.4, turn: SIDE, props: ['mat'], best: 1 },
  swing: { keys: [{ ...down, lean: -3, hands: two([0.52, 0.94, 0.04], [-0.42, 0.7, -0.06]), feet: two([0.08, 0, 0], [-0.13, 0.34, 0.42]), toes: [0, -24] }, { ...down, lean: 8, hands: two([0.52, 0.94, 0.04], [-0.42, 0.74, 0.18]), feet: two([0.08, 0, 0], [-0.13, 0.24, -0.44]), toes: [0, 60] }], time: 1.5, turn: SIDE - 8, best: 0 },
  deepSquat: { keys: [{ hip: [0, 0.3, -0.12], lean: 20, hands: [0.1, 0.62, 0.38], feet: [0.26, 0, 0.04] }, { hip: [0, 0.285, -0.12], lean: 18, hands: [0.1, 0.61, 0.38], feet: [0.26, 0, 0.04] }], time: 2.8, turn: SIDE - 24, best: 0 },
  cobra: { keys: [{ hip: [0, 0.22, -0.12], lean: 88, head: [0, 0, 0], hands: [0.32, 0.03, 0.2], feet: [0.12, 0.12, -0.66], toes: 120 }, { hip: [0, 0.23, -0.12], lean: 46, head: [-14, 0, 0], hands: [0.32, 0.03, 0.2], feet: [0.12, 0.12, -0.66], toes: 120 }], time: 3.4, turn: SIDE, props: ['mat'], best: 1 },
  downDog: { keys: [{ hip: [0, 0.82, -0.2], lean: 118, head: [30, 0, 0], hands: [0.34, 0.04, 0.72], feet: [0.14, 0.03, -0.52], toes: 20 }, { hip: [0, 0.86, -0.22], lean: 122, head: [34, 0, 0], hands: [0.34, 0.04, 0.72], feet: [0.14, 0, -0.52], toes: 5 }], time: 3, turn: SIDE, props: ['mat'], best: 0 },
  childPose: { keys: [{ hip: [0, 0.32, -0.36], lean: 92, head: [22, 0, 0], hands: [0.32, 0.05, 0.72], feet: [0.15, 0.1, -0.4], toes: 110 }, { hip: [0, 0.31, -0.38], lean: 94, head: [24, 0, 0], hands: [0.32, 0.05, 0.72], feet: [0.15, 0.1, -0.4], toes: 110 }], time: 3.6, turn: SIDE, props: ['mat'], best: 0 },
  catCow: { keys: [{ ...FOURS, hip: [0, 0.44, -0.24], lean: 78, head: [-18, 0, 0] }, { ...FOURS, hip: [0, 0.5, -0.24], lean: 92, head: [26, 0, 0] }], time: 3.2, turn: SIDE, props: ['mat'], best: 0 },

  // Yoga
  prayer: { keys: [{ ...down, hands: PALMS, feet: [0.1, 0, 0.02] }, { ...down, hip: [0, 0.63, 0], head: [-2, 0, 0], hands: PALMS, feet: [0.1, 0, 0.02] }], time: 4.4, turn: FRONT, best: 0 },
  sunSalutation: { keys: [
    { ...down, hands: PALMS, feet: [0.1, 0, 0] },
    { ...down, hip: [0, 0.64, 0.05], lean: -14, head: [-14, 0, 0], hands: [0.24, 1.92, -0.12], feet: [0.1, 0, 0] },
    { hip: [0, 0.68, -0.16], lean: 124, head: [34, 0, 0], hands: [0.3, 0.05, 0.26], feet: [0.1, 0, 0] },
    { ...LUNGE, feet: two([0.12, 0, 0.36], [-0.12, 0.08, -0.62]), toes: [0, 75] },
    { ...PLANK },
    { hip: [0, 0.23, -0.12], lean: 46, head: [-14, 0, 0], hands: [0.32, 0.03, 0.2], feet: [0.12, 0.12, -0.66], toes: 120 },
    { hip: [0, 0.82, -0.2], lean: 118, head: [30, 0, 0], hands: [0.34, 0.04, 0.72], feet: [0.14, 0.03, -0.52], toes: 20 },
    { ...LUNGE, feet: two([0.12, 0.08, -0.62], [-0.12, 0, 0.36]), toes: [75, 0] },
    { hip: [0, 0.68, -0.16], lean: 124, head: [34, 0, 0], hands: [0.3, 0.05, 0.26], feet: [0.1, 0, 0] },
    { ...down, hip: [0, 0.64, 0.05], lean: -14, head: [-14, 0, 0], hands: [0.24, 1.92, -0.12], feet: [0.1, 0, 0] },
  ], time: 26, turn: SIDE, props: ['mat'], best: 1 },
  chairPose: { keys: [{ hip: [0, 0.42, -0.16], lean: 26, head: [-8, 0, 0], hands: [0.26, 1.57, 0.47], feet: [0.12, 0, 0] }, { hip: [0, 0.4, -0.17], lean: 27, head: [-8, 0, 0], hands: [0.26, 1.55, 0.48], feet: [0.12, 0, 0] }], time: 3.6, turn: SIDE, best: 0 },
  tree: { keys: [{ ...down, hands: [0.12, 1.93, 0.05], feet: two([0.04, 0, 0], [-0.08, 0.3, 0.03]), toes: [0, 70], knees: [0, 85] }, { ...down, hip: [0, 0.625, 0], roll: 1.5, hands: [0.12, 1.92, 0.05], feet: two([0.04, 0, 0], [-0.08, 0.3, 0.03]), toes: [0, 70], knees: [0, 85] }], time: 4, turn: FRONT, best: 0 },
  warriorOne: { keys: [{ hip: [0, 0.46, 0.02], lean: -4, head: [-8, 0, 0], hands: [0.26, 1.78, 0.04], feet: two([0.12, 0, 0.44], [-0.14, 0, -0.5]) }, { hip: [0, 0.44, 0.03], lean: -4, head: [-8, 0, 0], hands: [0.26, 1.76, 0.05], feet: two([0.12, 0, 0.44], [-0.14, 0, -0.5]) }], time: 3.8, turn: SIDE - 6, props: ['mat'], best: 0 },
  warriorTwo: { keys: [{ hip: [0.2, 0.42, 0], head: [0, 62, 0], hands: two([0.98, 0.98, 0.02], [-0.58, 0.98, 0]), feet: two([0.5, 0, 0.04], [-0.52, 0, 0]), knees: [80, 10] }, { hip: [0.21, 0.4, 0], head: [0, 62, 0], hands: two([0.99, 0.96, 0.02], [-0.57, 0.96, 0]), feet: two([0.5, 0, 0.04], [-0.52, 0, 0]), knees: [80, 10] }], time: 3.8, turn: 8, best: 0 },
  triangle: { keys: [{ ...down, hip: [0, 0.54, 0], hands: [0.78, 1.0, 0], feet: [0.44, 0, 0] }, { hip: [-0.08, 0.54, 0], roll: 62, head: [0, 0, -6], hands: two([0.5, 0.2, 0.12], [0.3, 1.5, 0.02]), feet: [0.44, 0, 0] }], time: 5, turn: 6, best: 1 },
  butterfly: { keys: [{ hip: [0, 0.2, -0.1], lean: 4, hands: [0.14, 0.16, 0.36], feet: [0.05, 0.03, 0.34], toes: -10, knees: 62 }, { hip: [0, 0.2, -0.1], lean: 12, head: [4, 0, 0], hands: [0.14, 0.16, 0.36], feet: [0.05, 0.03, 0.34], toes: -10, knees: 62 }], time: 4, turn: 18, props: ['mat'], best: 0 },
  easySeat: { keys: [{ ...CROSSED, hands: [0.38, 0.32, 0.28] }, { ...CROSSED, hip: [0, 0.212, -0.06], head: [-2, 0, 0], hands: [0.38, 0.32, 0.28] }], time: 5, turn: 16, props: ['mat'], best: 0 },
  nostrils: { keys: [{ ...CROSSED, hands: two([0.38, 0.32, 0.28], [-0.13, 0.84, 0.42]) }, { ...CROSSED, hip: [0, 0.212, -0.06], hands: two([0.38, 0.32, 0.28], [-0.05, 0.85, 0.43]) }], time: 8, turn: 16, props: ['mat'], best: 0 },
  seatedTwist: { keys: [{ hip: [0, 0.22, -0.06], yaw: 10, hands: two([0.3, 0.5, 0.26], [-0.34, 0.08, -0.24]), feet: two([0.14, 0.08, 0.5], [0.16, 0, 0.2]), toes: [-78, 0] }, { hip: [0, 0.22, -0.06], yaw: -48, head: [0, -24, 0], hands: two([-0.1, 0.46, 0.3], [-0.34, 0.08, -0.34]), feet: two([0.14, 0.08, 0.5], [0.16, 0, 0.2]), toes: [-78, 0] }], time: 5, turn: 24, props: ['mat'], best: 1 },
  boat: { keys: [{ hip: [0, 0.24, -0.06], lean: -34, head: [14, 0, 0], hands: [0.24, 0.62, 0.36], feet: [0.1, 0.74, 0.5], toes: 0 }, { hip: [0, 0.24, -0.06], lean: -31, head: [13, 0, 0], hands: [0.24, 0.65, 0.36], feet: [0.1, 0.78, 0.49], toes: 0 }], time: 3.2, turn: SIDE - 8, props: ['mat'], best: 0 },
  legsUp: { keys: [{ ...LYING, hip: [0, 0.2, 0.12], hands: [0.5, 0.05, -0.1], feet: [0.1, 0.9, 0.24], toes: -80 }, { ...LYING, hip: [0, 0.205, 0.12], hands: [0.5, 0.05, -0.1], feet: [0.1, 0.9, 0.24], toes: -80 }], time: 5, turn: 116, props: ['wall'], best: 0 },
  corpse: { keys: [{ ...LYING, hip: [0, 0.2, 0.06], hands: [0.44, 0.05, 0], feet: [0.2, 0.08, 0.66], toes: -60 }, { ...LYING, hip: [0, 0.206, 0.06], hands: [0.44, 0.05, 0], feet: [0.2, 0.08, 0.66], toes: -60 }], time: 6, turn: SIDE - 12, props: ['mat'], best: 0 },


  // Upside down
  handstand: { keys: [{ hip: [0, 1.3, 0], lean: 180, head: [180, 0, 0], hands: [0.5, 0.06, -0.04], feet: two([0.12, 1.9, 0.05], [-0.12, 1.9, 0.02]), toes: 150 }, { hip: [0, 1.3, 0], lean: 178, head: [180, 0, 0], hands: [0.5, 0.06, -0.04], feet: two([0.12, 1.9, 0.12], [-0.12, 1.9, -0.04]), toes: 150 }], time: 2.4, turn: 196, best: 0 },
  wallHandstand: { keys: [{ hip: [0, 1.3, 0.12], lean: 176, head: [180, 0, 0], hands: [0.5, 0.06, -0.06], feet: [0.12, 1.86, 0.24], toes: 150 }, { hip: [0, 1.29, 0.12], lean: 176, head: [180, 0, 0], hands: [0.5, 0.06, -0.06], feet: [0.12, 1.85, 0.24], toes: 150 }], time: 2.6, turn: 232, props: ['wall'], best: 0 },

  // On the move
  run: { keys: [
    { hip: [0, 0.66, 0], lean: 12, hands: two([0.36, 0.84, -0.3], [-0.3, 1.0, 0.34]), feet: two([0.12, 0.2, 0.36], [-0.12, 0.24, -0.4]), toes: [-15, 75] },
    { hip: [0, 0.58, 0], lean: 12, hands: two([0.36, 0.8, 0], [-0.36, 0.8, 0]), feet: two([0.12, 0, 0.02], [-0.12, 0.3, -0.14]), toes: [0, 50] },
    { hip: [0, 0.66, 0], lean: 12, hands: two([0.3, 1.0, 0.34], [-0.36, 0.84, -0.3]), feet: two([0.12, 0.24, -0.4], [-0.12, 0.2, 0.36]), toes: [75, -15] },
    { hip: [0, 0.58, 0], lean: 12, hands: two([0.36, 0.8, 0], [-0.36, 0.8, 0]), feet: two([0.12, 0.3, -0.14], [-0.12, 0, 0.02]), toes: [50, 0] },
  ], time: 0.74, turn: SIDE - 6, flow: true, best: 0 },
  walk: { keys: [
    { hip: [0, 0.6, 0], lean: 3, hands: two([0.38, 0.72, -0.24], [-0.36, 0.8, 0.28]), feet: two([0.12, 0.03, 0.24], [-0.12, 0.07, -0.26]), toes: [-16, 42] },
    { hip: [0, 0.64, 0], lean: 3, hands: two([0.42, 0.66, 0.04], [-0.42, 0.66, 0.04]), feet: two([0.12, 0, 0], [-0.12, 0.13, -0.05]), toes: [0, 24] },
    { hip: [0, 0.6, 0], lean: 3, hands: two([0.36, 0.8, 0.28], [-0.38, 0.72, -0.24]), feet: two([0.12, 0.07, -0.26], [-0.12, 0.03, 0.24]), toes: [42, -16] },
    { hip: [0, 0.64, 0], lean: 3, hands: two([0.42, 0.66, 0.04], [-0.42, 0.66, 0.04]), feet: two([0.12, 0.13, -0.05], [-0.12, 0, 0]), toes: [24, 0] },
  ], time: 1.15, turn: SIDE - 12, flow: true, best: 0 },
  ride: { keys: ([[0.32, -0.13], [0.45, 0], [0.32, 0.13], [0.19, 0]] as const).map(([y, z]) => (
    { hip: [0, 0.84, -0.2] as const, lean: 24, head: [-6, 0, 0] as const, hands: [0.27, 0.98, 0.42] as const, feet: two([0.14, 0.64 - y, -z - 0.04], [-0.14, y, z - 0.04]) }
  )), time: 1.1, turn: SIDE - 14, props: ['bike'], flow: true, best: 0 },
  highKnees: { keys: [{ ...down, hip: [0, 0.66, 0], hands: two([0.34, 0.8, -0.18], [-0.3, 1.06, 0.34]), feet: two([0.12, 0.42, 0.24], [-0.12, 0.03, 0]), toes: [20, 20] }, { ...down, hip: [0, 0.66, 0], hands: two([0.3, 1.06, 0.34], [-0.34, 0.8, -0.18]), feet: two([0.12, 0.03, 0], [-0.12, 0.42, 0.24]), toes: [20, 20] }], time: 0.62, turn: 40, best: 0 },
  jumpingJack: { keys: [{ ...down, hands: [0.4, 0.6, 0], feet: [0.09, 0, 0] }, { ...down, hip: [0, 0.7, 0], hands: [0.62, 1.66, 0.02], feet: [0.4, 0.08, 0], toes: 20 }], time: 0.9, turn: 0, best: 1 },
  hop: { keys: [{ ...down, hip: [0, 0.55, 0], hands: [0.46, 0.7, 0.16] }, { ...down, hip: [0, 0.78, 0], head: [-3, 0, 0], hands: [0.48, 0.92, 0.14], feet: [0.12, 0.16, 0], toes: 38 }], time: 0.62, turn: 26, best: 1 },
  burpee: { keys: [{ ...down }, { hip: [0, 0.36, -0.1], lean: 58, head: [-10, 0, 0], hands: [0.26, 0.03, 0.42], feet: [0.18, 0.02, 0], toes: 30 }, { ...PLANK }, { hip: [0, 0.36, -0.1], lean: 58, head: [-10, 0, 0], hands: [0.26, 0.03, 0.42], feet: [0.18, 0.02, 0], toes: 30 }, { ...down, hip: [0, 0.98, 0], head: [-8, 0, 0], hands: [0.56, 2.04, 0.04], feet: [0.16, 0.36, 0], toes: 45 }], time: 3.4, turn: SIDE - 10, best: 2 },
  skate: { keys: [{ hip: [0, 0.7, -0.04], lean: 16, yaw: 20, hands: two([0.56, 1.06, 0.1], [-0.6, 0.98, 0.02]), feet: two([0.34, 0.17, 0], [-0.3, 0.17, 0]) }, { hip: [0, 0.62, -0.06], lean: 22, yaw: 20, hands: two([0.6, 0.98, 0.14], [-0.56, 1.06, 0]), feet: two([0.34, 0.17, 0], [-0.3, 0.17, 0]) }], time: 1.8, turn: 22, props: ['board'], best: 1 },
  ollie: { keys: [{ hip: [0, 0.56, -0.08], lean: 28, yaw: 20, hands: two([0.5, 0.72, 0.1], [-0.52, 0.72, 0]), feet: two([0.3, 0.17, 0], [-0.32, 0.17, 0]) }, { hip: [0, 1.06, 0], lean: 12, yaw: 20, head: [-4, 0, 0], hands: two([0.62, 1.66, 0.1], [-0.64, 1.56, 0]), feet: two([0.32, 0.66, 0], [-0.3, 0.58, 0]) }], time: 1.2, turn: 22, props: ['board'], best: 1 },
  spin: { keys: [{ ...down, feet: [0.2, 0, 0], hands: two([0.5, 1.0, 0.38], [-0.38, 0.68, 0.1]) }, { ...down, feet: [0.2, 0, 0], hands: two([0.56, 1.1, 0.34], [-0.38, 0.68, 0.1]) }], time: 1.5, turn: FRONT, props: ['sword'], spin: true, best: 0 },
  staff: { keys: [{ ...down, feet: [0.22, 0, 0], hands: two([0.14, 1.0, 0.5], [-0.34, 0.76, 0.24]) }, { ...down, hip: [0, 0.6, 0], yaw: 8, feet: [0.22, 0, 0], hands: two([0.24, 0.94, 0.5], [-0.34, 0.74, 0.24]) }], time: 1.6, turn: FRONT, props: ['staff'], spin: true, best: 0 },
  juggle: { keys: [{ ...down, head: [-6, 0, 0], hands: two([0.32, 0.92, 0.36], [-0.32, 0.78, 0.36]) }, { ...down, head: [-6, 0, 0], hands: two([0.32, 0.78, 0.36], [-0.32, 0.92, 0.36]) }], time: 0.9, turn: 0, props: ['balls'], best: 0 },
} satisfies Record<string, Move>;

export type MoveName = keyof typeof SINGLE | 'skateJuggle' | 'runJuggle' | 'balanceJuggle' | 'wallJuggle' | 'wallPunch' | 'kneesPunch' | 'squatPress' | 'lungeCurl' | 'balancePress' | 'balanceStaff' | 'warriorSword';

const CALM: readonly MoveName[] = ['chat', 'listen', 'prayer', 'sunSalutation', 'chairPose', 'tree', 'warriorOne', 'warriorTwo', 'triangle', 'butterfly', 'easySeat', 'nostrils', 'seatedTwist', 'boat', 'legsUp', 'corpse'];
/** Mo works with a determined face, and does yoga with a relaxed one. */
export const moodOf = (move: MoveName) => (CALM.includes(move) ? 'happy' : 'focus');

const pair = <T,>(value: T | readonly [T, T], mirror: (v: T) => T): readonly [T, T] =>
  (Array.isArray(value) && Array.isArray(value[0]) ? value as unknown as readonly [T, T] : [value as T, mirror(value as T)]);

export function flatten(key: Key): number[] {
  const flip = (v: V3): V3 => [-v[0], v[1], v[2]];
  const [lh, rh] = pair<V3>(key.hands, flip);
  const [lf, rf] = pair<V3>(key.feet, flip);
  const [lt, rt] = typeof key.toes === 'object' ? key.toes : [key.toes ?? 0, key.toes ?? 0];
  const [lk, rk] = typeof key.knees === 'object' ? key.knees : [key.knees ?? 0, key.knees ?? 0];
  return [...key.hip, key.lean ?? 0, key.roll ?? 0, key.yaw ?? 0, ...(key.head ?? [0, 0, 0]), ...lh, ...rh, ...lf, ...rf, lt, rt, lk, rk];
}

const POSES = new Map<Move, number[][]>();
export function posesOf(move: Move): number[][] {
  let poses = POSES.get(move);
  if (!poses) { poses = move.keys.map(flatten); POSES.set(move, poses); }
  return poses;
}

/** The pose at a moment of the loop. `t` counts rounds, so 2.5 is half way through the third one. */
export function poseAt(move: Move, t: number, out: number[] = []): number[] {
  const poses = posesOf(move);
  const at = (((t % 1) + 1) % 1) * poses.length;
  const i = Math.floor(at) % poses.length;
  const a = poses[i]!, b = poses[(i + 1) % poses.length]!;
  let k = at - i;
  // People slow down at the ends of a movement and pause there for a moment.
  if (!move.flow) k = Math.min(1, Math.max(0, (k - 0.08) / 0.84));
  if (!move.flow) k = k * k * (3 - 2 * k);
  for (let n = 0; n < POSE_SIZE; n++) out[n] = a[n]! + (b[n]! - a[n]!) * k;
  return out;
}

/**
 * Two moves at once: the legs and the body of one, the arms and what they hold of the other.
 * `legRounds` and `armRounds` say how often each repeats in one loop of `time` seconds.
 */
function mix(legs: Move, arms: Move, { time, steps, legRounds = 1, armRounds = 1, turn = legs.turn }: { time: number; steps: number; legRounds?: number; armRounds?: number; turn?: number }): Move {
  const BACK = 0.55; // From hip to shoulders.
  const keys = Array.from({ length: steps }, (_, i): Key => {
    const l = poseAt(legs, (i / steps) * legRounds), a = poseAt(arms, (i / steps) * armRounds);
    const lean = (l[3]! - a[3]!) * (Math.PI / 180), yaw = (l[5]! - a[5]!) * (Math.PI / 180);
    // The hands go where the shoulders went, so the arms keep their shape on another body.
    const hand = (at: number): V3 => {
      const x = a[at]! - a[0]!, z = a[at + 2]! - a[2]!;
      return [l[0]! + x * Math.cos(yaw) + z * Math.sin(yaw), a[at + 1]! + l[1]! - a[1]! - BACK * (1 - Math.cos(lean)), l[2]! + z * Math.cos(yaw) - x * Math.sin(yaw) + BACK * Math.sin(lean)];
    };
    return {
      hip: [l[0]!, l[1]!, l[2]!], lean: l[3]!, roll: l[4]!, yaw: l[5]!, head: [a[6]!, l[7]!, l[8]!], hands: two(hand(9), hand(12)),
      feet: two([l[15]!, l[16]!, l[17]!], [l[18]!, l[19]!, l[20]!]), toes: [l[21]!, l[22]!], knees: [l[23]!, l[24]!],
    };
  });
  return { keys, time, turn, best: 0, props: [...(legs.props ?? []), ...(arms.props ?? [])], ...(legs.flow && { flow: true }), ...(arms.spin && { spin: true }) };
}

export const MOVES: Record<MoveName, Move> = {
  ...SINGLE,
  skateJuggle: mix(SINGLE.skate, SINGLE.juggle, { time: 1.8, steps: 4, armRounds: 2 }),
  runJuggle: mix(SINGLE.run, SINGLE.juggle, { time: 0.9, steps: 4, turn: 34 }),
  balanceJuggle: mix(SINGLE.balance, SINGLE.juggle, { time: 1.8, steps: 4, armRounds: 2, turn: 0 }),
  wallJuggle: mix(SINGLE.wallSit, SINGLE.juggle, { time: 1.8, steps: 4, armRounds: 2, turn: 34 }),
  wallPunch: mix(SINGLE.wallSit, SINGLE.punch, { time: 1.6, steps: 4, armRounds: 2, turn: 44 }),
  kneesPunch: mix(SINGLE.highKnees, SINGLE.punch, { time: 0.8, steps: 2 }),
  squatPress: { ...mix(SINGLE.squat, SINGLE.press, { time: 2.4, steps: 2, turn: 34 }), best: 1 },
  lungeCurl: { ...mix(SINGLE.splitSquat, SINGLE.curl, { time: 2.4, steps: 2 }), best: 1 },
  balancePress: { ...mix(SINGLE.balance, SINGLE.press, { time: 2.4, steps: 2 }), best: 1 },
  balanceStaff: mix(SINGLE.balance, SINGLE.staff, { time: 1.6, steps: 2 }),
  warriorSword: mix(SINGLE.warriorTwo, SINGLE.spin, { time: 3, steps: 2 }),
};
