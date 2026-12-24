import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type V3 = readonly [number, number, number];

/** Colours a whole geometry, so parts with different colours can be drawn in one go. */
export function paint(geometry: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

export function place(geometry: THREE.BufferGeometry, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], size: V3 | number = 1): THREE.BufferGeometry {
  const scale = typeof size === 'number' ? new THREE.Vector3(size, size, size) : new THREE.Vector3(...size);
  return geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), scale));
}

export const ball = (color: string, at: V3, size: V3 | number, turn?: V3, detail = 28) => paint(place(new THREE.SphereGeometry(1, detail, Math.round(detail * 0.75)), at, turn, size), color);
export const pill = (color: string, radius: number, length: number, at?: V3, turn?: V3) => paint(place(new THREE.CapsuleGeometry(radius, length, 8, 16), at, turn), color);
export const box = (color: string, size: V3, at?: V3, turn?: V3) => paint(place(new THREE.BoxGeometry(...size), at, turn), color);
export const rod = (color: string, radius: number, length: number, at?: V3, turn?: V3) => paint(place(new THREE.CylinderGeometry(radius, radius, length, 20), at, turn), color);

export const join = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;

/** A closed surface described by the point in each direction from its middle. */
export type Surface = (direction: THREE.Vector3) => THREE.Vector3;

export function skin(surface: Surface, color: string, detail = 48): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));
  const position = geometry.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const p = surface(v.fromBufferAttribute(position, i).normalize());
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  // The first and last column of the sphere sit on the same line, so give them one shared normal.
  const normal = geometry.getAttribute('normal');
  const columns = detail + 1;
  for (let row = 0; row * columns < position.count; row++) {
    const a = row * columns, b = a + detail;
    const n = new THREE.Vector3().fromBufferAttribute(normal, a).add(new THREE.Vector3().fromBufferAttribute(normal, b)).normalize();
    normal.setXYZ(a, n.x, n.y, n.z); normal.setXYZ(b, n.x, n.y, n.z);
  }
  return paint(geometry, color);
}

/** The top of a surface, down to a height between 1 and -1. Hats are made of this. */
export function dome(surface: Surface, color: string, down: number, detail = 40): THREE.BufferGeometry {
  return grid(14, detail, (r, c) => {
    const polar = r * Math.acos(down), a = c * Math.PI * 2;
    return surface(new THREE.Vector3(Math.sin(a) * Math.sin(polar), Math.cos(polar), Math.cos(a) * Math.sin(polar)));
  }, color, true);
}

/** A tube that doesn't move, with its own thickness along the way. */
export function tube(color: string, points: readonly V3[], radius: number | ((t: number) => number), segments = 24): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const thick = typeof radius === 'number' ? () => radius : radius;
  const { normals, binormals } = curve.computeFrenetFrames(segments, false);
  return grid(segments, 12, (t, c) => {
    const i = Math.round(t * segments), a = c * Math.PI * 2, r = thick(t);
    return curve.getPointAt(t).addScaledVector(normals[i]!, Math.cos(a) * r).addScaledVector(binormals[i]!, Math.sin(a) * r);
  }, color);
}

/** Lays a small flat shape on a surface. `at` is the direction of its middle; u goes right and v goes up. */
function lay(surface: Surface, at: V3, lift: number, turn: number) {
  const middle = new THREE.Vector3(...at).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(middle);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = middle.clone().cross(right).normalize();
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return (u: number, v: number) => {
    const d = middle.clone().addScaledVector(right, u * cos - v * sin).addScaledVector(up, u * sin + v * cos).normalize();
    const p = surface(d);
    return p.addScaledVector(d, lift);
  };
}

/** A sheet of points, `row` and `column` from 0 to 1. */
export function grid(rows: number, columns: number, point: (row: number, column: number) => THREE.Vector3, color: string, flip = false): THREE.BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) positions.push(...point(r / rows, c / columns).toArray());
  const w = columns + 1;
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) { const a = r * w + c; if (flip) index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); else index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return paint(geometry, color);
}

/** An oval lying on a surface. */
export function spot(surface: Surface, color: string, at: V3, rx: number, ry: number, { lift = 0.004, turn = 0, power = 2 } = {}): THREE.BufferGeometry {
  const on = lay(surface, at, lift, turn);
  return grid(6, 36, (r, c) => {
    const a = c * Math.PI * 2, e = 2 / power;
    const x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e, y = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e;
    return on(x * rx * r, y * ry * r);
  }, color, true);
}

/** A tiger stripe: wide at one end, pointed at the other, slightly bent. */
export function stripe(surface: Surface, color: string, at: V3, length: number, width: number, turn: number, { bend = 0, lift = 0.004, both = false } = {}): THREE.BufferGeometry {
  const on = lay(surface, at, lift, turn);
  return grid(18, 4, (r, c) => {
    const v = (r - 0.5) * length;
    const half = (both ? Math.sin(Math.PI * r) ** 0.7 : Math.sqrt(Math.min(1, r * 9)) * (1 - r) ** 0.75) * width / 2;
    return on((1 - c * 2) * half + bend * (4 * (r - 0.5) ** 2 - 1), -v);
  }, color);
}

/** A band around a surface at one height, with a little thickness. */
export function band(surface: Surface, color: string, height: number, width: number, thick: number, tilt = 0): THREE.BufferGeometry {
  return grid(8, 64, (r, c) => {
    const a = -c * Math.PI * 2;
    const y = height + tilt * Math.cos(a) + (0.5 - r) * width;
    const d = new THREE.Vector3(Math.sin(a) * Math.sqrt(1 - y * y), y, Math.cos(a) * Math.sqrt(1 - y * y));
    return surface(d).addScaledVector(d, thick * Math.sin(Math.PI * r) ** 0.35);
  }, color);
}

/** A soft tube through three or four points that is reshaped on every frame: arms, legs and tail. */
export class Hose {
  readonly geometry = new THREE.BufferGeometry();
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  private static readonly AROUND = 14;

  constructor(private readonly segments: number, private readonly radius: (t: number) => number, color: (t: number) => string) {
    const w = Hose.AROUND + 1;
    // Every segment has its own two rings, so a colour can end sharply.
    const count = segments * 2 * w;
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const colors = new Float32Array(count * 3);
    const index: number[] = [];
    const c = new THREE.Color();
    for (let s = 0; s < segments; s++) {
      c.set(color((s + 0.5) / segments));
      for (let i = 0; i < 2 * w; i++) colors.set([c.r, c.g, c.b], (s * 2 * w + i) * 3);
      for (let i = 0; i < Hose.AROUND; i++) { const a = s * 2 * w + i; index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    }
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('normal', this.normal);
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometry.setIndex(index);
  }

  shape(points: THREE.Vector3[]) {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const w = Hose.AROUND + 1;
    const tangent = new THREE.Vector3(), side = new THREE.Vector3(), other = new THREE.Vector3(), at = new THREE.Vector3();
    curve.getTangent(0, tangent);
    side.set(Math.abs(tangent.x) > 0.9 ? 0 : 1, Math.abs(tangent.x) > 0.9 ? 1 : 0, 0);
    for (let ring = 0; ring <= this.segments; ring++) {
      const t = ring / this.segments;
      curve.getPoint(t, at);
      curve.getTangent(t, tangent);
      side.addScaledVector(tangent, -side.dot(tangent)).normalize();
      other.crossVectors(tangent, side);
      const r = this.radius(t);
      for (let i = 0; i < w; i++) {
        const a = (i / Hose.AROUND) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
        const nx = side.x * x + other.x * y, ny = side.y * x + other.y * y, nz = side.z * x + other.z * y;
        // This ring ends one segment and starts the next.
        for (const k of [ring * 2 - 1, ring * 2]) {
          if (k < 0 || k >= this.segments * 2) continue;
          this.position.setXYZ(k * w + i, at.x + nx * r, at.y + ny * r, at.z + nz * r);
          this.normal.setXYZ(k * w + i, nx, ny, nz);
        }
      }
    }
    this.position.needsUpdate = true;
    this.normal.needsUpdate = true;
    this.geometry.boundingSphere = null;
  }
}
