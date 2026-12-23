/**
 * The athlete is one stroke drawn over a small set of joints. The joints match
 * the ones the camera will track later, so the figure can show any exercise.
 *
 * A pose is a list of bone angles in degrees: 0 points right, 90 points up.
 * Units: a standing athlete is about 100 units tall.
 */
export type Pose = readonly [
  torso: number, head: number,
  armA: number, forearmA: number, armB: number, forearmB: number,
  thighA: number, shinA: number, footA: number,
  thighB: number, shinB: number, footB: number,
  prop: number,
];

export type Anchor = 'feet' | 'hands' | 'hip' | 'bar' | 'rail';
export type Prop = 'bar' | 'rail' | 'board' | 'sword' | 'staff' | 'wall' | 'box' | 'bench' | 'plate' | 'bells' | 'balls' | 'none';

export const BONES = { torso: 31, head: 13, arm: 15.5, forearm: 15.5, thigh: 23, shin: 23, foot: 6.5, sword: 40 };
export const HEAD_RADIUS = 7.2;
export const STROKE = 6.6;
export const BAR_HEIGHT = 108;
export const RAIL_HEIGHT = 53;
export const PLATE_RADIUS = 8;

const RAD = Math.PI / 180;

/** Blend two poses. `t` runs from 0 (first pose) to 1 (second pose). */
export function blend(a: Pose, b: Pose, t: number): number[] {
  'worklet';
  const out: number[] = [];
  for (let i = 0; i < a.length; i++) out.push(a[i]! + (b[i]! - a[i]!) * t);
  return out;
}

/** Turn bone angles into joint positions, standing on the ground or hanging from the bar. */
export function solve(pose: readonly number[], anchor: Anchor, shiftX: number, lift: number) {
  'worklet';
  const step = (from: number[], length: number, angle: number) => [
    from[0]! + Math.cos(angle * RAD) * length,
    from[1]! + Math.sin(angle * RAD) * length,
  ];
  const hip = [0, 0];
  const neck = step(hip, BONES.torso, pose[0]!);
  const head = step(neck, BONES.head, pose[1]!);
  const elbowA = step(neck, BONES.arm, pose[2]!);
  const wristA = step(elbowA, BONES.forearm, pose[3]!);
  const elbowB = step(neck, BONES.arm, pose[4]!);
  const wristB = step(elbowB, BONES.forearm, pose[5]!);
  const kneeA = step(hip, BONES.thigh, pose[6]!);
  const ankleA = step(kneeA, BONES.shin, pose[7]!);
  const toeA = step(ankleA, BONES.foot, pose[8]!);
  const kneeB = step(hip, BONES.thigh, pose[9]!);
  const ankleB = step(kneeB, BONES.shin, pose[10]!);
  const toeB = step(ankleB, BONES.foot, pose[11]!);
  const tip = step(wristB, BONES.sword, pose[12]!);

  const joints = [hip, neck, head, elbowA, wristA, elbowB, wristB, kneeA, ankleA, toeA, kneeB, ankleB, toeB, tip];
  let dx = shiftX;
  let dy = lift;
  if (anchor === 'bar' || anchor === 'rail') {
    dy += (anchor === 'bar' ? BAR_HEIGHT : RAIL_HEIGHT) - wristA[1]!;
    dx -= (wristA[0]! + wristB[0]!) / 2;
  } else {
    let low = Infinity;
    for (let i = 0; i < 13; i++) if (i !== 2 && joints[i]![1]! < low) low = joints[i]![1]!;
    dy += STROKE / 2 - low;
    dx -= anchor === 'feet' ? ankleB[0]! : anchor === 'hands' ? wristB[0]! : hip[0]!;
  }
  for (const joint of joints) {
    joint[0]! += dx;
    joint[1]! += dy;
  }
  return { hip, neck, head, elbowA, wristA, elbowB, wristB, kneeA, ankleA, toeA, kneeB, ankleB, toeB, tip };
}

/** A polyline with soft corners, so limbs bend like a drawn line instead of a stick. */
export function softLine(points: number[][], radius: number): string {
  'worklet';
  const f = (n: number) => Math.round(n * 100) / 100;
  let d = `M${f(points[0]![0]!)} ${f(-points[0]![1]!)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1] as [number, number];
    const [cx, cy] = points[i] as [number, number];
    const [nx, ny] = points[i + 1] as [number, number];
    const before = Math.hypot(px - cx, py - cy) || 1;
    const after = Math.hypot(nx - cx, ny - cy) || 1;
    const r = Math.min(radius, before / 2, after / 2);
    d += `L${f(cx + ((px - cx) / before) * r)} ${f(-(cy + ((py - cy) / before) * r))}`;
    d += `Q${f(cx)} ${f(-cy)} ${f(cx + ((nx - cx) / after) * r)} ${f(-(cy + ((ny - cy) / after) * r))}`;
  }
  const last = points[points.length - 1]!;
  return `${d}L${f(last[0]!)} ${f(-last[1]!)}`;
}

/** The whole body as one path string. */
export function bodyPath(j: ReturnType<typeof solve>): string {
  'worklet';
  const chest = [(j.hip[0]! + j.neck[0]! * 2) / 3, (j.hip[1]! + j.neck[1]! * 2) / 3];
  return (
    softLine([j.toeA, j.ankleA, j.kneeA, j.hip, j.neck], 9) +
    softLine([j.toeB, j.ankleB, j.kneeB, j.hip, j.neck], 9) +
    softLine([chest, j.neck, j.elbowA, j.wristA], 6) +
    softLine([chest, j.neck, j.elbowB, j.wristB], 6)
  );
}

/** Whatever the athlete holds or stands on, as one path. */
export function propPath(j: ReturnType<typeof solve>, prop: Prop, t: number): string {
  'worklet';
  const ring = (x: number, y: number, r: number) => `M${x - r} ${-y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
  const midX = (j.wristA[0]! + j.wristB[0]!) / 2;
  const midY = (j.wristA[1]! + j.wristB[1]!) / 2;
  if (prop === 'sword') return `M${j.wristB[0]} ${-j.wristB[1]!}L${j.tip[0]} ${-j.tip[1]!}`;
  if (prop === 'staff') return `M${j.wristB[0]! * 1.8 - j.tip[0]! * 0.8} ${-(j.wristB[1]! * 1.8 - j.tip[1]! * 0.8)}L${j.wristB[0]! * 0.2 + j.tip[0]! * 0.8} ${-(j.wristB[1]! * 0.2 + j.tip[1]! * 0.8)}`;
  if (prop === 'board') return `M${j.ankleA[0]! - 15} ${-j.ankleA[1]! + 4}Q${j.ankleA[0]! - 11} ${-j.ankleA[1]! + 7} ${j.ankleA[0]! - 7} ${-j.ankleA[1]! + 7}L${j.ankleB[0]! + 7} ${-j.ankleB[1]! + 7}Q${j.ankleB[0]! + 11} ${-j.ankleB[1]! + 7} ${j.ankleB[0]! + 15} ${-j.ankleB[1]! + 4}`;
  if (prop === 'plate') return ring(midX, midY, PLATE_RADIUS);
  if (prop === 'bells') return ring(j.wristA[0]!, j.wristA[1]! - 5, 5) + ring(j.wristB[0]!, j.wristB[1]! - 5, 5);
  if (prop === 'bench') return `M${j.neck[0]! - 16} ${-j.hip[1]! + 6}H${j.hip[0]! + 4}M${j.neck[0]!} ${-j.hip[1]! + 6}V0M${j.hip[0]! - 4} ${-j.hip[1]! + 6}V0${ring(midX, midY, PLATE_RADIUS)}`;
  if (prop === 'balls') return ring(j.wristA[0]!, j.wristA[1]! + 7 + 22 * t, 3) + ring(j.wristB[0]!, j.wristB[1]! + 29 - 22 * t, 3) + ring(-9 + 18 * t, 113 - 8 * Math.abs(t - 0.5), 3);
  if (prop === 'bar') return `M-34 ${-BAR_HEIGHT}H34`;
  if (prop === 'rail') return `M-16 ${-RAIL_HEIGHT}H20M20 ${-RAIL_HEIGHT}V0`;
  if (prop === 'wall') return 'M26 0V-116';
  if (prop === 'box') return 'M20 0V-26H52';
  return 'M0 0';
}
