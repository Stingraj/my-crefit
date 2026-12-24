import type { Position } from '@/domain/track';

type Path = { x: number; y: number };
type Measure = (at: number, point: Path) => Position;
export const METRES: number;
export const SPEED: number;
export function gps(seed?: number): Measure;
export function leg(options: { start: number; from?: number; to?: number; speed?: number; every?: number; measure?: Measure }): Position[];
export function stay(options: { start: number; at: number; seconds: number; radius?: number; measure?: Measure }): Position[];
