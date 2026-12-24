import type { MoveName } from '@/mo/moves';

import type { LadderId } from './path';

/** A ladder means "the step you are on now". `or` is used when equipment is missing or something hurts. */
export type Slot = { ladder: LadderId; or?: string } | { exercise: string; or?: string };
export type Focus = 'Strength' | 'Cardio' | 'Core' | 'Mobility' | 'Yoga';
export type WorkoutDef = {
  id: string; title: string; about: string; focus: Focus; effort: 'Easy' | 'Medium' | 'Hard'; move: MoveName;
  /** Rounds of every exercise. Without it each exercise keeps its own number of sets. */
  sets?: number;
  /** The longest rest between sets, in seconds. Quick workouts keep moving. */
  rest?: number;
  slots: Slot[];
};

export const WORKOUTS: WorkoutDef[] = [
  { id: 'full-body', title: 'Full body', about: 'One exercise for each part of the body. The best choice when you train only a few days a week.', focus: 'Strength', effort: 'Medium', move: 'squat',
    slots: [{ ladder: 'legs', or: 'cal-glute-bridge' }, { ladder: 'push', or: 'str-press' }, { ladder: 'pull', or: 'cal-superman' }, { ladder: 'core', or: 'cal-dead-bug' }] },
  { id: 'quick-10', title: 'Quick workout', about: 'Short on time? Two rounds, no equipment, and you’re done.', focus: 'Cardio', effort: 'Medium', move: 'jumpingJack', sets: 2, rest: 30,
    slots: [{ exercise: 'cal-jumping-jack', or: 'cal-boxing' }, { ladder: 'legs', or: 'cal-glute-bridge' }, { ladder: 'push', or: 'cal-dead-bug' }, { exercise: 'cal-climber', or: 'cal-sit-up' }] },
  { id: 'push-day', title: 'Push day', about: 'Chest, shoulders and the back of your arms.', focus: 'Strength', effort: 'Hard', move: 'pushup',
    slots: [{ ladder: 'push' }, { exercise: 'str-press' }, { exercise: 'cal-chair-dip' }, { exercise: 'cal-side-plank', or: 'cal-dead-bug' }] },
  { id: 'pull-day', title: 'Pull day', about: 'Back, grip and biceps. It balances all the pushing and sitting.', focus: 'Strength', effort: 'Hard', move: 'pullup',
    slots: [{ ladder: 'pull' }, { exercise: 'str-row', or: 'cal-superman' }, { exercise: 'str-curl' }, { exercise: 'cal-bird-dog', or: 'cal-dead-bug' }] },
  { id: 'leg-day', title: 'Leg day', about: 'Squats, lunges and bridges for strong legs and hips.', focus: 'Strength', effort: 'Hard', move: 'splitSquat',
    slots: [{ ladder: 'legs' }, { exercise: 'cal-lunge' }, { exercise: 'str-goblet-squat', or: 'cal-glute-bridge' }, { exercise: 'cal-wall-sit' }, { exercise: 'cal-calf-raise' }] },
  { id: 'core-burner', title: 'Core burner', about: 'Front, sides and back of your middle. It helps every other exercise.', focus: 'Core', effort: 'Medium', move: 'hollow',
    slots: [{ ladder: 'core', or: 'cal-dead-bug' }, { exercise: 'cal-side-plank', or: 'cal-glute-bridge' }, { exercise: 'cal-dead-bug' }, { exercise: 'cal-climber', or: 'cal-sit-up' }] },
  { id: 'hiit-15', title: 'HIIT rounds', about: 'Short, fast rounds that get your heart going. No running needed.', focus: 'Cardio', effort: 'Hard', move: 'burpee', rest: 30,
    slots: [{ exercise: 'cal-jumping-jack' }, { exercise: 'cal-burpee', or: 'cal-boxing' }, { exercise: 'cal-high-knees' }, { exercise: 'cal-climber' }] },
  { id: 'dumbbells', title: 'Dumbbell strength', about: 'A whole-body session with a pair of dumbbells. Save the weight to see it grow.', focus: 'Strength', effort: 'Medium', move: 'curl',
    slots: [{ exercise: 'str-goblet-squat' }, { exercise: 'str-row' }, { exercise: 'str-press' }, { exercise: 'str-romanian' }, { exercise: 'str-curl' }] },
  { id: 'boxing', title: 'Shadow boxing', about: 'Rounds of punches with quick feet. Good for stress too.', focus: 'Cardio', effort: 'Medium', move: 'punch', rest: 45,
    slots: [{ exercise: 'cal-boxing' }, { exercise: 'cal-high-knees' }, { exercise: 'cal-boxing' }, { exercise: 'cal-jump-squat', or: 'cal-glute-bridge' }] },
  { id: 'run', title: 'Run', about: 'Your running step for today, tracked by distance and time.', focus: 'Cardio', effort: 'Medium', move: 'run', slots: [{ ladder: 'engine' }] },
  { id: 'morning', title: 'Morning wake-up', about: 'Five gentle moves to start the day.', focus: 'Mobility', effort: 'Easy', move: 'reach', sets: 1, rest: 15,
    slots: [{ exercise: 'mob-cat-cow' }, { exercise: 'mob-cobra', or: 'cal-bird-dog' }, { exercise: 'mob-down-dog', or: 'mob-child-pose' }, { exercise: 'cal-lunge', or: 'cal-glute-bridge' }, { ladder: 'balance' }] },
  { id: 'wind-down', title: 'Wind down', about: 'Slow stretches before bed. Breathe out longer than you breathe in.', focus: 'Mobility', effort: 'Easy', move: 'childPose', sets: 1, rest: 15,
    slots: [{ exercise: 'mob-cat-cow' }, { exercise: 'mob-child-pose' }, { ladder: 'mobility', or: 'cal-glute-bridge' }, { exercise: 'mob-cobra' }] },
  { id: 'yoga-first', title: 'First yoga', about: 'New to yoga? Slow poses for the whole body. Breathe through your nose, and stop before anything hurts.', focus: 'Yoga', effort: 'Easy', move: 'tree', sets: 1,
    slots: [{ exercise: 'yoga-seat' }, { exercise: 'mob-cat-cow' }, { exercise: 'mob-child-pose' }, { exercise: 'mob-down-dog' }, { exercise: 'yoga-warrior-two' }, { exercise: 'yoga-tree', or: 'yoga-mountain' }, { exercise: 'yoga-bridge' }, { exercise: 'yoga-rest' }] },
  { id: 'yoga-sun', title: 'Sun salutations', about: 'Six rounds of Surya Namaskar, one breath for each step. A good start to the day.', focus: 'Yoga', effort: 'Medium', move: 'sunSalutation', sets: 1,
    slots: [{ exercise: 'yoga-mountain' }, { exercise: 'yoga-sun', or: 'mob-cat-cow' }, { exercise: 'mob-child-pose' }, { exercise: 'yoga-rest' }] },
  { id: 'yoga-strong', title: 'Strong yoga', about: 'Standing poses that work your legs, middle and balance.', focus: 'Yoga', effort: 'Medium', move: 'warriorTwo',
    slots: [{ exercise: 'mob-down-dog', or: 'mob-cat-cow' }, { exercise: 'yoga-chair' }, { exercise: 'yoga-warrior-one' }, { exercise: 'yoga-warrior-two' }, { exercise: 'yoga-triangle' }, { exercise: 'yoga-tree', or: 'yoga-mountain' }, { exercise: 'yoga-boat' }, { exercise: 'yoga-rest' }] },
  { id: 'yoga-evening', title: 'Evening yoga', about: 'Seated and lying poses to slow down before bed.', focus: 'Yoga', effort: 'Easy', move: 'butterfly', sets: 1,
    slots: [{ exercise: 'yoga-butterfly' }, { exercise: 'flex-seated', or: 'mob-child-pose' }, { exercise: 'yoga-twist' }, { exercise: 'yoga-bridge' }, { exercise: 'yoga-legs-up' }, { exercise: 'yoga-rest' }] },
  { id: 'yoga-breath', title: 'Breathe and rest', about: 'Five quiet minutes. No stretching, only breathing.', focus: 'Yoga', effort: 'Easy', move: 'easySeat', sets: 1,
    slots: [{ exercise: 'yoga-seat' }, { exercise: 'yoga-nostrils' }, { exercise: 'yoga-rest' }] },
  { id: 'desk', title: 'Desk break', about: 'Undo hours of sitting: hips, back and shoulders.', focus: 'Mobility', effort: 'Easy', move: 'catCow', sets: 1, rest: 15,
    slots: [{ ladder: 'mobility' }, { exercise: 'cal-glute-bridge' }, { exercise: 'cal-bird-dog', or: 'mob-cat-cow' }, { exercise: 'cal-calf-raise', or: 'mob-child-pose' }] },
];
export const findWorkout = (id: string) => WORKOUTS.find((w) => w.id === id) ?? null;
