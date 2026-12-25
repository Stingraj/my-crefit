import * as THREE from 'three';

import type { WearId } from '@/content/wardrobe';
import type { MouthShape } from '@/domain/mouth';

import { MOVES, poseAt, posesOf, type Move, type MoveName, type Prop } from './moves';
import { BODY, frameOf, newJoints, solve, type Frame, type Limb } from './rig';
import { ball, band, box, Hose, join, paint, pill, place, rod, skin, spot, stripe, type Surface, type V3 } from './shapes';
import { known, PIECES } from './wear';

/** Mo's colours. The fur is the app's orange. */
export const FUR = { orange: '#FF6B24', deep: '#E9500F', cream: '#FFF0DC', patch: '#FFDDB5', stripe: '#33170C', ink: '#1C1715', white: '#FFFFFF', nose: '#5A241A', mouth: '#7A1F1A', tongue: '#FF8E86', band: '#2E7DFF', bandLight: '#EAF2FF', sole: '#E8E2D8', steel: '#59606B', wood: '#D9A066', mat: '#8FC9B4', wall: '#D8CFC2' } as const;

export type Mood = 'happy' | 'joy' | 'sleepy' | 'asleep' | 'focus' | 'worried' | 'proud';

const FACES: Record<Mood, { eyes: number; lid: number; joy: boolean; mouth: number; curve: 1 | -1; brow: number; raise: number }> = {
  happy: { eyes: 1, lid: 0, joy: false, mouth: 0.55, curve: 1, brow: 0, raise: 0 },
  joy: { eyes: 0, lid: 0, joy: true, mouth: 1, curve: 1, brow: 0.1, raise: 0.03 },
  sleepy: { eyes: 1, lid: 0.78, joy: false, mouth: 0, curve: 1, brow: 0.2, raise: 0 },
  asleep: { eyes: 0, lid: 0, joy: false, mouth: 0, curve: 1, brow: 0.2, raise: 0 },
  focus: { eyes: 1, lid: 0.3, joy: false, mouth: 0, curve: 1, brow: -0.32, raise: -0.035 },
  worried: { eyes: 1, lid: 0, joy: false, mouth: 0, curve: -1, brow: 0.36, raise: 0.02 },
  proud: { eyes: 1, lid: 0.18, joy: false, mouth: 0.75, curve: 1, brow: -0.08, raise: 0.03 },
};

const HEAD_SIZE = 0.9;
const head: Surface = (d) => {
  const low = THREE.MathUtils.smoothstep(-d.y, -0.35, 0.75);
  const cheeks = 1 + 0.11 * low * (1 - Math.max(0, -d.y - 0.55) * 1.3);
  return new THREE.Vector3(d.x * 0.485 * cheeks, d.y * 0.4, d.z * 0.42);
};
const torso: Surface = (d) => {
  const wide = 1 - 0.2 * THREE.MathUtils.smoothstep(d.y, -0.2, 1);
  return new THREE.Vector3(d.x * 0.265 * wide, d.y * 0.35, d.z * 0.225 * wide);
};

function headParts(): THREE.BufferGeometry {
  const s = FUR.stripe, parts = [skin(head, FUR.orange, 56)];
  // Face: cream around the eyes and cheeks, like a real tiger.
  for (const x of [-1, 1]) {
    parts.push(
      spot(head, FUR.patch, [x * 0.37, 0.2, 0.9], 0.36, 0.44, { lift: 0.003, turn: x * -0.12 }),
      spot(head, FUR.cream, [x * 0.62, -0.5, 0.66], 0.42, 0.3, { lift: 0.002, turn: x * 0.25 }),
      stripe(head, s, [x * 1, 0.02, 0.36], 0.46, 0.12, x * (Math.PI / 2 + 0.12), { lift: 0.007, bend: 0.02 }),
      stripe(head, s, [x * 1, -0.32, 0.34], 0.4, 0.11, x * (Math.PI / 2 - 0.14), { lift: 0.007, bend: -0.02 }),
      stripe(head, s, [x * 1, 0.36, 0.1], 0.4, 0.11, x * (Math.PI / 2 + 0.3), { lift: 0.007 }),
      // Ears
      ball(FUR.orange, [x * 0.335, 0.335, -0.02], [0.15, 0.15, 0.075], [0, x * 0.25, x * -0.35]),
      ball(FUR.stripe, [x * 0.345, 0.35, -0.05], [0.138, 0.138, 0.06], [0, x * 0.25, x * -0.35]),
      ball(FUR.cream, [x * 0.325, 0.325, 0.035], [0.092, 0.092, 0.03], [0, x * 0.25, x * -0.35]),
      // Muzzle
      ball(FUR.cream, [x * 0.085, -0.135, 0.385], [0.13, 0.1, 0.1]),
    );
  }
  parts.push(
    ball(FUR.cream, [0, -0.215, 0.335], [0.12, 0.085, 0.1]),
    // Forehead
    stripe(head, s, [0, 0.96, 0.32], 0.4, 0.13, 0, { lift: 0.007 }),
    stripe(head, s, [-0.3, 0.94, 0.28], 0.32, 0.1, -0.3, { lift: 0.007 }), stripe(head, s, [0.3, 0.94, 0.28], 0.32, 0.1, 0.3, { lift: 0.007 }),
    // Back of the head
    ...[0.55, 0.1, -0.35].flatMap((y, i) => [-1, 1].map((x) => stripe(head, s, [x * 0.55, y, -0.8], 0.36 - i * 0.05, 0.085, x * (Math.PI / 2 + 0.15), { lift: 0.007 }))),
    // Nose
    place(paint(new THREE.SphereGeometry(1, 20, 14), FUR.nose), [0, -0.062, 0.468], [0.25, 0, 0], [0.062, 0.04, 0.036]),
  );
  return join(parts);
}

const headbandParts = () => join([
  band(head, FUR.band, 0.735, 0.2, 0.03, -0.04), band(head, FUR.bandLight, 0.735, 0.045, 0.036, -0.04),
  ball(FUR.band, [0, 0.32, -0.33], [0.06, 0.05, 0.05]),
]);

function torsoParts(): THREE.BufferGeometry {
  const parts = [skin(torso, FUR.orange, 40), spot(torso, FUR.cream, [0, 0.2, 1], 0.62, 0.8, { lift: 0.004 })];
  for (const x of [-1, 1]) for (const [i, y] of [0.42, 0.02].entries()) {
    parts.push(stripe(torso, FUR.stripe, [x * 1, y, 0.1 - i * 0.05], 0.7, 0.2, x * (Math.PI / 2 + 0.05), { lift: 0.006 }));
    parts.push(stripe(torso, FUR.stripe, [x * 0.5, y + 0.14, -0.9], 0.55, 0.17, x * (Math.PI / 2 + 0.1), { lift: 0.006 }));
  }
  // Shorts
  const shorts: Surface = (d) => torso(d).multiplyScalar(1.045);
  const under: Surface = (d) => shorts(new THREE.Vector3(d.x, Math.min(d.y, -0.34 + 0.02 * Math.sin(Math.atan2(d.x, d.z) * 2)), d.z).normalize());
  parts.push(skin(under, FUR.ink, 40), band(shorts, FUR.white, -0.36, 0.07, 0.006));
  return join(parts);
}

const handParts = (s: number) => join([
  ball(FUR.cream, [0, 0, 0], [0.098, 0.105, 0.09]), ball(FUR.cream, [s * -0.02, 0.03, 0.085], [0.04, 0.05, 0.045]),
  paint(place(new THREE.TorusGeometry(0.078, 0.026, 10, 24), [0, 0.085, 0], [Math.PI / 2, 0, 0]), FUR.bandLight),
]);

/** Shoe with its sole at the origin and the heel under the ankle. */
const shoeParts = () => join([
  ball(FUR.white, [0, 0.075, 0.05], [0.098, 0.075, 0.165]), ball(FUR.white, [0, 0.1, -0.015], [0.088, 0.085, 0.095]),
  ball(FUR.sole, [0, 0.03, 0.05], [0.108, 0.036, 0.178]), ball(FUR.band, [0, 0.112, 0.1], [0.066, 0.05, 0.06]),
  paint(place(new THREE.TorusGeometry(0.07, 0.024, 10, 24), [0, 0.165, -0.015], [Math.PI / 2, 0, 0]), FUR.white),
]);

const dumbbell = () => join([rod(FUR.steel, 0.024, 0.24, [0, 0, 0], [0, 0, Math.PI / 2]),
  ...[-1, 1].flatMap((x) => [rod(FUR.ink, 0.088, 0.06, [x * 0.125, 0, 0], [0, 0, Math.PI / 2]), rod(FUR.deep, 0.066, 0.05, [x * 0.172, 0, 0], [0, 0, Math.PI / 2])])]);

function propParts(prop: Prop): THREE.BufferGeometry | null {
  if (prop === 'bar') return join([rod(FUR.steel, 0.034, 1.56, [0, 1.74, 0], [0, 0, Math.PI / 2]), ball(FUR.ink, [0.78, 1.74, 0], 0.055), ball(FUR.ink, [-0.78, 1.74, 0], 0.055)]);
  if (prop === 'board') return join([
    pill(FUR.ink, 0.115, 0.7, [0, 0, 0], [0, 0, Math.PI / 2]).applyMatrix4(new THREE.Matrix4().makeScale(1, 0.18, 1)).translate(0, 0.14, 0),
    pill(FUR.band, 0.112, 0.7, [0, 0, 0], [0, 0, Math.PI / 2]).applyMatrix4(new THREE.Matrix4().makeScale(1, 0.16, 1)).translate(0, 0.122, 0),
    ...[-0.27, 0.27].flatMap((x) => [-0.08, 0.08].map((z) => rod(FUR.cream, 0.05, 0.05, [x, 0.052, z], [Math.PI / 2, 0, 0]))),
  ]);
  if (prop === 'bike') return join([
    ...[-0.52, 0.52].flatMap((z) => [
      paint(place(new THREE.TorusGeometry(0.3, 0.035, 12, 40), [0, 0.335, z], [0, Math.PI / 2, 0]), FUR.ink),
      paint(place(new THREE.TorusGeometry(0.262, 0.01, 8, 40), [0, 0.335, z], [0, Math.PI / 2, 0]), FUR.steel),
      ...[0, 1, 2, 3].map((i) => rod(FUR.steel, 0.006, 0.52, [0, 0.335, z], [(i * Math.PI) / 4 + 0.2, 0, 0])), rod(FUR.ink, 0.035, 0.12, [0, 0.335, z], [0, 0, Math.PI / 2]),
    ]),
    // The frame, tube by tube, as [height, depth] of both ends.
    ...([[0.335, -0.52, 0.32, 0], [0.32, 0, 0.7, -0.2], [0.335, -0.52, 0.64, -0.17], [0.64, -0.17, 0.74, 0.34], [0.32, 0, 0.66, 0.36], [0.335, 0.52, 0.94, 0.3]] as const)
      .map(([y1, z1, y2, z2]) => rod(FUR.band, 0.026, Math.hypot(y2 - y1, z2 - z1), [0, (y1 + y2) / 2, (z1 + z2) / 2], [Math.atan2(z2 - z1, y2 - y1), 0, 0])),
    rod(FUR.ink, 0.085, 0.03, [0.03, 0.32, 0], [0, 0, Math.PI / 2]), pill(FUR.ink, 0.05, 0.16, [0, 0.7, -0.21], [Math.PI / 2, 0, 0]),
    rod(FUR.ink, 0.022, 0.6, [0, 0.95, 0.38], [0, 0, Math.PI / 2]), rod(FUR.ink, 0.022, 0.1, [0, 0.945, 0.34], [Math.PI / 2, 0, 0]),
  ]);
  if (prop === 'sword') return join([rod(FUR.wood, 0.024, 0.86, [0, 0.5, 0]), rod(FUR.ink, 0.032, 0.22, [0, -0.02, 0]), rod(FUR.deep, 0.075, 0.025, [0, 0.1, 0]), ball(FUR.wood, [0, 0.93, 0], 0.024)]);
  if (prop === 'staff') return join([rod(FUR.wood, 0.026, 1.5, [0, 0, 0]), ...[-1, 1].map((y) => rod(FUR.ink, 0.034, 0.16, [0, y * 0.68, 0]))]);
  return null;
}
/** Boxes, walls and mats stand somewhere else for each move. */
const BLOCKS = { box: FUR.wood, wall: FUR.wall, mat: FUR.mat } as const;
const SEAT_WALL = { size: [1.2, 1.9, 0.06], at: [0, 0.95, -0.46] } as const;
const PLACES: Partial<Record<MoveName, { size: V3; at: V3 }>> = {
  wallSit: SEAT_WALL, wallJuggle: SEAT_WALL, wallPunch: SEAT_WALL, wallHandstand: { size: [1.2, 2.15, 0.06], at: [0, 1.07, 0.42] }, sidePlank: { size: [1.9, 0.03, 0.9], at: [0, -0.016, 0] },
  inclinePushup: { size: [0.9, 0.4, 0.36], at: [0, 0.2, 0.54] }, dip: { size: [0.9, 0.4, 0.4], at: [0, 0.2, -0.22] }, stepUp: { size: [0.8, 0.24, 0.5], at: [0, 0.12, 0.34] },
  bench: { size: [0.44, 0.28, 1.06], at: [0, 0.14, -0.2] }, legsUp: { size: [1.2, 1.3, 0.06], at: [0, 0.65, 0.44] },
};

function disc(color: string, r: number): THREE.Mesh {
  return new THREE.Mesh(paint(new THREE.CircleGeometry(r, 36), color), new THREE.MeshBasicMaterial({ vertexColors: true }));
}

/** Whether something can hang on his back during a move: he stays upright, doesn't sit, and carries nothing else. */
const backIsFree = new Map<MoveName, boolean>();
function freeBack(name: MoveName): boolean {
  let free = backIsFree.get(name);
  if (free === undefined) {
    const move: Move = MOVES[name];
    free = !move.props?.length && posesOf(move).every((p) => p[1]! > 0.42 && Math.abs(p[3]!) < 40 && Math.abs(p[4]!) < 40);
    backIsFree.set(name, free);
  }
  return free;
}

class Face {
  readonly group = new THREE.Group();
  private readonly eyes: { open: THREE.Group; pupil: THREE.Group; lid: THREE.Mesh; joy: THREE.Mesh; shut: THREE.Mesh; brow: THREE.Mesh; side: number }[] = [];
  private readonly smile: THREE.Mesh;
  private readonly open: THREE.Group;
  private blink = 0;
  private nextBlink = 1.4;
  private now = { ...FACES.happy };
  mood: Mood = 'happy';
  talking = false;
  /** The shape of the sound he is saying right now, when it is known. */
  mouth: MouthShape | null = null;
  private shown = { open: 0, wide: 1 };

  constructor(material: THREE.Material) {
    const arc = (r: number, thick: number, angle: number, color: string) => {
      const g = paint(new THREE.TorusGeometry(r, thick, 8, 24, angle), color);
      g.rotateZ(Math.PI / 2 - angle / 2);
      return g;
    };
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      const d = new THREE.Vector3(s * 0.36, 0.06, 0.93).normalize();
      eye.position.copy(head(d)).addScaledVector(d, -0.012);
      eye.rotation.set(-0.06, s * 0.3, 0);
      eye.scale.setScalar(1.12);
      const open = new THREE.Group();
      open.add(new THREE.Mesh(ball(FUR.white, [0, 0, 0], [0.105, 0.125, 0.045], undefined, 32), material));
      const pupil = new THREE.Group();
      pupil.add(new THREE.Mesh(ball(FUR.ink, [0, 0, 0.022], [0.068, 0.088, 0.032], undefined, 28), material));
      for (const [r, x, y] of [[0.026, 0.02, 0.036], [0.012, -0.024, -0.028]] as const) { const shine = disc(FUR.white, r); shine.position.set(x, y, 0.0565); pupil.add(shine); }
      open.add(pupil);
      // The lid is half a shell around the eye that turns down over it.
      const shell = paint(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), FUR.deep);
      const lid = new THREE.Mesh(shell, material);
      const lidFrame = new THREE.Group();
      lidFrame.scale.set(0.112, 0.133, 0.062);
      lidFrame.add(lid);
      open.add(lidFrame);
      const joy = new THREE.Mesh(arc(0.078, 0.02, 2.5, FUR.ink), material);
      joy.position.set(0, -0.03, 0.045);
      const shut = new THREE.Mesh(arc(0.085, 0.016, 2.1, FUR.ink), material);
      shut.rotation.z = Math.PI; shut.position.set(0, 0.03, 0.045);
      const brow = new THREE.Mesh(pill(FUR.stripe, 0.019, 0.085, [0, 0, 0], [0, 0, Math.PI / 2]), material);
      eye.add(open, joy, shut, brow);
      this.group.add(eye);
      this.eyes.push({ open, pupil, lid, joy, shut, brow, side: s });
    }
    this.smile = new THREE.Mesh(join([
      ...[-1, 1].map((s) => arc(0.052, 0.0125, 2.5, FUR.nose).rotateZ(Math.PI).translate(s * 0.05, 0.02, 0)),
    ]), material);
    this.smile.position.set(0, -0.137, 0.483);
    this.open = new THREE.Group();
    const half = new THREE.Shape(); half.absellipse(0, 0, 0.092, 0.115, Math.PI, Math.PI * 2, false, 0);
    const inside = new THREE.Mesh(paint(new THREE.ShapeGeometry(half, 24), FUR.mouth), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const tongue = disc(FUR.tongue, 0.05); tongue.scale.set(1, 0.62, 1); tongue.position.set(0, -0.082, 0.002);
    const fangs = new THREE.Mesh(join([-1, 1].map((x) => paint(place(new THREE.ConeGeometry(0.0125, 0.032, 10), [x * 0.052, -0.014, 0.004], [Math.PI, 0, 0]), FUR.white))), material);
    this.open.add(inside, tongue, fangs);
    this.open.position.set(0, -0.153, 0.492);
    this.open.rotation.x = 0.16;
    this.group.add(this.smile, this.open);
  }

  /** Returns true while the eyes may move, so a wink never fights the look. */
  update(dt: number, time: number, look: THREE.Vector2, still: boolean) {
    const want = FACES[this.mood];
    const k = still ? 1 : 1 - Math.exp(-dt * 14);
    for (const key of ['eyes', 'lid', 'mouth', 'brow', 'raise'] as const) this.now[key] += (want[key] - this.now[key]) * k;
    if (!still) {
      this.nextBlink -= dt;
      if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = this.mood === 'sleepy' ? 1.6 : 2.2 + ((time * 7.3) % 2.6); }
      this.blink = Math.max(0, this.blink - dt * (this.mood === 'sleepy' ? 1.6 : 7));
    } else this.blink = 0;
    const shut = Math.sin(Math.PI * this.blink) * (this.blink > 0 ? 1 : 0);
    const open = want.eyes === 0 ? 0 : Math.max(0, 1 - shut);
    for (const eye of this.eyes) {
      eye.open.visible = open > 0.14;
      eye.open.scale.y = Math.max(0.14, open);
      eye.joy.visible = want.joy;
      eye.shut.visible = !want.joy && open <= 0.14;
      eye.pupil.position.set(look.x * 0.028, look.y * 0.026, 0);
      eye.lid.rotation.x = -Math.PI / 2 + this.now.lid * Math.PI * 0.62;
      eye.lid.visible = this.now.lid > 0.03;
      eye.brow.position.set(eye.side * 0.006, 0.172 + this.now.raise, 0.012);
      eye.brow.rotation.z = eye.side * -this.now.brow;
    }
    const talk = this.talking && !still ? 0.25 + 0.75 * Math.abs(Math.sin(time * 11) * Math.sin(time * 6.1 + 1)) : 0;
    // While the sound is known it alone moves the mouth, so the lips really close on an "m".
    const said = still ? null : this.mouth;
    const mouth = said ? said.open : Math.max(this.now.mouth, talk), wide = said ? said.wide : 1;
    const quick = still ? 1 : 1 - Math.exp(-dt * (said || this.shown.open !== mouth ? 38 : 14));
    this.shown.open += (mouth - this.shown.open) * quick; this.shown.wide += (wide - this.shown.wide) * quick;
    const { open: gape, wide: width } = this.shown;
    this.open.visible = gape > 0.08;
    this.open.scale.set((0.75 + 0.25 * gape) * width, Math.max(0.05, gape), 1);
    this.smile.visible = true;
    const down = want.curve < 0 && !this.open.visible;
    this.smile.rotation.x = down ? Math.PI : 0;
    this.smile.position.y = down ? -0.165 : -0.137;
    // Round lips pull the corners of the mouth in, and a wide "ee" pulls them out.
    this.smile.scale.x = said ? 0.9 + 0.1 * width : 1;
  }
}

/** Rounds off the end of a limb. */
const round = (t: number, speed: number) => Math.sqrt(1 - (1 - Math.min(1, t * speed)) ** 2);

/** Everything that is drawn. It knows nothing about the phone or the browser. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(22, 1, 0.1, 60);
  readonly actor = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly torso: THREE.Mesh;
  private readonly hands: THREE.Mesh[];
  private readonly shoes: THREE.Mesh[];
  private readonly hoses: { armL: Hose; armR: Hose; legL: Hose; legR: Hose; tail: Hose };
  private readonly ribbons: Hose[];
  private readonly headband: THREE.Mesh[];
  /** What he has on, and everything he had on before, ready to be put on again. */
  private readonly worn = new Map<WearId, THREE.Mesh[]>();
  private wears: WearId[] = [];
  private tall = 0;
  private readonly face: Face;
  private readonly shadow: THREE.Mesh;
  private readonly props = new Map<string, THREE.Object3D>();
  private readonly material = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 26, specular: '#2A2220' });
  private readonly joints = newJoints();
  private pose: number[] = [];
  private fromPose: number[] | null = null;
  private mix = 1;
  private name: MoveName;
  private act: { name: MoveName; until: number } | null = null;
  private started = 0;
  private time = 0;
  private frame: Frame;
  private turn = 0;
  private facing = 0;
  private drag = 0;
  private dragSpeed = 0;
  private held = false;
  private squash = 0;
  private squashSpeed = 0;
  private readonly look = new THREE.Vector2();
  private readonly lookAt = new THREE.Vector2();
  private aspect = 1;
  private mood: Mood = 'happy';
  private watched = -9;
  private attentive = false;
  private readMouth: (() => MouthShape | null) | null = null;
  /** Shows his head and shoulders only. */
  bust = false;
  /** Close enough to see his mouth, with room for his hands. */
  near = false;
  /** Shows one unmoving pose, for "reduce motion" and pictures. */
  still = false;
  /** Set by whoever draws him. Without motion, he is only drawn again when something changed. */
  changed: () => void = () => {};

  constructor(name: MoveName = 'idle') {
    this.name = name;
    const m = this.material;
    const mesh = (g: THREE.BufferGeometry) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; return x; };
    this.torso = mesh(torsoParts());
    this.face = new Face(m);
    const headband = mesh(headbandParts());
    this.headGroup.add(mesh(headParts()), headband, this.face.group);
    this.headGroup.scale.setScalar(HEAD_SIZE);
    this.hands = [mesh(handParts(1)), mesh(handParts(-1))];
    this.shoes = [mesh(shoeParts()), mesh(shoeParts())];
    const arm = () => new Hose(30, (t) => (0.088 - 0.014 * t) * round(t, 7), (t) => ((t > 0.3 && t < 0.42) || (t > 0.56 && t < 0.66) ? FUR.stripe : FUR.orange));
    const leg = () => new Hose(30, (t) => (t < 0.45 ? (0.134 - 0.02 * t) * round(t, 5) : 0.088), (t) => (t < 0.45 ? FUR.ink : t > 0.62 && t < 0.72 ? FUR.stripe : t > 0.86 ? FUR.white : FUR.orange));
    this.hoses = { armL: arm(), armR: arm(), legL: leg(), legR: leg(), tail: new Hose(34, (t) => 0.058 * round(1 - t, 9), (t) => (t > 0.88 || (t > 0.66 && t < 0.76) || (t > 0.44 && t < 0.54) || (t > 0.22 && t < 0.3) ? FUR.stripe : FUR.orange)) };
    this.ribbons = [0, 1].map(() => new Hose(8, (t) => 0.034 - 0.012 * t, () => FUR.band));
    const ribbons = this.ribbons.map((h) => mesh(h.geometry));
    this.headband = [headband, ...ribbons];
    this.body.add(this.torso, this.headGroup, ...this.hands, ...this.shoes, ...Object.values(this.hoses).map((h) => mesh(h.geometry)), ...ribbons);

    const blob = new THREE.CircleGeometry(1, 40);
    const alpha = new Float32Array(blob.getAttribute('position').count * 4);
    for (let i = 0; i < alpha.length / 4; i++) alpha.set([0.08, 0.05, 0.03, i === 0 ? 0.36 : 0], i * 4);
    blob.setAttribute('color', new THREE.BufferAttribute(alpha, 4));
    this.shadow = new THREE.Mesh(blob, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.actor.add(this.body, this.shadow);
    this.scene.add(this.actor);

    const key = new THREE.DirectionalLight('#FFF6EA', 2.1); key.position.set(-2.2, 4, 4.5);
    const rim = new THREE.DirectionalLight('#FFE0C8', 1.1); rim.position.set(3, 2.2, -3);
    this.scene.add(new THREE.HemisphereLight('#FFFFFF', '#E9C9B0', 2.0), key, rim);

    this.frame = frameOf(MOVES[name]);
    this.turn = THREE.MathUtils.degToRad(MOVES[name].turn);
    this.showProps(name);
    poseAt(MOVES[name], 0, this.pose);
  }

  setMove(name: MoveName) {
    if (name === this.name) return;
    this.name = name;
    this.act = null;
    this.begin(name);
    this.changed();
  }

  setMood(mood: Mood) { this.mood = mood; this.changed(); }
  setTalking(talking: boolean) { this.face.talking = talking; }
  /** Where to read the shape of the sound he is saying. It gives null when he is silent, or when nobody knows the sounds. */
  setMouth(read: (() => MouthShape | null) | null) { this.readMouth = read; }
  /** Looks at you the whole time, as someone who listens. */
  lookAtYou(on: boolean) { this.attentive = on; }
  setView(bust: boolean, still: boolean, near = false) { this.bust = bust; this.still = still; this.near = near; this.changed(); }

  /** Dresses him. Ids this version doesn't know are left out. */
  setWears(ids: readonly string[]) {
    const next = known(ids);
    if (next.join() === this.wears.join()) return;
    this.wears = next;
    for (const id of next) {
      if (this.worn.has(id)) continue;
      const piece = PIECES[id];
      const holders = piece.holder === 'head' ? [this.headGroup] : piece.holder === 'torso' ? [this.torso] : this.hands;
      const geometry = piece.make(head, torso);
      if (piece.sways !== undefined) geometry.translate(0, -piece.sways, 0);
      this.worn.set(id, holders.map((holder) => {
        const mesh = new THREE.Mesh(geometry, this.material);
        mesh.frustumCulled = false;
        mesh.position.y = piece.sways ?? 0;
        holder.add(mesh);
        return mesh;
      }));
    }
    for (const part of this.headband) part.visible = !next.some((id) => PIECES[id].overBand);
    this.tall = Math.max(0, ...next.map((id) => PIECES[id].tall ?? 0));
    this.showWears(this.act?.name ?? this.name);
    this.changed();
  }

  private showWears(name: MoveName) {
    for (const [id, meshes] of this.worn) for (const mesh of meshes) mesh.visible = this.wears.includes(id) && (!PIECES[id].onBack || freeBack(name));
  }

  /** Do something once, then go back to the current move. */
  perform(name: MoveName, seconds: number) {
    if (this.still) return;
    this.act = { name, until: this.time + seconds };
    this.begin(name);
  }

  /** A tap: a little squeeze, and a jump or a wave when he is standing around. */
  poke() {
    this.squashSpeed = -3.2;
    const calm: MoveName[] = ['idle', 'wave', 'think', 'point', 'flex', 'cheer'];
    if (calm.includes(this.name) && !this.act) this.perform((['cheer', 'wave', 'flex'] as const)[Math.floor(this.time * 10) % 3]!, 1.6);
  }

  /** Where the finger or pointer is, from -1 to 1. */
  watch(x: number, y: number) { this.watched = this.time; this.lookAt.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1)); }
  /** Turns him by this many degrees and leaves him there, for example to show his back. */
  setFacing(degrees: number) { if (degrees === this.facing) return; this.facing = degrees; this.changed(); }
  spinBy(radians: number) { this.held = true; this.drag += radians; this.dragSpeed = radians * 60; this.changed(); }
  release() { this.held = false; this.changed(); }

  setSize(width: number, height: number) {
    this.aspect = width / Math.max(1, height);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  private begin(name: MoveName) {
    this.fromPose = [...this.pose];
    this.mix = 0;
    this.started = this.time;
    this.showProps(name);
    this.showWears(name);
  }

  private showProps(name: MoveName) {
    for (const object of this.props.values()) object.visible = false;
    for (const prop of (MOVES[name] as Move).props ?? []) {
      const block = prop in BLOCKS ? prop as keyof typeof BLOCKS : null;
      const key = block && PLACES[name] ? `${prop}-${name}` : prop;
      let object = this.props.get(key);
      if (!object) {
        const add = (g: THREE.BufferGeometry) => new THREE.Mesh(g, this.material);
        if (prop === 'dumbbells') { object = new THREE.Group(); object.add(add(dumbbell()), add(dumbbell())); }
        else if (prop === 'oneDumbbell') object = add(dumbbell().rotateZ(Math.PI / 2));
        else if (prop === 'balls') { object = new THREE.Group(); object.add(...[FUR.mat, FUR.white, FUR.wood].map((color) => add(ball(color, [0, 0, 0], 0.07)))); }
        else if (block) { const b = PLACES[name] ?? { size: [0.95, 0.03, 2] as const, at: [0, -0.016, 0] as const }; object = add(box(BLOCKS[block], b.size, b.at)); }
        else object = add(propParts(prop)!);
        object.traverse((o) => { o.frustumCulled = false; });
        this.props.set(key, object);
        this.body.add(object);
      }
      object.visible = true;
    }
  }

  update(dt: number) {
    dt = Math.min(dt, 0.06);
    this.time += dt;
    const { time, still } = this;
    if (this.act && time > this.act.until) { this.act = null; this.begin(this.name); }
    const name = this.act?.name ?? this.name;
    const move: Move = MOVES[name];

    // Pose: the move itself, blended in from whatever he was doing.
    const target = poseAt(move, still ? (move.best ?? 0) / move.keys.length : (time - this.started) / move.time);
    this.mix = still ? 1 : Math.min(1, this.mix + dt / 0.28);
    const k = this.mix * this.mix * (3 - 2 * this.mix);
    for (let i = 0; i < target.length; i++) this.pose[i] = this.fromPose && k < 1 ? this.fromPose[i]! + (target[i]! - this.fromPose[i]!) * k : target[i]!;
    const j = solve(this.pose, this.joints);

    // Looking around: the eyes go first and the head follows.
    const ease = still ? 1 : 1 - Math.exp(-dt * 7);
    if (!still && time - this.watched > 1.8) { if (this.attentive) this.lookAt.set(0, 0); else this.glance(name); }
    this.look.lerp(this.lookAt, ease);
    this.torso.position.copy(j.hip).lerp(j.chest, 0.52);
    this.torso.quaternion.copy(j.torsoTurn);
    this.headGroup.position.copy(j.head);
    const free = Math.abs(this.pose[3]!) < 40 ? 1 : 0.3;
    this.headGroup.quaternion.setFromEuler(new THREE.Euler(-this.look.y * 0.22 * free, this.look.x * 0.42 * free, 0, 'YXZ')).multiply(j.headTurn);
    this.face.mood = name === 'sleep' || name === 'corpse' ? 'asleep' : this.act && !still ? 'joy' : this.mood;
    this.face.mouth = this.readMouth?.() ?? null;
    this.face.update(dt, time, this.look, still);

    this.limb(this.hoses.armL, j.armL); this.limb(this.hoses.armR, j.armR);
    this.limb(this.hoses.legL, j.legL, 0.35); this.limb(this.hoses.legR, j.legR, 0.35);
    for (const [i, limb] of [j.armL, j.armR].entries()) {
      const hand = this.hands[i]!;
      hand.position.copy(limb.to);
      hand.quaternion.setFromUnitVectors(UP, V.subVectors(limb.mid, limb.to).normalize());
    }
    for (const [i, turn] of [j.footTurnL, j.footTurnR].entries()) {
      const at = i ? 18 : 15;
      this.shoes[i]!.position.set(this.pose[at]!, this.pose[at + 1]!, this.pose[at + 2]!);
      this.shoes[i]!.quaternion.copy(turn).multiply(Q.setFromAxisAngle(UP, i ? -0.14 : 0.14));
    }
    this.tail(j.hip, j.torsoTurn, still ? 0.6 : time);
    this.gear(move, time);
    const cape = this.worn.get('cape')?.[0];
    if (cape?.visible) cape.rotation.x = still ? 0.05 : 0.07 + Math.sin(time * 2.1) * 0.05 + Math.max(0, (this.pose[1]! - 0.62) * 1.6);

    // Springy body.
    this.squashSpeed += (-this.squash * 260 - this.squashSpeed * 14) * dt;
    this.squash = still ? 0 : THREE.MathUtils.clamp(this.squash + this.squashSpeed * dt, -0.2, 0.2);
    this.body.scale.set(1 - this.squash * 0.5, 1 + this.squash, 1 - this.squash * 0.5);

    // Turning by finger swings back to the front.
    if (!this.held) {
      this.drag += this.dragSpeed * dt;
      this.dragSpeed *= Math.exp(-dt * 3.2);
      if (Math.abs(this.dragSpeed) < 1.2) this.drag += (Math.round(this.drag / (Math.PI * 2)) * Math.PI * 2 - this.drag) * (1 - Math.exp(-dt * 3));
    }
    const want = THREE.MathUtils.degToRad(move.turn + this.facing);
    this.turn += (want - this.turn) * (still ? 1 : 1 - Math.exp(-dt * 7));
    this.actor.rotation.y = this.turn + this.drag;

    this.shadow.position.set((j.hip.x + j.head.x) / 2, 0.004, (j.hip.z + j.head.z) / 2);
    const long = Math.hypot(j.head.z - j.hip.z, j.head.x - j.hip.x);
    const high = Math.max(0, Math.min(this.pose[16]!, this.pose[19]!, this.pose[10]! - 0.05));
    this.shadow.scale.set(0.52 - high * 0.16, 0.44 + long * 0.75 - high * 0.16, 1);
    this.shadow.visible = !move.props?.includes('bar');

    this.aim(still ? 1 : 1 - Math.exp(-dt * 6), this.bust ? BUST : this.near ? (move === MOVES.cheer ? NEAR_HIGH : NEAR) : roomFor(move, this.act ? MOVES[this.name] : null));
  }

  /** Left alone he looks around, but mostly at you. While training he keeps his eyes ahead. */
  private glance(name: MoveName) {
    const beat = Math.floor(this.time / 1.9);
    const roll = Math.abs(Math.sin(beat * 12.9898) * 43758.5453) % 1;
    const calm = MOVES[name].turn < 30 && roll > 0.62;
    this.lookAt.set(calm ? (roll - 0.81) * 5 : 0, calm ? Math.sin(beat * 7.1) * 0.5 : 0);
  }

  private limb(hose: Hose, limb: Limb, soft = 0.5) {
    P[0]!.copy(limb.from); P[4]!.copy(limb.to);
    P[2]!.copy(limb.mid);
    P[1]!.lerpVectors(limb.from, limb.mid, 1 - soft * 0.55); P[3]!.lerpVectors(limb.to, limb.mid, 1 - soft * 0.55);
    P[2]!.lerp(V.lerpVectors(limb.from, limb.to, 0.5), 0.12);
    hose.shape(P);
  }

  private tail(hip: THREE.Vector3, turn: THREE.Quaternion, time: number) {
    const sway = Math.sin(time * 2.3) * 0.12, tip = Math.sin(time * 2.3 - 0.9) * 0.2;
    const at: V3[] = [[0, 0.0, -0.17], [sway * 0.3 + 0.03, -0.02, -0.36], [sway + 0.12, 0.16, -0.5], [sway + tip * 0.6 + 0.2, 0.4, -0.46], [tip + 0.24, 0.56, -0.36]];
    T.forEach((p, i) => p.set(...at[i]!).applyQuaternion(turn).add(hip));
    for (const p of T) p.y = Math.max(0.06, p.y);
    this.hoses.tail.shape(T);
    this.ribbons.forEach((ribbon, i) => {
      const s = i ? 1 : -1;
      const flap = Math.sin(time * 3.1 + i) * 0.03;
      const r: V3[] = [[0, 0.32, -0.33], [s * 0.05, 0.28, -0.44], [s * 0.1 + flap, 0.15, -0.49], [s * 0.14 + flap * 2, 0.02, -0.5]];
      R.forEach((p, n) => p.set(...r[n]!).multiplyScalar(HEAD_SIZE).applyQuaternion(this.headGroup.quaternion).add(this.headGroup.position));
      ribbon.shape(R);
    });
  }

  private gear(move: Move, time: number) {
    const [l, r] = [this.joints.armL.to, this.joints.armR.to];
    const pairOf = this.props.get('dumbbells');
    if (pairOf?.visible) { pairOf.children[0]!.position.copy(l); pairOf.children[1]!.position.copy(r); }
    const one = this.props.get('oneDumbbell');
    if (one?.visible) one.position.lerpVectors(l, r, 0.5);
    const board = this.props.get('board');
    if (board?.visible) {
      const fl = this.pose[16]! - 0.17, fr = this.pose[19]! - 0.17;
      board.position.set(0, (fl + fr) / 2, 0);
      board.rotation.set(0, 0, Math.atan2(fl - fr, 0.62));
    }
    const sword = this.props.get('sword');
    if (sword?.visible) {
      sword.position.copy(l);
      sword.rotation.set(0.35, 0, move.spin && !this.still ? -time * 5.2 : -0.75);
    }
    const staff = this.props.get('staff');
    if (staff?.visible) {
      staff.position.copy(l).z += 0.08;
      staff.rotation.set(0.12, 0, this.still ? -0.9 : -time * 4.4);
    }
    const balls = this.props.get('balls');
    if (balls?.visible) balls.children.forEach((one, i) => {
      // Each ball flies from hand to hand, one third of a round after the last.
      const t = (this.still ? 0.08 : time / 1.35) + i / 3, half = (t % 1) * 2, side = half < 1 ? 1 : -1, fly = half % 1;
      const [from, to] = side > 0 ? [l, r] : [r, l];
      one.position.set(from.x + (to.x - from.x) * fly, (l.y + r.y) / 2 + 0.1 + 0.75 * 4 * fly * (1 - fly), from.z + (to.z - from.z) * fly + 0.1);
    });
  }

  private aim(ease: number, want: Frame) {
    const f = this.frame, { tall } = this;
    f.x += (want.x - f.x) * ease; f.y += (want.y + tall / 2 - f.y) * ease; f.width += (want.width - f.width) * ease; f.height += (want.height + tall - f.height) * ease;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(f.height / 2 / half, f.width / 2 / (half * this.aspect)) + 0.35;
    this.camera.position.set(f.x, f.y + distance * 0.1, distance);
    this.camera.lookAt(f.x, f.y, 0);
  }

  dispose() {
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return; // Both wristbands share one shape. Freeing it twice does no harm.
      (o.geometry as THREE.BufferGeometry).dispose();
      (o.material as THREE.Material).dispose();
    });
  }
}

const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), Q = new THREE.Quaternion();
const P = [0, 1, 2, 3, 4].map(() => new THREE.Vector3()), T = [0, 1, 2, 3, 4].map(() => new THREE.Vector3()), R = [0, 1, 2, 3].map(() => new THREE.Vector3());

const BUST: Frame = { x: 0, y: 1.36, width: 1.35, height: 1.12 };
const NEAR: Frame = { x: 0, y: 1.17, width: 1.5, height: 1.62 };
/** Paws in the air need more room. */
const NEAR_HIGH: Frame = { x: 0, y: 1.2, width: 1.8, height: 1.95 };
const FRAMES = new Map<Move, Frame>();
/** While he jumps for joy the camera stays far enough away for both moves. */
function roomFor(move: Move, base: Move | null): Frame {
  const get = (m: Move) => { let f = FRAMES.get(m); if (!f) { f = frameOf(m); FRAMES.set(m, f); } return f; };
  const a = get(move);
  if (!base) return a;
  const b = get(base), top = Math.max(a.y + a.height / 2, b.y + b.height / 2), low = Math.min(a.y - a.height / 2, b.y - b.height / 2);
  return { x: b.x, y: (top + low) / 2, width: Math.max(a.width, b.width), height: top - low };
}
