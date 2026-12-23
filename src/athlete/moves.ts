import type { Anchor, Pose, Prop } from './rig';

export type Move = {
  /** Where the movement starts and ends. The figure moves between the two. */
  from: Pose;
  to: Pose;
  anchor: Anchor;
  prop?: Prop;
  /** Milliseconds from one end to the other. */
  tempo: number;
  /** Horizontal position of the anchor inside the frame. */
  x?: number;
  /** Extra height at the `to` end, for jumps. */
  jump?: number;
  /** Which end to show when motion is reduced. 1 is the end pose. */
  still?: 0 | 1;
};

const STAND: Pose = [90, 90, 240, 262, 300, 278, 258, 266, 195, 282, 274, 345, 90];

export const MOVES = {
  stand: { from: STAND, to: [90, 87, 236, 260, 304, 280, 258, 266, 195, 282, 274, 345, 90], anchor: 'hip', tempo: 2200, still: 0 },
  celebrate: { from: [90, 90, 235, 250, 305, 290, 248, 285, 200, 292, 255, 340, 90], to: [90, 90, 132, 112, 408, 428, 254, 262, 235, 286, 278, 305, 90], anchor: 'hip', tempo: 420, jump: 9, still: 1 },
  squat: { from: [88, 88, 300, 330, 304, 334, 270, 270, 0, 272, 270, 0, 0], to: [62, 74, 364, 366, 368, 370, 352, 248, 0, 356, 250, 0, 0], anchor: 'feet', tempo: 1300, x: -6, still: 1 },
  overheadSquat: { from: [90, 90, 122, 100, 58, 80, 254, 268, 190, 286, 272, 350, 0], to: [90, 90, 122, 98, 58, 82, 204, 288, 190, 336, 252, 350, 0], anchor: 'hip', tempo: 1500, still: 1 },
  splitSquat: { from: [88, 88, 285, 60, 290, 62, 246, 246, 300, 296, 272, 0, 0], to: [86, 86, 285, 60, 290, 62, 262, 196, 285, 350, 268, 0, 0], anchor: 'feet', tempo: 1300, x: 14, still: 1 },
  pistol: { from: [88, 88, 340, 350, 344, 354, 300, 300, 40, 272, 270, 0, 0], to: [56, 70, 362, 364, 366, 368, 372, 370, 70, 350, 246, 0, 0], anchor: 'feet', tempo: 1600, x: -8, still: 1 },
  pushup: { from: [18, 14, 270, 272, 268, 270, 198, 198, 275, 197, 197, 275, 0], to: [6, 4, 164, 304, 168, 306, 186, 187, 275, 185, 186, 275, 0], anchor: 'hands', tempo: 1100, x: 28, still: 0 },
  inclinePushup: { from: [38, 34, 290, 300, 288, 300, 218, 218, 285, 217, 217, 285, 0], to: [30, 28, 208, 330, 212, 332, 210, 210, 285, 209, 209, 285, 0], anchor: 'feet', prop: 'box', tempo: 1100, x: -38, still: 0 },
  plank: { from: [9, 6, 268, 0, 270, 2, 189, 189, 275, 188, 188, 275, 0], to: [10, 8, 268, 0, 270, 2, 190, 190, 275, 189, 189, 275, 0], anchor: 'hands', tempo: 2400, x: 42, still: 0 },
  hang: { from: [90, 90, 114, 94, 66, 86, 266, 236, 214, 276, 246, 224, 0], to: [92, 90, 115, 95, 67, 87, 263, 231, 209, 273, 241, 219, 0], anchor: 'bar', prop: 'bar', tempo: 2200, still: 0 },
  pullup: { from: [90, 90, 114, 94, 66, 86, 266, 236, 214, 276, 246, 224, 0], to: [94, 96, 228, 84, -48, 96, 262, 230, 208, 274, 242, 220, 0], anchor: 'bar', prop: 'bar', tempo: 1300, still: 1 },
  handstand: { from: [270, 270, 246, 266, 294, 274, 128, 122, 132, 52, 58, 48, 0], to: [269, 270, 247, 268, 293, 276, 95, 91, 98, 85, 89, 82, 0], anchor: 'hands', tempo: 1900, still: 0 },
  wallHandstand: { from: [260, 292, 262, 258, 260, 256, 76, 78, 40, 79, 80, 44, 0], to: [262, 292, 262, 260, 260, 258, 77, 78, 40, 80, 80, 44, 0], anchor: 'hands', prop: 'wall', tempo: 2200, x: -4, still: 0 },
  balance: { from: [90, 90, 176, 170, 4, 10, 208, 306, 320, 272, 270, 350, 0], to: [92, 90, 170, 164, -2, 4, 205, 303, 320, 270, 270, 350, 0], anchor: 'feet', tempo: 1700, still: 0 },
  reach: { from: [90, 90, 240, 262, 300, 278, 258, 266, 195, 282, 274, 345, 0], to: [90, 90, 118, 94, 422, 446, 258, 266, 195, 282, 274, 345, 0], anchor: 'hip', tempo: 1700, still: 1 },
  fold: { from: [88, 88, 278, 280, 282, 284, 270, 270, 0, 272, 270, 0, 0], to: [-38, -58, 262, 252, 268, 258, 262, 268, 0, 264, 270, 0, 0], anchor: 'feet', tempo: 1900, x: -10, still: 1 },
  deepSquat: { from: [70, 78, 330, 20, 334, 24, 20, 238, 0, 24, 240, 0, 0], to: [73, 80, 330, 22, 334, 26, 20, 238, 0, 24, 240, 0, 0], anchor: 'feet', tempo: 2300, x: -4, still: 0 },
  run: { from: [80, 82, 214, 296, 318, 404, 236, 172, 210, 322, 262, 380, 0], to: [80, 82, 318, 404, 214, 296, 322, 262, 380, 236, 172, 210, 0], anchor: 'hip', tempo: 380, still: 0 },
  skate: { from: [78, 84, 200, 190, -10, 6, 236, 292, 180, 312, 248, 0, 0], to: [72, 80, 194, 184, -4, 14, 222, 302, 180, 324, 238, 0, 0], anchor: 'hip', prop: 'board', tempo: 1400, still: 1 },
  ollie: { from: [66, 76, 214, 200, 330, 350, 216, 306, 180, 326, 236, 0, 0], to: [80, 86, 164, 150, 374, 390, 212, 300, 180, 336, 244, 10, 10], anchor: 'hip', prop: 'board', tempo: 620, jump: 20, still: 1 },
  spin: { from: [90, 90, 214, 306, 330, 10, 256, 262, 190, 288, 276, 350, 60], to: [90, 90, 210, 300, 334, 16, 256, 262, 190, 288, 276, 350, 420], anchor: 'hip', prop: 'sword', tempo: 1900, still: 0 },
  lsit: { from: [92, 92, 262, 270, 266, 274, 2, 0, 20, 4, 2, 20, 0], to: [92, 92, 262, 270, 266, 274, 6, 4, 24, 8, 6, 24, 0], anchor: 'hip', tempo: 1800, x: -18, still: 0 },
  airplane: { from: [88, 88, 250, 262, 290, 278, 262, 266, 190, 272, 270, 0, 0], to: [4, 12, 268, 270, 272, 274, 184, 180, 200, 268, 272, 0, 0], anchor: 'feet', tempo: 1800, x: 0, still: 1 },
  hollow: { from: [24, 34, 20, 18, 24, 22, 158, 156, 150, 156, 154, 150, 0], to: [28, 38, 24, 22, 28, 26, 154, 152, 146, 152, 150, 146, 0], anchor: 'hip', tempo: 1800, still: 0 },
} satisfies Record<string, Move>;

export type MoveName = keyof typeof MOVES;
