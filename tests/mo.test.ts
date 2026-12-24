import { MOVES, posesOf, POSE_SIZE, type Move, type MoveName } from '@/mo/moves';
import { BODY, frameOf, newJoints, solve } from '@/mo/rig';
import { poseAt } from '@/mo/moves';

const names = Object.keys(MOVES) as MoveName[];

describe('Mo', () => {
  it.each(names)('%s stays on the floor and in one piece', (name) => {
    const move: Move = MOVES[name];
    for (const pose of posesOf(move)) { expect(pose).toHaveLength(POSE_SIZE); expect(pose.every(Number.isFinite)).toBe(true); }
    for (let i = 0; i < 30; i++) {
      const j = solve(poseAt(move, i / 30), newJoints());
      for (const at of [j.hip, j.chest, j.head, j.armL.mid, j.armR.mid, j.legL.mid, j.legR.mid, j.armL.to, j.armR.to, j.legL.to, j.legR.to]) expect([at.x, at.y, at.z].every(Number.isFinite)).toBe(true);
      expect(j.head.y).toBeGreaterThan(BODY.head * 0.8);
      for (const at of [j.armL.to, j.armR.to, j.legL.to, j.legR.to]) expect(at.y).toBeGreaterThan(-0.02);
      // Arms and legs may stretch like a cartoon, but not to double their length.
      for (const [limb, length] of [[j.armL, BODY.arm], [j.armR, BODY.arm], [j.legL, BODY.leg], [j.legR, BODY.leg]] as const) expect(limb.from.distanceTo(limb.to)).toBeLessThan(length * 1.75);
    }
    const f = frameOf(move);
    expect(f.width).toBeGreaterThan(0.5); expect(f.height).toBeGreaterThan(0.5); expect(f.width).toBeLessThan(3); expect(f.height).toBeLessThan(3);
    expect(move.best ?? 0).toBeLessThan(move.keys.length);
  });
});
