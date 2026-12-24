import type { Body, CameraMove } from '@/domain/repCount';
import { JOINTS } from '@/domain/repCount';

import data from './poses.json';

export type Clip = { video: string; move: CameraMove; counted: number; width: number; height: number; frames: number[][] };
export type Frame = { at: number; body: Body | null };
export const clips = data.clips as Record<keyof typeof data.clips, Clip>;

/** The recorded joints as the app gets them from the camera. */
export const framesOf = (clip: Clip): Frame[] => clip.frames.map(([at, ...rest]) => ({
  at: at!, body: rest.length ? (Object.fromEntries(JOINTS.map((name, i) => [name, { x: rest[i * 3]!, y: rest[i * 3 + 1]!, seen: rest[i * 3 + 2]! / 100 }])) as Body) : null,
}));
