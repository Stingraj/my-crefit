import * as THREE from 'three';

import { WEAR_BY_ID, type WearId } from '@/content/wardrobe';

import { ball, band, box, dome, grid, join, paint, pill, place, rod, tube, type Surface, type V3 } from './shapes';

const C = { ink: '#1C1715', white: '#FFFFFF', gold: '#F2B327', goldDark: '#C98712', blue: '#2E7DFF', blueDark: '#1B57BE', red: '#D8322A', redDark: '#A3211B', yellow: '#FFC531', green: '#3F9B4F', greenDark: '#2C7639', violet: '#6A3FE0', violetLight: '#EAE3FD', wood: '#D9A066', shine: '#5E6A7D', cream: '#FFF0DC', steel: '#59606B' } as const;

/** What a thing hangs on. `hands` are two pieces, one for each side. */
export type Holder = 'head' | 'torso' | 'hands';
export type Piece = {
  holder: Holder;
  make: (head: Surface, torso: Surface) => THREE.BufferGeometry;
  /** It sits where the headband is, so the headband comes off. */
  overBand?: boolean;
  /** It hangs on his back, so it is only there while he is upright and has nothing else to carry. */
  onBack?: boolean;
  /** How far it stands above his ears. The camera leaves room for it. */
  tall?: number;
  /** Moves in the wind, from this height. */
  sways?: number;
};

const bigger = (surface: Surface, by: number): Surface => (d) => surface(d).multiplyScalar(by);
/** Places a part so that its front points away from the surface. */
function pin(part: THREE.BufferGeometry, surface: Surface, at: V3, lift: number, twist = 0): THREE.BufferGeometry {
  const d = new THREE.Vector3(...at).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), twist));
  return part.applyMatrix4(new THREE.Matrix4().compose(surface(d).addScaledVector(d, lift), turn, new THREE.Vector3(1, 1, 1)));
}
const both = (make: (s: 1 | -1) => THREE.BufferGeometry[]) => [...make(1), ...make(-1)];
/** A strap from one shoulder across the chest, for what hangs on the back. */
const strap = (color: string, s: 1 | -1) => tube(color, [[s * 0.13, 0.27, -0.1], [s * 0.15, 0.24, 0.09], [s * 0.04, 0.08, 0.232], [s * -0.13, -0.08, 0.205], [s * -0.25, -0.17, 0.02], [s * -0.17, -0.17, -0.18]], 0.021, 36);

export const PIECES: Record<WearId, Piece> = {
  wristbands: { holder: 'hands', make: () => join([-1, 0, 1].map((i) => paint(place(new THREE.TorusGeometry(0.083, 0.028, 10, 28), [0, 0.098 + i * 0.026, 0], [Math.PI / 2, 0, 0]), i ? C.yellow : C.white))) },

  cap: {
    holder: 'head', overBand: true, tall: 0.07,
    make: (head) => {
      // Rounder and higher than his head.
      const crown: Surface = (d) => { const p = head(d).multiplyScalar(1.07); p.y += 0.09 * THREE.MathUtils.smoothstep(d.y, 0.5, 0.9); return p; };
      return join([
        dome(crown, C.blue, 0.56), band(crown, C.blueDark, 0.57, 0.07, 0.012), ball(C.white, [0, 0.52, 0], [0.032, 0.016, 0.032]),
        // Peak
        ball(C.blueDark, [0, 0.222, 0.45], [0.235, 0.022, 0.21], [0.3, 0, 0]), ball(C.blue, [0, 0.236, 0.45], [0.235, 0.02, 0.21], [0.3, 0, 0]),
        // A bolt on the front
        ...[[-0.012, 0.03, 0.5], [0.012, -0.03, 0.5]].map(([x, y, turn]) => pin(box(C.white, [0.036, 0.085, 0.012], [x!, y!, 0], [0, 0, -turn!]), crown, [0, 0.74, 0.67], 0.006)),
      ]);
    },
  },

  headphones: {
    holder: 'head', tall: 0.05,
    make: () => join([
      tube(C.ink, [[-0.505, 0.02, 0.06], [-0.47, 0.27, 0.12], [-0.25, 0.42, 0.14], [0, 0.462, 0.14], [0.25, 0.42, 0.14], [0.47, 0.27, 0.12], [0.505, 0.02, 0.06]], 0.028, 40),
      tube(C.yellow, [[-0.2, 0.442, 0.14], [0, 0.474, 0.14], [0.2, 0.442, 0.14]], 0.036, 16),
      ...both((s) => [ball(C.ink, [s * 0.505, -0.04, 0.05], [0.055, 0.125, 0.115]), ball(C.yellow, [s * 0.535, -0.04, 0.05], [0.045, 0.095, 0.088]), ball(C.ink, [s * 0.565, -0.04, 0.05], [0.025, 0.05, 0.046])]),
    ]),
  },

  shades: {
    holder: 'head',
    make: () => join([
      ...both((s) => [
        ball(C.ink, [s * 0.18, 0.026, 0.447], [0.166, 0.146, 0.034], [-0.06, s * 0.3, 0]),
        // A light across the glass
        place(pill(C.shine, 0.011, 0.085), [s * 0.178 - 0.03, 0.062, 0.4815], [0, s * 0.3, -0.6]), place(pill(C.shine, 0.006, 0.06), [s * 0.178, 0.055, 0.4835], [0, s * 0.3, -0.6]),
        tube(C.ink, [[s * 0.32, 0.05, 0.405], [s * 0.43, 0.06, 0.27], [s * 0.5, 0.06, 0.04]], 0.015, 14),
      ]),
      tube(C.ink, [[-0.05, 0.05, 0.47], [0, 0.066, 0.482], [0.05, 0.05, 0.47]], 0.016, 8),
    ]),
  },

  medal: {
    holder: 'torso',
    make: () => join([
      ...both((s) => [tube(C.red, [[s * 0.15, 0.24, 0.06], [s * 0.12, 0.17, 0.165], [s * 0.06, 0.1, 0.217], [s * 0.012, 0.065, 0.232]], 0.02, 18)]),
      rod(C.goldDark, 0.08, 0.024, [0, 0.005, 0.243], [Math.PI / 2, 0, 0]), rod(C.gold, 0.068, 0.034, [0, 0.005, 0.243], [Math.PI / 2, 0, 0]),
      place(paint(new THREE.CircleGeometry(0.041, 5), C.cream), [0, 0.005, 0.2615], [0, 0, Math.PI / 10]),
    ]),
  },

  belt: {
    holder: 'torso',
    make: (_, torso) => join([
      band(bigger(torso, 1.05), C.ink, -0.25, 0.15, 0.02), box(C.ink, [0.085, 0.07, 0.05], [0, -0.092, 0.245]),
      ...both((s) => [box(C.ink, [0.05, 0.17, 0.018], [s * 0.05, -0.185, 0.25], [0.05, 0, s * 0.34]), box(C.gold, [0.051, 0.024, 0.02], [s * 0.071, -0.243, 0.248], [0.05, 0, s * 0.34])]),
    ]),
  },

  skateboard: {
    holder: 'torso', onBack: true,
    make: () => {
      const flat = (g: THREE.BufferGeometry, y: number, thin: number) => g.applyMatrix4(new THREE.Matrix4().makeScale(1, thin, 1)).translate(0, y, 0);
      const board = join([
        flat(pill(C.ink, 0.115, 0.62, [0, 0, 0], [0, 0, Math.PI / 2]), 0.02, 0.18), flat(pill(C.yellow, 0.112, 0.62, [0, 0, 0], [0, 0, Math.PI / 2]), 0, 0.16),
        ...[-0.24, 0.24].flatMap((x) => [rod(C.steel, 0.014, 0.17, [x, -0.05, 0], [Math.PI / 2, 0, 0]), ...[-0.08, 0.08].map((z) => rod(C.cream, 0.05, 0.05, [x, -0.066, z], [Math.PI / 2, 0, 0]))]),
      ]);
      return join([place(place(board, [0, 0, 0], [Math.PI / 2, 0, 0]), [0, 0.09, -0.275], [0, 0, 0.95]), strap(C.ink, 1)]);
    },
  },

  sword: {
    holder: 'torso', onBack: true,
    make: () => join([
      place(join([rod(C.wood, 0.026, 0.84, [0, -0.1, 0]), ball(C.wood, [0, -0.52, 0], 0.026), rod(C.ink, 0.034, 0.24, [0, 0.42, 0]), ball(C.ink, [0, 0.545, 0], 0.036), rod(C.red, 0.082, 0.026, [0, 0.3, 0])]), [0, 0.1, -0.27], [0, 0, 0.86]),
      strap(C.redDark, -1),
    ]),
  },

  cape: {
    holder: 'torso', onBack: true, sways: 0.2,
    make: () => {
      const at = (r: number, c: number, out: number) => {
        const x = (c - 0.5) * 2, wide = 0.2 + 0.17 * r ** 0.8;
        const fold = Math.cos(x * Math.PI * 2.5) * 0.024 * r;
        return new THREE.Vector3(x * wide, 0.235 - 0.66 * r + 0.04 * x * x * r, -0.14 - 0.17 * Math.sqrt(r) + 0.1 * x * x * (1 - r * 0.5) + fold + out);
      };
      return join([
        grid(12, 24, (r, c) => at(r, c, -0.006), C.red), grid(12, 24, (r, c) => at(r, c, 0.006), C.redDark, true),
        ...both((s) => [tube(C.red, [[s * 0.2, 0.23, -0.06], [s * 0.17, 0.23, 0.08], [s * 0.05, 0.13, 0.2]], 0.024, 14)]), ball(C.gold, [0, 0.115, 0.212], [0.04, 0.04, 0.022]),
      ]);
    },
  },

  nightcap: {
    holder: 'head', overBand: true, tall: 0.17,
    make: (head) => join([
      dome(bigger(head, 1.06), C.violet, 0.6), band(bigger(head, 1.04), C.violetLight, 0.6, 0.17, 0.05),
      tube(C.violet, [[-0.02, 0.33, -0.02], [0.02, 0.5, -0.03], [0.16, 0.6, -0.03], [0.34, 0.56, 0], [0.47, 0.4, 0.04]], (t) => 0.24 * (1 - t) ** 0.8 + 0.03, 28),
      ball(C.violetLight, [0.49, 0.35, 0.05], 0.078),
      ...[[0.35, 0.86, 0.6], [-0.4, 0.86, 0.5], [-0.05, 0.9, 0.55]].map((at) => pin(ball(C.violetLight, [0, 0, 0], [0.02, 0.02, 0.008]), bigger(head, 1.06), at as unknown as V3, 0.004)),
    ]),
  },

  chef: {
    holder: 'head', overBand: true, tall: 0.24,
    make: () => join([
      paint(place(new THREE.CylinderGeometry(0.262, 0.272, 0.19, 40), [0, 0.415, 0.01]), C.white), paint(place(new THREE.TorusGeometry(0.266, 0.016, 8, 40), [0, 0.5, 0.01], [Math.PI / 2, 0, 0]), '#E9DED0'),
      ball(C.white, [0, 0.62, 0.01], [0.25, 0.15, 0.25]),
      ...Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2; return ball(C.white, [Math.sin(a) * 0.2, 0.585, 0.01 + Math.cos(a) * 0.2], [0.13, 0.115, 0.13]); }),
    ]),
  },

  laurel: {
    holder: 'head', overBand: true,
    make: (head) => join([
      ...both((s) => Array.from({ length: 9 }, (_, i) => {
        const a = 0.2 + i * 0.29, high = i % 2 ? 0.76 : 0.62;
        const flat = Math.sqrt(1 - high * high);
        return pin(ball(i % 2 ? C.green : C.gold, [0, 0, 0], [0.034, 0.08, 0.016], undefined, 14), head, [s * Math.sin(a) * flat, high, Math.cos(a) * flat], 0.02, s * (i % 2 ? 0.95 : 2.0));
      })),
      band(head, C.greenDark, 0.69, 0.03, 0.018),
    ]),
  },

  crown: {
    holder: 'head', tall: 0.12,
    make: () => join([
      paint(place(new THREE.CylinderGeometry(0.215, 0.2, 0.12, 40), [0, 0.425, 0.02]), C.gold), paint(place(new THREE.TorusGeometry(0.203, 0.018, 10, 40), [0, 0.372, 0.02], [Math.PI / 2, 0, 0]), C.goldDark),
      ...Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2, x = Math.sin(a) * 0.196, z = 0.02 + Math.cos(a) * 0.196;
        return [paint(place(new THREE.ConeGeometry(0.062, 0.13, 12), [x, 0.535, z]), C.gold), ball(C.cream, [x, 0.603, z], 0.021), ball(i % 2 ? C.blue : C.red, [x * 1.09, 0.43, 0.02 + (z - 0.02) * 1.09], [0.024, 0.028, 0.024], undefined, 14)];
      }).flat(),
    ]),
  },
};

/** Only things this version of the app can draw. */
export const known = (ids: readonly string[]) => ids.filter((id): id is WearId => WEAR_BY_ID.has(id));
