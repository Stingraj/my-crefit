import type { CameraMove } from '@/domain/repCount';

/** The exercises the camera can count. Others look similar to it but were never measured, so they are not in the list. */
const MOVES: Record<string, CameraMove> = {
  'push-1': 'incline', 'push-2': 'pushup', 'cal-diamond': 'pushup',
  'legs-1': 'squat', 'str-goblet-squat': 'squat', 'str-back-squat': 'squat',
  'core-1': 'plank', 'core-2': 'plank',
};
export const cameraMove = (exercise: { id: string }): CameraMove | null => MOVES[exercise.id] ?? null;

/** Where the phone and the person have to be. */
export const PLACES: Record<CameraMove, readonly [string, string, string]> = {
  pushup: ['Stand the phone upright, not sideways, on the floor. Lean it against something.', 'Get two big steps away, with your side to the phone.', 'Your whole body fits in the picture, from head to feet.'],
  incline: ['Stand the phone upright, not sideways, about as high as your hands.', 'Get two big steps away, with your side to the phone.', 'Your whole body fits in the picture, and nothing covers your arms.'],
  squat: ['Stand the phone upright, not sideways, on the floor or at knee height.', 'Get two big steps away. Facing the phone or from the side both work.', 'Your whole body fits in the picture, also your feet.'],
  plank: ['Stand the phone upright, not sideways, on the floor. Lean it against something.', 'Get two big steps away, with your side to the phone.', 'Your whole body fits in the picture, from head to feet.'],
};
/** What counts as a full one, in the same words as the lesson. */
export const FULL: Record<CameraMove, string> = {
  pushup: 'A rep counts when your elbows bend to about a right angle and your arms are straight again at the top.',
  incline: 'A rep counts when your elbows bend to about a right angle and your arms are straight again at the top.',
  squat: 'A rep counts when your thighs get close to level with the floor and you stand up all the way.',
  plank: 'The time runs while your body makes one line. It stops when your hips drop or rise far.',
};
