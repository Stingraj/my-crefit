import type { Fix } from '@/domain/track';

type Path = { x: number; y: number };
type Measure = (at: number, point: Path) => Fix;
export const METRES: number;
export const SPEED: number;
export function gps(seed?: number): Measure;
export function leg(options: { start: number; from?: number; to?: number; speed?: number; every?: number; measure?: Measure }): Fix[];
export function stay(options: { start: number; at: number; seconds: number; radius?: number; measure?: Measure }): Fix[];
