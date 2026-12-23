import type { MoveName } from '@/mo/moves';

import { findStep, type Equipment, type Ladder, type LadderId, type Step } from './path';

/** What an exercise mainly trains. */
export type Kind = 'push' | 'pull' | 'legs' | 'core' | 'cardio' | 'mobility' | 'skill';

/** An exercise outside the ten ladders. It is recorded in the same way as a ladder step. */
export type Exercise = Step & { kind: Kind; /** Seconds of rest after a set. */ rest: number };

const make = (id: string, title: string, move: MoveName, kind: Kind, measure: 'reps' | 'hold', sets: number, amount: number, rest: number, more: Pick<Step, 'loads' | 'setup' | 'cues' | 'mistake' | 'easier' | 'harder'> & { perSide?: boolean; needs?: Equipment }): Exercise =>
  ({ id, title, move, kind, measure, rule: { sets, amount, days: 1 }, rest, ...more });

export const EXERCISES: Exercise[] = [
  // Legs
  make('lunge', 'Reverse lunge', 'splitSquat', 'legs', 'reps', 3, 10, 45, { perSide: true, loads: ['knee', 'hip'],
    setup: 'Stand tall with your feet under your hips.', cues: ['Step back and lower until both knees are bent.', 'Keep your front heel on the floor.', 'Push through the front foot to stand up.'],
    mistake: 'Falling to the side. Keep your feet as wide as your hips.', easier: 'Hold a wall or chair.', harder: 'Hold weights.' }),
  make('jump-squat', 'Jump squat', 'jumpSquat', 'legs', 'reps', 3, 10, 60, { loads: ['knee', 'ankle'],
    setup: 'Feet as wide as your shoulders, arms back.', cues: ['Sit into a half squat.', 'Jump up and reach.', 'Land softly and bend your knees straight away.'],
    mistake: 'Landing with stiff legs. Stop when landings get loud.', easier: 'Rise to your toes instead of jumping.', harder: 'Pause for a second at the bottom.' }),
  make('glute-bridge', 'Glute bridge', 'gluteBridge', 'legs', 'reps', 3, 15, 45, { loads: [],
    setup: 'Lie on your back with bent knees and your feet close to your hips.', cues: ['Press your heels into the floor.', 'Lift your hips until your body is straight from knees to shoulders.', 'Squeeze your glutes for a second at the top.'],
    mistake: 'Arching the lower back to get higher.', easier: 'Lift only half way.', harder: 'Use one leg.' }),
  make('calf-raise', 'Calf raise', 'calfRaise', 'legs', 'reps', 3, 15, 30, { loads: ['ankle'],
    setup: 'Stand tall, near a wall if you need balance.', cues: ['Rise onto the balls of your feet.', 'Pause at the top.', 'Lower slowly.'],
    mistake: 'Bouncing. Slow ones work better.', easier: 'Hold a wall.', harder: 'Stand on one leg.' }),
  make('wall-sit', 'Wall sit', 'wallSit', 'legs', 'hold', 3, 30, 45, { loads: ['knee'],
    setup: 'Lean your back against a wall and slide down until your thighs are level.', cues: ['Press your whole back into the wall.', 'Keep your knees above your ankles.', 'Breathe slowly.'],
    mistake: 'Pushing on your thighs with your hands.', easier: 'Sit higher.', harder: 'Hold longer.' }),
  make('step-up', 'Step-up', 'stepUp', 'legs', 'reps', 3, 10, 45, { perSide: true, loads: ['knee'],
    setup: 'Stand in front of a sturdy step or low bench.', cues: ['Put your whole foot on the step.', 'Push through that foot to stand up.', 'Step down slowly.'],
    mistake: 'Jumping off the back foot.', easier: 'Use a lower step.', harder: 'Lift the free knee high at the top.' }),
  make('goblet-squat', 'Goblet squat', 'gobletSquat', 'legs', 'reps', 3, 10, 75, { needs: 'weights', loads: ['knee', 'hip'],
    setup: 'Hold one dumbbell upright at your chest with both hands.', cues: ['Keep the weight close to you.', 'Sit down between your knees.', 'Stand up by pushing the floor away.'],
    mistake: 'Letting the weight pull you forward.', easier: 'Use a lighter weight.', harder: 'Pause at the bottom.' }),
  make('deadlift', 'Dumbbell deadlift', 'deadlift', 'legs', 'reps', 3, 10, 75, { needs: 'weights', loads: ['back', 'hip'],
    setup: 'Stand with a dumbbell in each hand in front of your thighs, knees soft.', cues: ['Push your hips back and keep your back long.', 'Lower the weights along your legs to mid-shin.', 'Stand up by squeezing your glutes.'],
    mistake: 'Rounding your back. Go only as low as you can keep it flat.', easier: 'Lower to the knees only.', harder: 'Take three seconds to lower.' }),

  // Push
  make('chair-dip', 'Chair dip', 'dip', 'push', 'reps', 3, 8, 60, { loads: ['shoulder', 'elbow', 'wrist'],
    setup: 'Hands on the edge of a sturdy chair or step behind you, legs in front.', cues: ['Keep your back close to the edge.', 'Bend your elbows to about 90 degrees.', 'Push up until your arms are straight.'],
    mistake: 'Letting your shoulders rise to your ears.', easier: 'Bend your knees more.', harder: 'Straighten your legs.' }),
  make('shoulder-press', 'Shoulder press', 'press', 'push', 'reps', 3, 10, 75, { needs: 'weights', loads: ['shoulder', 'elbow'],
    setup: 'Stand with a dumbbell at each shoulder, palms forward.', cues: ['Squeeze your glutes and stomach.', 'Press up until your arms are straight.', 'Lower slowly to your shoulders.'],
    mistake: 'Leaning back to finish the rep.', easier: 'Press one arm at a time.', harder: 'Pause at the top.' }),
  make('punches', 'Shadow boxing', 'punch', 'cardio', 'hold', 3, 40, 30, { loads: ['shoulder'],
    setup: 'One foot in front, knees soft, hands at your chin.', cues: ['Punch straight and bring the hand back to your chin.', 'Turn your hips with every punch.', 'Stay light on your feet.'],
    mistake: 'Locking your elbow. Stop just before it is straight.', easier: 'Go slower.', harder: 'Go faster for the last ten seconds.' }),

  // Pull
  make('row', 'Bent-over row', 'row', 'pull', 'reps', 3, 10, 75, { needs: 'weights', loads: ['back', 'elbow'],
    setup: 'Lean forward from your hips with a flat back and a dumbbell in each hand.', cues: ['Pull your elbows back past your ribs.', 'Squeeze your shoulder blades together.', 'Lower until your arms are straight.'],
    mistake: 'Standing up with every rep.', easier: 'Rest one hand on a chair and row with the other.', harder: 'Pause at the top.' }),
  make('curl', 'Biceps curl', 'curl', 'pull', 'reps', 3, 12, 45, { needs: 'weights', loads: ['elbow'],
    setup: 'Stand tall with a dumbbell in each hand, palms forward.', cues: ['Keep your elbows at your sides.', 'Bring the weights to your shoulders.', 'Lower them slowly.'],
    mistake: 'Swinging your body.', easier: 'Use one arm at a time.', harder: 'Take three seconds to lower.' }),
  make('superman', 'Superman', 'superman', 'pull', 'reps', 3, 12, 30, { loads: ['back'],
    setup: 'Lie on your stomach with your arms in front of you.', cues: ['Lift your arms, chest and legs a little.', 'Look at the floor.', 'Hold for a second and lower slowly.'],
    mistake: 'Throwing yourself up. Small and slow is right.', easier: 'Lift one arm and the opposite leg.', harder: 'Hold each one for three seconds.' }),

  // Core
  make('dead-bug', 'Dead bug', 'deadBug', 'core', 'reps', 3, 8, 30, { perSide: true, loads: [],
    setup: 'Lie on your back, arms up, knees bent above your hips.', cues: ['Press your lower back into the floor.', 'Lower one arm and the opposite leg.', 'Come back and change sides.'],
    mistake: 'Letting your back lift off the floor.', easier: 'Move only your legs.', harder: 'Go slower.' }),
  make('side-plank', 'Side plank', 'sidePlank', 'core', 'hold', 2, 25, 30, { perSide: true, loads: ['shoulder', 'wrist'],
    setup: 'Lie on your side and put your hand or forearm under your shoulder.', cues: ['Lift your hips until your body is straight.', 'Push the floor away.', 'Reach the top arm up.'],
    mistake: 'Letting the hips drop or roll back.', easier: 'Keep your lower knee on the floor.', harder: 'Lift the top leg.' }),
  make('sit-up', 'Sit-up', 'situp', 'core', 'reps', 3, 12, 30, { loads: ['back'],
    setup: 'Lie on your back with bent knees and your feet on the floor.', cues: ['Roll up slowly.', 'Reach past your knees.', 'Lower one part of your back at a time.'],
    mistake: 'Pulling on your neck.', easier: 'Lift only your shoulders.', harder: 'Cross your arms on your chest.' }),
  make('mountain-climber', 'Mountain climber', 'mountainClimber', 'core', 'hold', 3, 30, 30, { loads: ['wrist', 'shoulder'],
    setup: 'Start in a push-up position with your hands under your shoulders.', cues: ['Bring one knee towards your chest.', 'Change legs quickly.', 'Keep your hips low.'],
    mistake: 'Bouncing your hips up and down.', easier: 'Step instead of running.', harder: 'Go faster.' }),
  make('bird-dog', 'Bird dog', 'birdDog', 'core', 'reps', 2, 8, 20, { perSide: true, loads: ['wrist'],
    setup: 'Hands under your shoulders and knees under your hips.', cues: ['Reach one arm forward and the opposite leg back.', 'Keep your hips level.', 'Hold for a second, then change.'],
    mistake: 'Lifting the leg too high and arching your back.', easier: 'Move only the leg.', harder: 'Hold for three seconds.' }),

  // Cardio
  make('jumping-jack', 'Jumping jack', 'jumpingJack', 'cardio', 'hold', 3, 40, 20, { loads: ['ankle', 'knee'],
    setup: 'Stand with your feet together and your arms at your sides.', cues: ['Jump your feet out and lift your arms.', 'Land softly.', 'Jump back and keep a steady beat.'],
    mistake: 'Landing on stiff legs.', easier: 'Step out instead of jumping.', harder: 'Go faster.' }),
  make('high-knees', 'High knees', 'highKnees', 'cardio', 'hold', 3, 30, 30, { loads: ['ankle', 'knee'],
    setup: 'Stand tall with room around you.', cues: ['Run on the spot.', 'Lift your knees to hip height.', 'Move your arms with your legs.'],
    mistake: 'Leaning back.', easier: 'March instead.', harder: 'Go faster.' }),
  make('burpee', 'Burpee', 'burpee', 'cardio', 'reps', 3, 8, 60, { loads: ['wrist', 'shoulder', 'knee'],
    setup: 'Stand with your feet as wide as your hips.', cues: ['Put your hands down and step or jump back into a plank.', 'Bring your feet back to your hands.', 'Stand up and jump.'],
    mistake: 'Letting your hips sag in the plank.', easier: 'Step back and leave out the jump.', harder: 'Add a push-up.' }),

  // Mobility
  make('cat-cow', 'Cat and cow', 'catCow', 'mobility', 'reps', 1, 10, 10, { loads: [],
    setup: 'Hands under your shoulders and knees under your hips.', cues: ['Breathe out and round your back.', 'Breathe in and lift your chest.', 'Move slowly from one to the other.'],
    mistake: 'Rushing. One breath for each move.', easier: 'Make the movement smaller.', harder: 'Pause at both ends.' }),
  make('cobra', 'Cobra', 'cobra', 'mobility', 'hold', 2, 25, 10, { loads: ['back'],
    setup: 'Lie on your stomach with your hands under your shoulders.', cues: ['Push up gently and keep your hips down.', 'Pull your shoulders away from your ears.', 'Breathe into your chest.'],
    mistake: 'Pushing into pain in your lower back.', easier: 'Stay on your forearms.', harder: 'Straighten your arms more.' }),
  make('down-dog', 'Downward dog', 'downDog', 'mobility', 'hold', 2, 30, 10, { loads: ['wrist', 'shoulder'],
    setup: 'From hands and knees, lift your hips up and back.', cues: ['Push the floor away.', 'Bend your knees if your back rounds.', 'Let your head hang.'],
    mistake: 'Forcing your heels to the floor.', easier: 'Keep your knees bent.', harder: 'Straighten your legs.' }),
  make('child-pose', 'Child’s pose', 'childPose', 'mobility', 'hold', 1, 45, 10, { loads: [],
    setup: 'Kneel, sit back on your heels and reach forward.', cues: ['Rest your forehead on the floor.', 'Reach your hands away from you.', 'Breathe slowly.'],
    mistake: 'Holding your breath.', easier: 'Put a pillow under your hips.', harder: 'Walk your hands to each side.' }),
];

const EXTRA = new Map(EXERCISES.map((e) => [e.id, e]));

/** Any exercise that can be recorded: a ladder step or one of the extra ones. */
export function findExercise(id: string): { step: Step; ladder: Ladder | null; extra: Exercise | null } | null {
  const extra = EXTRA.get(id);
  if (extra) return { step: extra, ladder: null, extra };
  const found = findStep(id);
  return found ? { step: found.step, ladder: found.ladder, extra: null } : null;
}

const LADDER_KINDS: Record<LadderId, Kind> = { push: 'push', pull: 'pull', legs: 'legs', core: 'core', balance: 'mobility', mobility: 'mobility', engine: 'cardio', handstand: 'skill', skateboard: 'skill', katana: 'skill' };
export function kindOf(id: string): Kind {
  const found = findExercise(id);
  return found?.extra?.kind ?? (found?.ladder ? LADDER_KINDS[found.ladder.id] : 'skill');
}
export const KIND_NAMES: Record<Kind, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', cardio: 'Cardio', mobility: 'Mobility', skill: 'Skill' };
