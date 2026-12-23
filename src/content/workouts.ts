import type { MoveName } from '@/mo/moves';

import type { LadderId } from './path';

/** A ladder means "the step you are on now". `or` is used when equipment is missing or something hurts. */
export type Slot = { ladder: LadderId; or?: string } | { exercise: string; or?: string };
export type Focus = 'Strength' | 'Cardio' | 'Core' | 'Mobility';
export type WorkoutDef = {
  id: string; title: string; about: string; focus: Focus; effort: 'Easy' | 'Medium' | 'Hard'; move: MoveName;
  /** Rounds of every exercise. Without it each exercise keeps its own number of sets. */
  sets?: number;
  slots: Slot[];
};

export const WORKOUTS: WorkoutDef[] = [
  { id: 'full-body', title: 'Full body', about: 'One exercise for each part of the body. The best choice when you train only a few days a week.', focus: 'Strength', effort: 'Medium', move: 'squat',
    slots: [{ ladder: 'legs', or: 'glute-bridge' }, { ladder: 'push', or: 'shoulder-press' }, { ladder: 'pull', or: 'superman' }, { ladder: 'core', or: 'dead-bug' }] },
  { id: 'quick-10', title: 'Quick 10', about: 'Short on time? Two rounds, no equipment, and you’re done.', focus: 'Cardio', effort: 'Medium', move: 'jumpingJack', sets: 2,
    slots: [{ exercise: 'jumping-jack', or: 'punches' }, { ladder: 'legs', or: 'glute-bridge' }, { ladder: 'push', or: 'dead-bug' }, { exercise: 'mountain-climber', or: 'sit-up' }] },
  { id: 'push-day', title: 'Push day', about: 'Chest, shoulders and the back of your arms.', focus: 'Strength', effort: 'Hard', move: 'pushup',
    slots: [{ ladder: 'push' }, { exercise: 'shoulder-press' }, { exercise: 'chair-dip' }, { exercise: 'side-plank', or: 'dead-bug' }] },
  { id: 'pull-day', title: 'Pull day', about: 'Back, grip and biceps. It balances all the pushing and sitting.', focus: 'Strength', effort: 'Hard', move: 'pullup',
    slots: [{ ladder: 'pull' }, { exercise: 'row', or: 'superman' }, { exercise: 'curl' }, { exercise: 'bird-dog', or: 'dead-bug' }] },
  { id: 'leg-day', title: 'Leg day', about: 'Squats, lunges and bridges for strong legs and hips.', focus: 'Strength', effort: 'Hard', move: 'splitSquat',
    slots: [{ ladder: 'legs' }, { exercise: 'lunge' }, { exercise: 'goblet-squat', or: 'glute-bridge' }, { exercise: 'wall-sit' }, { exercise: 'calf-raise' }] },
  { id: 'core-burner', title: 'Core burner', about: 'Front, sides and back of your middle. It helps every other exercise.', focus: 'Core', effort: 'Medium', move: 'hollow',
    slots: [{ ladder: 'core', or: 'dead-bug' }, { exercise: 'side-plank', or: 'glute-bridge' }, { exercise: 'dead-bug' }, { exercise: 'mountain-climber', or: 'sit-up' }] },
  { id: 'hiit-15', title: 'HIIT 15', about: 'Short, fast rounds that get your heart going. No running needed.', focus: 'Cardio', effort: 'Hard', move: 'burpee',
    slots: [{ exercise: 'jumping-jack' }, { exercise: 'burpee', or: 'punches' }, { exercise: 'high-knees' }, { exercise: 'mountain-climber' }] },
  { id: 'dumbbells', title: 'Dumbbell strength', about: 'A whole-body session with a pair of dumbbells. Save the weight to see it grow.', focus: 'Strength', effort: 'Medium', move: 'curl',
    slots: [{ exercise: 'goblet-squat' }, { exercise: 'row' }, { exercise: 'shoulder-press' }, { exercise: 'deadlift' }, { exercise: 'curl' }] },
  { id: 'boxing', title: 'Shadow boxing', about: 'Rounds of punches with quick feet. Good for stress too.', focus: 'Cardio', effort: 'Medium', move: 'punch',
    slots: [{ exercise: 'punches' }, { exercise: 'high-knees' }, { exercise: 'punches' }, { exercise: 'jump-squat', or: 'glute-bridge' }] },
  { id: 'run', title: 'Run', about: 'Your running step for today, tracked by distance and time.', focus: 'Cardio', effort: 'Medium', move: 'run', slots: [{ ladder: 'engine' }] },
  { id: 'morning', title: 'Morning wake-up', about: 'Five gentle moves to start the day.', focus: 'Mobility', effort: 'Easy', move: 'reach', sets: 1,
    slots: [{ exercise: 'cat-cow' }, { exercise: 'cobra', or: 'bird-dog' }, { exercise: 'down-dog', or: 'child-pose' }, { exercise: 'lunge', or: 'glute-bridge' }, { ladder: 'balance' }] },
  { id: 'wind-down', title: 'Wind down', about: 'Slow stretches before bed. Breathe out longer than you breathe in.', focus: 'Mobility', effort: 'Easy', move: 'childPose', sets: 1,
    slots: [{ exercise: 'cat-cow' }, { exercise: 'child-pose' }, { ladder: 'mobility', or: 'glute-bridge' }, { exercise: 'cobra' }] },
  { id: 'desk', title: 'Desk break', about: 'Undo hours of sitting: hips, back and shoulders.', focus: 'Mobility', effort: 'Easy', move: 'catCow', sets: 1,
    slots: [{ ladder: 'mobility' }, { exercise: 'glute-bridge' }, { exercise: 'bird-dog', or: 'cat-cow' }, { exercise: 'calf-raise', or: 'child-pose' }] },
];
export const findWorkout = (id: string) => WORKOUTS.find((w) => w.id === id) ?? null;
