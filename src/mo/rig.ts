import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

import { poseAt, type Move } from './moves';

/** Mo's measures. Standing, his ears end at about 1.9. */
export const BODY = { torso: 0.42, shoulder: 0.2, hip: 0.125, arm: 0.56, leg: 0.52, sole: 0.1, neck: 0.35, head: 0.41, chest: 0.24, hand: 0.105 } as const;

export type Limb = { from: Vector3; mid: Vector3; to: Vector3 };
export type Joints = {
  hip: Vector3; chest: Vector3; head: Vector3;
  torsoTurn: Quaternion; headTurn: Quaternion;
  armL: Limb; armR: Limb; legL: Limb; legR: Limb;
  footTurnL: Quaternion; footTurnR: Quaternion;
};

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const rad = MathUtils.degToRad;

const newLimb = (): Limb => ({ from: new Vector3(), mid: new Vector3(), to: new Vector3() });
export const newJoints = (): Joints => ({
  hip: new Vector3(), chest: new Vector3(), head: new Vector3(), torsoTurn: new Quaternion(), headTurn: new Quaternion(),
  armL: newLimb(), armR: newLimb(), legL: newLimb(), legR: newLimb(), footTurnL: new Quaternion(), footTurnR: new Quaternion(),
});

const line = new Vector3(), side = new Vector3(), q = new Quaternion(), e = new Euler(), up = new Vector3();

/** Bends a limb so its middle joint points towards `pole`. A limb that is too short stretches a little. */
function bend(limb: Limb, length: number, pole: Vector3) {
  line.subVectors(limb.to, limb.from);
  const reach = Math.max(line.length(), 1e-4);
  line.divideScalar(reach);
  side.copy(pole).addScaledVector(line, -pole.dot(line));
  if (side.lengthSq() < 1e-4) side.set(0, 0, 1).addScaledVector(line, -line.z);
  side.normalize();
  const out = Math.sqrt(Math.max(0, (length / 2) ** 2 - (reach / 2) ** 2));
  limb.mid.lerpVectors(limb.from, limb.to, 0.5).addScaledVector(side, out);
}

/** Works out where every joint is for one pose. */
export function solve(p: readonly number[], j: Joints = newJoints()): Joints {
  j.hip.set(p[0]!, p[1]!, p[2]!);
  const lean = p[3]!;
  j.torsoTurn.setFromAxisAngle(Y, rad(p[5]!)).multiply(q.setFromAxisAngle(Z, rad(-p[4]!))).multiply(q.setFromAxisAngle(X, rad(lean)));
  up.set(0, 1, 0).applyQuaternion(j.torsoTurn);
  j.chest.copy(j.hip).addScaledVector(up, BODY.torso);

  // The neck keeps the head higher than the back when Mo is lying down, so his face stays visible.
  const over = Math.abs(lean) > 160;
  const ease = over ? 1 : 1 - 0.55 * Math.sin(rad(Math.min(90, Math.abs(lean))));
  q.setFromAxisAngle(Z, rad(-p[4]! * 0.75)).multiply(new Quaternion().setFromAxisAngle(X, rad(lean * ease)));
  up.set(0, 1, 0).applyQuaternion(q).applyAxisAngle(Y, rad(p[5]! * 0.4));
  j.head.copy(j.chest).addScaledVector(up, BODY.neck);
  e.set(rad(p[6]! + (over ? 0 : lean * 0.22)), rad(p[7]! + p[5]! * 0.3), rad(-p[8]! - p[4]! * 0.3), 'YXZ');
  j.headTurn.setFromEuler(e);

  const arm = (limb: Limb, s: number, at: number) => {
    limb.from.set(s * BODY.shoulder, -0.06, 0).applyQuaternion(j.torsoTurn).add(j.chest);
    limb.to.set(p[at]!, p[at + 1]!, p[at + 2]!);
    bend(limb, BODY.arm, up.set(s * 1, -0.35, -0.7).applyQuaternion(j.torsoTurn));
  };
  arm(j.armL, 1, 9);
  arm(j.armR, -1, 12);

  const leg = (limb: Limb, turn: Quaternion, s: number, at: number, toes: number, knee: number) => {
    limb.from.set(s * BODY.hip, -0.02, 0).applyQuaternion(j.torsoTurn).add(j.hip);
    turn.setFromAxisAngle(Y, rad(s * knee)).multiply(q.setFromAxisAngle(X, rad(toes)));
    limb.to.set(0, BODY.sole, 0).applyQuaternion(turn);
    limb.to.x += p[at]!; limb.to.y += p[at + 1]!; limb.to.z += p[at + 2]!;
    bend(limb, BODY.leg, up.set(s * 0.25, 0.6, 1).applyAxisAngle(Y, rad(s * knee)));
  };
  leg(j.legL, j.footTurnL, 1, 15, p[21]!, p[23]!);
  leg(j.legR, j.footTurnR, -1, 18, p[22]!, p[24]!);
  return j;
}

export type Frame = { x: number; y: number; width: number; height: number };

/** The room a move needs on screen, seen from the side Mo is turned to. */
export function frameOf(move: Move): Frame {
  let left = Infinity, right = -Infinity, top = 0.2, low = 0;
  const turn = rad(move.turn), cos = Math.cos(turn), sin = Math.sin(turn);
  const add = (v: Vector3, r: number) => {
    const x = v.x * cos + v.z * sin;
    left = Math.min(left, x - r); right = Math.max(right, x + r); top = Math.max(top, v.y + r); low = Math.min(low, v.y - r);
  };
  const joints = newJoints();
  for (let i = 0; i < 24; i++) {
    const j = solve(poseAt(move, i / 24), joints);
    add(j.head, BODY.head + 0.06);
    add(j.hip, BODY.chest); add(j.chest, BODY.chest);
    for (const limb of [j.armL, j.armR]) add(limb.to, BODY.hand);
    for (const limb of [j.legL, j.legR]) add(limb.to, 0.12);
  }
  if (move.props?.includes('bar')) { top = Math.max(top, 1.86); left = Math.min(left, -0.82); right = Math.max(right, 0.82); }
  if (move.props?.includes('sword')) { left = Math.min(left, -0.55); right = Math.max(right, 1.15); top = Math.max(top, 2.1); }
  if (move.props?.includes('staff')) { left = Math.min(left, -0.66); right = Math.max(right, 0.92); top = Math.max(top, 1.84); }
  // The near corner of the mat lies lower in the picture than his feet.
  if (move.props?.includes('mat')) low = Math.min(low, -0.2);
  if (move.props?.includes('dumbbells')) { left -= 0.12; right += 0.12; }
  if (move.props?.includes('board')) { left = Math.min(left, -0.72); right = Math.max(right, 0.72); }
  if (move.props?.includes('bike')) { left = Math.min(left, -0.86); right = Math.max(right, 0.86); low = Math.min(low, -0.04); }
  return { x: (left + right) / 2, y: (top + low) / 2 - 0.02, width: right - left + 0.12, height: top - low + 0.14 };
}
