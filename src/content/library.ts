import { comboMove, READY, type Style } from './combos';
import { LADDERS, type BodyPart, type Equipment, type Ladder, type LadderId, type LevelIndex, type Rule, type Step } from './path';

export type CategoryId = 'combos' | 'calisthenics' | 'strength' | 'skating' | 'running' | 'walking' | 'cycling' | 'mobility' | 'balance' | 'flexibility' | 'yoga' | 'spins';

export const CATEGORIES: { id: CategoryId; title: string; summary: string; move: Step['move'] }[] = [
  { id: 'combos', title: 'Combos', summary: 'Two or more skills at once, or in a row without a break.', move: 'skateJuggle' },
  { id: 'calisthenics', title: 'Calisthenics', summary: 'Strength with your own body.', move: 'pushup' },
  { id: 'strength', title: 'Strength', summary: 'Lifts with dumbbells, a barbell or anything heavy.', move: 'deadlift' },
  { id: 'skating', title: 'Skating', summary: 'Sessions with GPS, and tricks counted by clean landings.', move: 'ollie' },
  { id: 'running', title: 'Running', summary: 'Recorded with GPS, or typed in by hand.', move: 'run' },
  { id: 'walking', title: 'Walking', summary: 'Distance, pace and route, counted apart from your runs.', move: 'walk' },
  { id: 'cycling', title: 'Cycling', summary: 'Rides with distance, speed and climbing.', move: 'ride' },
  { id: 'mobility', title: 'Mobility', summary: 'Range you can control.', move: 'deepSquat' },
  { id: 'balance', title: 'Balance and coordination', summary: 'Steady feet and quick hands.', move: 'airplane' },
  { id: 'flexibility', title: 'Flexibility', summary: 'Longer stretches, held while you breathe.', move: 'seatedFold' },
  { id: 'yoga', title: 'Yoga', summary: 'Poses, short sessions and calm breathing.', move: 'tree' },
  { id: 'spins', title: 'Spins and rotations', summary: 'Sword, staff and body rotations.', move: 'spin' },
];

/** What an exercise mainly trains. */
export type Kind = 'push' | 'pull' | 'legs' | 'core' | 'cardio' | 'mobility' | 'skill';
export const KIND_NAMES: Record<Kind, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', cardio: 'Cardio', mobility: 'Mobility', skill: 'Skill' };

/** Everything that can be trained and recorded: ladder steps, library exercises and the user's own. */
export type Exercise = Pick<Step, 'id' | 'title' | 'move' | 'measure' | 'rule' | 'perSide' | 'needs' | 'loads' | 'caution'>
  & Partial<Pick<Step, 'setup' | 'mistake' | 'easier' | 'harder'>> & {
    cues: readonly string[];
    category: CategoryId;
    level: LevelIndex;
    /** Each set also records a weight in kilograms. */
    weighted?: boolean;
    /** Belongs in the Skills tab and moves through the five stages. */
    skill: boolean;
    /** The ladder this is a step of. */
    ladder?: LadderId;
    /** The ladder that rests when this was trained, for exercises that are not on one. */
    area?: LadderId;
    /** Set only when the ladder, the area and the category don't say it. */
    kind?: Kind;
    /** Seconds of rest after a set, when it is not the usual 60 or 90. */
    rest?: number;
    /** Seconds for one repetition, when it is not the usual four. */
    repSeconds?: number;
    /** The Sanskrit name. It makes an exercise a yoga pose, whatever its category. */
    asana?: string;
    /** Left out with a health condition, although it is light work. */
    doctorFirst?: boolean;
    /** Only breathing or lying down. It doesn't make a training day. */
    restful?: boolean;
    /** A combo: the exercises it is made of, and whether they go at the same time or in a row. */
    parts?: readonly string[];
    style?: Style;
    /** Everything a combo needs and every ladder it trains. Read them with `needsOf` and `areasOf`. */
    gear?: readonly Equipment[];
    areas?: readonly LadderId[];
    own?: boolean;
    /** Removed by the user. Kept so old sessions still have a name. */
    deleted?: boolean;
  };

/** All the equipment an exercise needs. */
export const needsOf = (e: Pick<Exercise, 'needs' | 'gear'>): readonly Equipment[] => e.gear ?? (e.needs ? [e.needs] : []);
/** Every ladder that has been trained once this was done. */
export const areasOf = (e: Pick<Exercise, 'ladder' | 'area' | 'areas'>): readonly LadderId[] => { const one = e.ladder ?? e.area; return e.areas ?? (one ? [one] : []); };

const LADDER_CATEGORY: Record<LadderId, CategoryId> = {
  push: 'calisthenics', pull: 'calisthenics', legs: 'calisthenics', core: 'calisthenics', handstand: 'calisthenics',
  balance: 'balance', mobility: 'mobility', engine: 'running', skateboard: 'skating', katana: 'spins',
};

const LADDER_KIND: Record<LadderId, Kind> = {
  push: 'push', pull: 'pull', legs: 'legs', core: 'core', balance: 'mobility', mobility: 'mobility', engine: 'cardio', handstand: 'skill', skateboard: 'skill', katana: 'skill',
};
const CATEGORY_KIND: Record<CategoryId, Kind> = {
  combos: 'skill',
  calisthenics: 'push', strength: 'pull', skating: 'skill', running: 'cardio', walking: 'mobility', cycling: 'cardio', mobility: 'mobility', balance: 'mobility', flexibility: 'mobility', yoga: 'mobility', spins: 'skill',
};
export const kindOf = (e: Pick<Exercise, 'kind' | 'ladder' | 'area' | 'category'>): Kind => {
  const ladder = e.ladder ?? e.area;
  return e.kind ?? (ladder ? LADDER_KIND[ladder] : CATEGORY_KIND[e.category]);
};

/** Whether an exercise is listed in a category. Yoga poses may have another home too. */
export const inCategory = (e: Pick<Exercise, 'category' | 'asana'>, id: CategoryId) => e.category === id || (id === 'yoga' && !!e.asana);

/** Whether a search finds an exercise: by its name, its Sanskrit name, or "yoga" for every pose. */
export function answersTo(e: Pick<Exercise, 'title' | 'category' | 'asana'>, search: string): boolean {
  const words = search.trim().toLowerCase();
  return [e.title, e.asana ?? '', inCategory(e, 'yoga') ? 'yoga' : ''].some((name) => name.toLowerCase().includes(words));
}

type Entry = Omit<Exercise, 'skill' | 'own' | 'deleted' | 'ladder'> & Required<Pick<Step, 'setup' | 'mistake' | 'easier' | 'harder'>> & { skill?: boolean };

const HELMET = 'Helmet and wrist guards, every time.';
const LIFT = 'Learn it with an empty bar or a light dumbbell first.';

/** Exercises beside the ladders. Tricks count clean tries, lifts count reps with a weight. */
const ENTRIES: Entry[] = [
  // Calisthenics
  { id: 'cal-chin-up', title: 'Chin-up', category: 'calisthenics', level: 1, area: 'pull', move: 'pullup', measure: 'reps', rule: { sets: 3, amount: 5, days: 3 }, needs: 'bar', loads: ['shoulder', 'elbow'],
    setup: 'Hold the bar with your palms facing you, hands at shoulder width.', cues: ['Start from straight arms.', 'Pull your elbows to your ribs.', 'Lower for two full seconds.'],
    mistake: 'Stopping half way down.', easier: 'Jump to the top and lower slowly.', harder: 'Pause with your chin over the bar.' },
  { id: 'cal-dip', title: 'Dip', category: 'calisthenics', level: 1, area: 'push', move: 'dip', measure: 'reps', rule: { sets: 3, amount: 8, days: 3 }, loads: ['shoulder', 'elbow', 'wrist'],
    setup: 'Use parallel bars, or two heavy chairs that cannot slide. Hold yourself up on straight arms.', cues: ['Lean forward a little.', 'Go down until your upper arms are level.', 'Push until your arms are straight.'],
    mistake: 'Sinking so deep that the shoulders roll forward.', easier: 'Keep your feet on the floor and help a little.', harder: 'Pause at the bottom.', caution: 'Test the bars or chairs with your full weight first.' },
  { id: 'cal-diamond', title: 'Diamond push-up', category: 'calisthenics', level: 1, area: 'push', move: 'pushup', measure: 'reps', rule: { sets: 3, amount: 10, days: 3 }, loads: ['wrist', 'shoulder', 'elbow'],
    setup: 'Start in a push-up with your thumbs and first fingers touching under your chest.', cues: ['Keep your elbows close.', 'Chest to your hands.', 'Move as one straight line.'],
    mistake: 'Letting the elbows open wide.', easier: 'Put your knees on the floor.', harder: 'Raise your feet.' },
  { id: 'cal-lunge', title: 'Lunge', category: 'calisthenics', level: 0, area: 'legs', move: 'splitSquat', measure: 'reps', rule: { sets: 3, amount: 10, days: 3 }, perSide: true, loads: ['knee', 'hip'],
    setup: 'Stand tall. Step forward far enough that both knees can bend to a right angle.', cues: ['Lower straight down.', 'Keep your front heel on the floor.', 'Push back to standing.'],
    mistake: 'Taking such a short step that the front heel lifts.', easier: 'Step backwards instead.', harder: 'Hold a weight in each hand.' },
  { id: 'cal-jump-squat', title: 'Jump squat', category: 'calisthenics', level: 1, area: 'legs', move: 'jumpSquat', measure: 'reps', rule: { sets: 3, amount: 10, days: 3 }, loads: ['knee', 'shin', 'ankle', 'hip'],
    setup: 'Use a floor that is not slippery. Squat to the depth you can control.', cues: ['Swing your arms up.', 'Land softly on your whole foot.', 'Settle before the next jump.'],
    mistake: 'Landing with stiff legs.', easier: 'Rise fast without leaving the floor.', harder: 'Jump onto a low, solid step.' },
  { id: 'cal-burpee', title: 'Burpee', category: 'calisthenics', level: 1, kind: 'cardio', move: 'burpee', measure: 'reps', rule: { sets: 3, amount: 10, days: 3 }, loads: ['wrist', 'shoulder', 'knee', 'shin', 'ankle'],
    setup: 'Start standing with space in front of you and behind you.', cues: ['Hands down, jump back to a plank.', 'Jump your feet to your hands.', 'Stand up and jump.'],
    mistake: 'Letting the hips sag in the plank.', easier: 'Step back and forward, and leave out the jump.', harder: 'Add a push-up at the bottom.' },
  { id: 'cal-glute-bridge', title: 'Glute bridge', category: 'calisthenics', level: 0, area: 'legs', rest: 45, move: 'gluteBridge', measure: 'reps', rule: { sets: 3, amount: 15, days: 3 }, loads: [],
    setup: 'Lie on your back with bent knees and your feet close to your hips.', cues: ['Press your heels into the floor.', 'Lift your hips until your body is straight from knees to shoulders.', 'Squeeze your glutes for a second at the top.'],
    mistake: 'Arching the lower back to get higher.', easier: 'Lift only half way.', harder: 'Use one leg.' },
  { id: 'cal-calf-raise', title: 'Calf raise', category: 'calisthenics', level: 0, area: 'legs', rest: 30, move: 'calfRaise', measure: 'reps', rule: { sets: 3, amount: 15, days: 3 }, loads: ['shin', 'ankle'],
    setup: 'Stand tall, near a wall if you need balance.', cues: ['Rise onto the balls of your feet.', 'Pause at the top.', 'Lower slowly.'],
    mistake: 'Bouncing. Slow ones work better.', easier: 'Hold a wall.', harder: 'Stand on one leg.' },
  { id: 'cal-wall-sit', title: 'Wall sit', category: 'calisthenics', level: 0, area: 'legs', rest: 45, move: 'wallSit', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, loads: ['knee'],
    setup: 'Lean your back against a wall and slide down until your thighs are level.', cues: ['Press your whole back into the wall.', 'Keep your knees above your ankles.', 'Breathe slowly.'],
    mistake: 'Pushing on your thighs with your hands.', easier: 'Sit higher.', harder: 'Hold longer.' },
  { id: 'cal-step-up', title: 'Step-up', category: 'calisthenics', level: 0, area: 'legs', rest: 45, move: 'stepUp', measure: 'reps', rule: { sets: 3, amount: 10, days: 3 }, perSide: true, loads: ['knee'],
    setup: 'Stand in front of a sturdy step or low bench.', cues: ['Put your whole foot on the step.', 'Push through that foot to stand up.', 'Step down slowly.'],
    mistake: 'Jumping off the back foot.', easier: 'Use a lower step.', harder: 'Lift the free knee high at the top.' },
  { id: 'cal-chair-dip', title: 'Chair dip', category: 'calisthenics', level: 0, area: 'push', rest: 60, move: 'dip', measure: 'reps', rule: { sets: 3, amount: 8, days: 3 }, loads: ['shoulder', 'elbow', 'wrist'],
    setup: 'Hands on the edge of a sturdy chair or step behind you, legs in front.', cues: ['Keep your back close to the edge.', 'Bend your elbows to about 90 degrees.', 'Push up until your arms are straight.'],
    mistake: 'Letting your shoulders rise to your ears.', easier: 'Bend your knees more.', harder: 'Straighten your legs.' },
  { id: 'cal-boxing', title: 'Shadow boxing', category: 'calisthenics', level: 0, kind: 'cardio', rest: 30, move: 'punch', measure: 'hold', rule: { sets: 3, amount: 40, days: 3 }, loads: ['wrist', 'elbow', 'shoulder'],
    setup: 'One foot in front, knees soft, hands at your chin.', cues: ['Punch straight and bring the hand back to your chin.', 'Turn your hips with every punch.', 'Stay light on your feet.'],
    mistake: 'Locking your elbow. Stop just before it is straight.', easier: 'Go slower.', harder: 'Go faster for the last ten seconds.' },
  { id: 'cal-superman', title: 'Superman', category: 'calisthenics', level: 0, area: 'core', rest: 30, move: 'superman', measure: 'reps', rule: { sets: 3, amount: 12, days: 3 }, loads: ['back'],
    setup: 'Lie on your stomach with your arms in front of you.', cues: ['Lift your arms, chest and legs a little.', 'Look at the floor.', 'Hold for a second and lower slowly.'],
    mistake: 'Throwing yourself up. Small and slow is right.', easier: 'Lift one arm and the opposite leg.', harder: 'Hold each one for three seconds.' },
  { id: 'cal-dead-bug', title: 'Dead bug', category: 'calisthenics', level: 0, area: 'core', rest: 30, move: 'deadBug', measure: 'reps', rule: { sets: 3, amount: 8, days: 3 }, perSide: true, loads: [],
    setup: 'Lie on your back, arms up, knees bent above your hips.', cues: ['Press your lower back into the floor.', 'Lower one arm and the opposite leg.', 'Come back and change sides.'],
    mistake: 'Letting your back lift off the floor.', easier: 'Move only your legs.', harder: 'Go slower.' },
  { id: 'cal-side-plank', title: 'Side plank', category: 'calisthenics', level: 1, area: 'core', rest: 30, move: 'sidePlank', measure: 'hold', rule: { sets: 2, amount: 25, days: 3 }, perSide: true, loads: ['shoulder', 'wrist'],
    setup: 'Lie on your side and put your hand or forearm under your shoulder.', cues: ['Lift your hips until your body is straight.', 'Push the floor away.', 'Reach the top arm up.'],
    mistake: 'Letting the hips drop or roll back.', easier: 'Keep your lower knee on the floor.', harder: 'Lift the top leg.' },
  { id: 'cal-sit-up', title: 'Sit-up', category: 'calisthenics', level: 0, area: 'core', rest: 30, move: 'situp', measure: 'reps', rule: { sets: 3, amount: 12, days: 3 }, loads: ['back'],
    setup: 'Lie on your back with bent knees and your feet on the floor.', cues: ['Roll up slowly.', 'Reach past your knees.', 'Lower one part of your back at a time.'],
    mistake: 'Pulling on your neck.', easier: 'Lift only your shoulders.', harder: 'Cross your arms on your chest.' },
  { id: 'cal-climber', title: 'Mountain climber', category: 'calisthenics', level: 1, kind: 'cardio', area: 'core', rest: 30, move: 'mountainClimber', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, loads: ['wrist', 'shoulder', 'hip', 'knee', 'ankle'],
    setup: 'Start in a push-up position with your hands under your shoulders.', cues: ['Bring one knee towards your chest.', 'Change legs quickly.', 'Keep your hips low.'],
    mistake: 'Bouncing your hips up and down.', easier: 'Step instead of running.', harder: 'Go faster.' },
  { id: 'cal-bird-dog', title: 'Bird dog', category: 'calisthenics', level: 0, area: 'core', rest: 20, move: 'birdDog', measure: 'reps', rule: { sets: 2, amount: 8, days: 3 }, perSide: true, loads: ['wrist'],
    setup: 'Hands under your shoulders and knees under your hips.', cues: ['Reach one arm forward and the opposite leg back.', 'Keep your hips level.', 'Hold for a second, then change.'],
    mistake: 'Lifting the leg too high and arching your back.', easier: 'Move only the leg.', harder: 'Hold for three seconds.' },
  { id: 'cal-jumping-jack', title: 'Jumping jack', category: 'calisthenics', level: 0, kind: 'cardio', rest: 20, move: 'jumpingJack', measure: 'hold', rule: { sets: 3, amount: 40, days: 3 }, loads: ['shin', 'ankle', 'knee'],
    setup: 'Stand with your feet together and your arms at your sides.', cues: ['Jump your feet out and lift your arms.', 'Land softly.', 'Jump back and keep a steady beat.'],
    mistake: 'Landing on stiff legs.', easier: 'Step out instead of jumping.', harder: 'Go faster.' },
  { id: 'cal-high-knees', title: 'High knees', category: 'calisthenics', level: 0, kind: 'cardio', rest: 30, move: 'highKnees', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, loads: ['shin', 'ankle', 'knee'],
    setup: 'Stand tall with room around you.', cues: ['Run on the spot.', 'Lift your knees to hip height.', 'Move your arms with your legs.'],
    mistake: 'Leaning back.', easier: 'March instead.', harder: 'Go faster.' },
  // Strength
  { id: 'str-goblet-squat', title: 'Goblet squat', category: 'strength', level: 0, area: 'legs', move: 'gobletSquat', measure: 'reps', weighted: true, rule: { sets: 3, amount: 10, days: 3 }, needs: 'weights', loads: ['knee', 'hip'],
    setup: 'Hold one dumbbell upright against your chest. Feet a little wider than your hips.', cues: ['Sit down between your knees.', 'Keep your chest up.', 'Push the floor away.'],
    mistake: 'Letting the weight pull you forward.', easier: 'Squat to a chair.', harder: 'Pause for two seconds at the bottom.' },
  { id: 'str-back-squat', title: 'Back squat', category: 'strength', level: 2, area: 'legs', move: 'squat', measure: 'reps', weighted: true, rule: { sets: 3, amount: 5, days: 3 }, needs: 'weights', loads: ['knee', 'hip', 'back'],
    setup: 'Rest the bar across your upper back, not on your neck. Set the safety bars just below your lowest point.', cues: ['Take a full breath first.', 'Hips and knees bend together.', 'Drive up through your whole foot.'],
    mistake: 'Letting the knees fall inward.', easier: 'Do goblet squats.', harder: 'Add 2.5 kg when every rep is clean.', caution: 'Use safety bars, or have someone beside you.' },
  { id: 'str-romanian', title: 'Romanian deadlift', category: 'strength', level: 1, area: 'legs', move: 'deadlift', measure: 'reps', weighted: true, rule: { sets: 3, amount: 8, days: 3 }, needs: 'weights', loads: ['back', 'hip'],
    setup: 'Stand tall with the weight against your thighs and your knees slightly bent.', cues: ['Push your hips back.', 'Slide the weight down your legs.', 'Stop when your back wants to round.'],
    mistake: 'Bending the knees more and more instead of the hips.', easier: 'Practise with a stick along your back.', harder: 'Do it on one leg.', caution: LIFT },
  { id: 'str-deadlift', title: 'Deadlift', category: 'strength', level: 2, area: 'legs', move: 'deadlift', measure: 'reps', weighted: true, rule: { sets: 3, amount: 5, days: 3 }, needs: 'weights', loads: ['back', 'hip', 'knee'],
    setup: 'The bar starts over the middle of your feet. Hold it just outside your legs.', cues: ['Pull the slack out of the bar.', 'Push the floor away.', 'Finish tall, without leaning back.'],
    mistake: 'Jerking the bar off the floor with a round back.', easier: 'Start with the bar on blocks.', harder: 'Add 2.5 kg when every rep is clean.', caution: LIFT },
  { id: 'str-bench', title: 'Bench press', category: 'strength', level: 1, area: 'push', move: 'bench', measure: 'reps', weighted: true, rule: { sets: 3, amount: 8, days: 3 }, needs: 'weights', loads: ['shoulder', 'elbow', 'wrist'],
    setup: 'Lie with your eyes under the bar and your feet flat on the floor.', cues: ['Pull your shoulder blades together.', 'Lower to your lower chest.', 'Press up and slightly back.'],
    mistake: 'Bouncing the bar off the chest.', easier: 'Use dumbbells, or do push-ups.', harder: 'Pause with the bar on your chest.', caution: 'Never bench heavy alone without safety bars.' },
  { id: 'str-press', title: 'Overhead press', category: 'strength', level: 1, area: 'push', move: 'press', measure: 'reps', weighted: true, rule: { sets: 3, amount: 8, days: 3 }, needs: 'weights', loads: ['shoulder', 'elbow', 'back'],
    setup: 'Hold the weight at your shoulders with your elbows under your hands.', cues: ['Squeeze your legs and glutes.', 'Press straight up past your face.', 'Finish with your arms by your ears.'],
    mistake: 'Leaning back to push the weight up.', easier: 'Sit down, or press one arm at a time.', harder: 'Lower for three seconds.' },
  { id: 'str-row', title: 'Bent-over row', category: 'strength', level: 1, area: 'pull', move: 'row', measure: 'reps', weighted: true, rule: { sets: 3, amount: 8, days: 3 }, needs: 'weights', loads: ['back', 'elbow'],
    setup: 'Push your hips back until your chest faces the floor. Let the weight hang.', cues: ['Keep your back long and still.', 'Pull your elbows to your hips.', 'Lower without dropping.'],
    mistake: 'Standing up a little on every rep.', easier: 'Row one dumbbell with a hand on a bench.', harder: 'Pause with the weight at your ribs.' },
  { id: 'str-curl', title: 'Biceps curl', category: 'strength', level: 0, kind: 'pull', rest: 60, move: 'curl', measure: 'reps', weighted: true, rule: { sets: 3, amount: 10, days: 3 }, needs: 'weights', loads: ['elbow', 'wrist'],
    setup: 'Stand tall with your elbows at your sides and your palms forward.', cues: ['Keep your elbows still.', 'Curl without swinging.', 'Lower all the way.'],
    mistake: 'Using the back to swing the weight.', easier: 'Lean against a wall.', harder: 'Lower for four seconds.' },
  { id: 'str-carry', title: 'Farmer’s carry', category: 'strength', level: 0, kind: 'legs', move: 'carry', measure: 'distance', weighted: true, rule: { sets: 3, amount: 40, days: 3 }, needs: 'weights', loads: ['back', 'shoulder', 'wrist'],
    setup: 'Hold the same weight in each hand. Full water cans work well.', cues: ['Stand as tall as you can.', 'Take short, quiet steps.', 'Keep your shoulders level.'],
    mistake: 'Leaning to one side.', easier: 'Walk a shorter way.', harder: 'Carry a weight on one side only.' },
  // Skating
  { id: 'sk8-cruise', title: 'Free skate', category: 'skating', level: 0, area: 'skateboard', move: 'skate', measure: 'hold', rule: { sets: 1, amount: 1800, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
    setup: 'Choose a smooth, quiet place. This records the time you spend rolling.', cues: ['Stay loose in your knees.', 'Look where you want to go.', 'Try both directions.'],
    mistake: 'Looking down at the board.', easier: 'Skate for ten minutes.', harder: 'Ride switch for part of it.', caution: HELMET },
  { id: 'sk8-kickturn', title: 'Kickturn', category: 'skating', level: 0, area: 'skateboard', skill: true, move: 'skate', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 7, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
    setup: 'Roll slowly. Press lightly on the tail and turn the nose a quarter turn.', cues: ['Turn your shoulders first.', 'Lift the nose only a little.', 'Put it down facing the new way.'],
    mistake: 'Leaning back over the tail.', easier: 'Practise standing still.', harder: 'Turn half way round.', caution: HELMET },
  { id: 'sk8-drop-in', title: 'Drop in', category: 'skating', level: 1, area: 'skateboard', skill: true, move: 'skate', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 7, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee', 'wrist'],
    setup: 'Start on the lowest ramp you can find, with the tail on the edge.', cues: ['Commit your weight to the front foot.', 'Stamp the front wheels down.', 'Bend your knees and ride away.'],
    mistake: 'Holding back and slipping out behind the board.', easier: 'Hold a friend’s hand for the first tries.', harder: 'Use a higher ramp.', caution: 'Full pads and a helmet. Have someone with you.' },
  { id: 'sk8-shove-it', title: 'Pop shove-it', category: 'skating', level: 2, area: 'skateboard', skill: true, move: 'ollie', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 5, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
    setup: 'Ollie stance, with your back toes near the edge of the tail.', cues: ['Scoop the tail behind you.', 'Jump up, not back.', 'Watch for the bolts and land on them.'],
    mistake: 'Jumping away from the board.', easier: 'Spin it without the pop.', harder: 'Do it at a higher speed.', caution: HELMET },
  { id: 'sk8-fs-180', title: 'Frontside 180', category: 'skating', level: 2, area: 'skateboard', skill: true, move: 'ollie', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 5, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee', 'hip'],
    setup: 'Roll slowly in your ollie stance and wind your shoulders the other way first.', cues: ['Open your shoulders as you pop.', 'Let your hips and the board follow.', 'Land rolling backwards, knees bent.'],
    mistake: 'Turning only the board and not the body.', easier: 'Turn the last part on the front wheels.', harder: 'Do it over a small stick.', caution: HELMET },
  { id: 'sk8-heelflip', title: 'Heelflip', category: 'skating', level: 3, area: 'skateboard', skill: true, move: 'ollie', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 3, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
    setup: 'Ollie stance, with the toes of your front foot over the edge.', cues: ['Ollie first, then kick out with your heel.', 'Stay over the board.', 'Catch it with your front foot.'],
    mistake: 'Kicking forward so the board flies away.', easier: 'Land with one foot and learn the flip.', harder: 'Do it at a higher speed.', caution: HELMET },
  { id: 'sk8-50-50', title: '50-50 grind', category: 'skating', level: 3, area: 'skateboard', skill: true, move: 'ollie', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 4, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee', 'wrist'],
    setup: 'Use a low, smooth ledge. Roll beside it, almost parallel.', cues: ['Ollie a little higher than the ledge.', 'Land with both trucks on it.', 'Lift the front to come off.'],
    mistake: 'Coming in at a steep angle.', easier: 'Step onto the ledge with the board first.', harder: 'Use a longer ledge.', caution: HELMET },
  // Running
  { id: 'run-easy', title: 'Easy run', category: 'running', level: 0, area: 'engine', move: 'run', measure: 'distance', rule: { sets: 1, amount: 3000, days: 3 }, loads: ['knee', 'shin', 'ankle', 'hip'],
    setup: 'Run at a pace where you can still talk in full sentences.', cues: ['Relax your shoulders.', 'Take short, quick steps.', 'Finish with something left.'],
    mistake: 'Running every run too fast.', easier: 'Walk for a minute whenever you need to.', harder: 'Add half a kilometre each week.' },
  { id: 'run-tempo', title: 'Tempo run', category: 'running', level: 2, area: 'engine', move: 'run', measure: 'distance', rule: { sets: 1, amount: 4000, days: 3 }, loads: ['knee', 'shin', 'ankle', 'hip'],
    setup: 'Warm up for ten minutes, then hold a pace where you can say only a few words.', cues: ['Settle into one steady rhythm.', 'Breathe deep and low.', 'Keep the last kilometre as fast as the first.'],
    mistake: 'Starting too fast and fading.', easier: 'Split it into two halves with a short jog.', harder: 'Go one kilometre further.' },
  { id: 'run-long', title: 'Long run', category: 'running', level: 1, area: 'engine', move: 'run', measure: 'distance', rule: { sets: 1, amount: 8000, days: 3 }, loads: ['knee', 'shin', 'ankle', 'hip'],
    setup: 'The slowest run of your week. Take water on a warm day.', cues: ['Start slower than feels right.', 'Keep your shoulders loose.', 'Walk for a minute whenever you need to.'],
    mistake: 'Running it as fast as your short runs.', easier: 'Cut it by a third.', harder: 'Add one kilometre next week.' },
  { id: 'run-sprint', title: '100 m sprint', category: 'running', level: 2, area: 'engine', move: 'run', measure: 'distance', rule: { sets: 6, amount: 100, days: 3 }, loads: ['knee', 'shin', 'ankle', 'hip'],
    setup: 'Warm up well with easy running and a few faster strides. Rest two minutes between sprints.', cues: ['Run tall.', 'Drive your arms straight back.', 'Slow down gradually at the end.'],
    mistake: 'Sprinting without a warm-up.', easier: 'Run at three quarters of your top speed.', harder: 'Sprint up a gentle hill.' },
  // Walking and cycling
  { id: 'walk-easy', title: 'Walk', category: 'walking', level: 0, move: 'walk', measure: 'distance', rule: { sets: 1, amount: 3000, days: 3 }, loads: ['shin', 'ankle'],
    setup: 'Walk at a pace that makes you breathe a little deeper.', cues: ['Look ahead, not at your feet.', 'Let your arms swing.', 'Roll from heel to toe.'],
    mistake: 'Taking very long steps to go faster.', easier: 'Take a shorter, flat way.', harder: 'Walk faster, or up a hill.' },
  { id: 'ride-easy', title: 'Bike ride', category: 'cycling', level: 0, move: 'ride', measure: 'distance', rule: { sets: 1, amount: 10000, days: 3 }, loads: ['knee', 'hip'],
    setup: 'Set the saddle so your knee stays slightly bent when the pedal is at the bottom.', cues: ['Pedal lightly and quickly.', 'Keep your elbows soft.', 'Look well ahead.'],
    mistake: 'Pushing a heavy gear slowly, which strains your knees.', easier: 'Ride on flat ground in an easy gear.', harder: 'Ride further, or add a hill.', caution: 'Wear a helmet, and use lights in the dark.' },
  // Mobility
  { id: 'mob-pass-through', title: 'Shoulder pass-through', category: 'mobility', level: 0, area: 'mobility', move: 'reach', measure: 'reps', rule: { sets: 2, amount: 10, days: 3 }, loads: ['shoulder'],
    setup: 'Hold a stick or a towel with a very wide grip.', cues: ['Lift it over your head and behind you.', 'Keep your arms straight.', 'Keep your ribs down.'],
    mistake: 'Bending the elbows to get past the tight spot.', easier: 'Hold it wider.', harder: 'Move your hands a finger closer.' },
  { id: 'mob-leg-swing', title: 'Leg swing', category: 'mobility', level: 0, area: 'mobility', move: 'swing', measure: 'reps', rule: { sets: 2, amount: 12, days: 3 }, perSide: true, loads: ['hip'],
    setup: 'Stand next to a wall and hold it lightly. Good before running and skating.', cues: ['Stay tall.', 'Swing from the hip.', 'Let the height grow slowly.'],
    mistake: 'Throwing the leg and bending the back.', easier: 'Make small swings.', harder: 'Let go of the wall.' },
  { id: 'mob-cat-cow', title: 'Cat and cow', asana: 'Marjaryasana', category: 'mobility', level: 0, area: 'mobility', rest: 10, move: 'catCow', measure: 'reps', rule: { sets: 1, amount: 10, days: 3 }, loads: ['wrist', 'knee'],
    setup: 'Hands under your shoulders and knees under your hips.', cues: ['Breathe out and round your back.', 'Breathe in and lift your chest.', 'Move slowly from one to the other.'],
    mistake: 'Rushing. One breath for each move.', easier: 'Make the movement smaller.', harder: 'Pause at both ends.' },
  { id: 'mob-cobra', title: 'Cobra', asana: 'Bhujangasana', category: 'mobility', level: 0, area: 'mobility', rest: 10, move: 'cobra', measure: 'hold', rule: { sets: 2, amount: 25, days: 3 }, loads: ['back'], doctorFirst: true,
    setup: 'Lie on your stomach with your hands under your shoulders.', cues: ['Push up gently and keep your hips down.', 'Pull your shoulders away from your ears.', 'Breathe into your chest.'],
    mistake: 'Pushing into pain in your lower back.', easier: 'Stay on your forearms.', harder: 'Straighten your arms more.', caution: 'Leave this out during a pregnancy.' },
  { id: 'mob-down-dog', title: 'Downward dog', asana: 'Adho Mukha Svanasana', category: 'mobility', level: 0, area: 'mobility', rest: 10, move: 'downDog', measure: 'hold', rule: { sets: 2, amount: 30, days: 3 }, loads: ['wrist', 'shoulder', 'shin', 'ankle'], doctorFirst: true,
    setup: 'From hands and knees, lift your hips up and back.', cues: ['Push the floor away.', 'Bend your knees if your back rounds.', 'Let your head hang.'],
    mistake: 'Forcing your heels to the floor.', easier: 'Keep your knees bent.', harder: 'Straighten your legs.', caution: 'Ask your doctor first if you have glaucoma or high blood pressure. Come up slowly.' },
  { id: 'mob-child-pose', title: 'Child’s pose', asana: 'Balasana', category: 'mobility', level: 0, area: 'mobility', rest: 10, move: 'childPose', measure: 'hold', rule: { sets: 1, amount: 45, days: 3 }, loads: ['knee', 'ankle'],
    setup: 'Kneel, sit back on your heels and reach forward.', cues: ['Rest your forehead on the floor.', 'Reach your hands away from you.', 'Breathe slowly.'],
    mistake: 'Holding your breath.', easier: 'Put a pillow under your hips.', harder: 'Walk your hands to each side.' },
  // Balance and coordination
  { id: 'bal-rope', title: 'Skipping rope', category: 'balance', level: 0, kind: 'cardio', area: 'balance', move: 'hop', measure: 'hold', rule: { sets: 3, amount: 60, days: 3 }, loads: ['shin', 'ankle', 'knee'],
    setup: 'Stand on the middle of the rope. The handles should reach your armpits.', cues: ['Turn the rope from your wrists.', 'Jump only a few centimetres.', 'Land on the balls of your feet.'],
    mistake: 'Jumping too high.', easier: 'Jump without a rope, with the same rhythm.', harder: 'Change feet on every turn.' },
  { id: 'bal-juggle', title: 'Three-ball juggle', category: 'balance', level: 1, skill: true, move: 'juggle', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 6, days: 3 }, loads: ['wrist', 'elbow', 'shoulder'],
    setup: 'Use three small balls or oranges. A clean try is ten catches in a row.', cues: ['Throw to eye height.', 'Throw the next ball when this one is at its highest.', 'Look at the top, not at your hands.'],
    mistake: 'Passing the ball across instead of throwing it.', easier: 'Learn it with two balls.', harder: 'Aim for thirty catches.' },
  { id: 'bal-hop', title: 'Hop and hold', category: 'balance', level: 1, area: 'balance', move: 'balance', measure: 'reps', rule: { sets: 3, amount: 6, days: 3 }, perSide: true, loads: ['shin', 'ankle', 'knee'],
    setup: 'Hop forward on one leg and stay still for three seconds after each landing.', cues: ['Land softly.', 'Freeze, then breathe.', 'Keep your knee over your toes.'],
    mistake: 'Hopping again before you are steady.', easier: 'Hop on the spot.', harder: 'Hop sideways.' },
  // Flexibility
  { id: 'flex-fold', title: 'Standing forward fold', asana: 'Uttanasana', category: 'flexibility', level: 0, area: 'mobility', move: 'fold', measure: 'hold', rule: { sets: 2, amount: 45, days: 3 }, loads: ['back'], doctorFirst: true,
    setup: 'Stand with your feet at hip width and your knees soft.', cues: ['Fold from your hips.', 'Let your head hang.', 'Breathe out to go lower.'],
    mistake: 'Pulling hard with a round back.', easier: 'Put your hands on a chair.', harder: 'Straighten your knees slowly.', caution: 'Ask your doctor first if you have glaucoma or high blood pressure. Come up slowly.' },
  { id: 'flex-hip', title: 'Hip flexor stretch', category: 'flexibility', level: 0, area: 'mobility', move: 'hipFlexor', measure: 'hold', rule: { sets: 2, amount: 45, days: 3 }, perSide: true, loads: ['knee', 'hip'],
    setup: 'Kneel on one knee with something soft under it, and put the other foot in front.', cues: ['Tuck your tail under first.', 'Then move forward a little.', 'Keep your chest up.'],
    mistake: 'Arching the lower back.', easier: 'Stay more upright.', harder: 'Lift the arm on the kneeling side.' },
  { id: 'flex-seated', title: 'Seated forward fold', asana: 'Paschimottanasana', category: 'flexibility', level: 1, area: 'mobility', move: 'seatedFold', measure: 'hold', rule: { sets: 3, amount: 45, days: 3 }, loads: ['back', 'hip'],
    setup: 'Sit with your legs straight. Sit on a folded towel if your back rounds.', cues: ['Sit tall before you fold.', 'Lead with your chest.', 'Pull your toes towards you.'],
    mistake: 'Reaching for the toes with a round back.', easier: 'Bend your knees a little.', harder: 'Open your legs into a straddle.' },
  { id: 'flex-bridge', title: 'Bridge', asana: 'Chakrasana', category: 'flexibility', level: 2, area: 'mobility', move: 'bridge', measure: 'hold', rule: { sets: 3, amount: 20, days: 3 }, loads: ['back', 'wrist', 'shoulder'],
    setup: 'Lie on your back with your heels near your hips and your hands beside your ears.', cues: ['Push your hips up first.', 'Straighten your arms.', 'Move your chest over your hands.'],
    mistake: 'Bending only in the lower back.', easier: 'Keep your shoulders on the floor and lift your hips.', harder: 'Straighten your legs.' },
  { id: 'flex-middle-split', title: 'Middle split', category: 'flexibility', level: 3, area: 'mobility', move: 'middleSplit', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, loads: ['hip', 'knee'],
    setup: 'Warm up first. Slide your feet apart and hold something for support.', cues: ['Turn your knees up.', 'Push your heels into the floor.', 'Go only as low as you can breathe.'],
    mistake: 'Forcing it cold.', easier: 'Rest your hips against a wall and let your legs open.', harder: 'Take your hands off the support.', caution: 'Stop if you feel a sharp pull inside your thigh.' },
  // Yoga. Seven more poses have their place under mobility and flexibility, and are found by their Sanskrit name.
  { id: 'yoga-mountain', title: 'Mountain pose', asana: 'Tadasana', category: 'yoga', level: 0, rest: 10, move: 'prayer', measure: 'hold', rule: { sets: 1, amount: 30, days: 3 }, loads: [],
    setup: 'Stand with your feet at hip width and your palms together in front of your chest.', cues: ['Spread your weight over both feet.', 'Let your shoulders drop.', 'Breathe in and out through your nose.'],
    mistake: 'Locking your knees.', easier: 'Stand with your back against a wall.', harder: 'Close your eyes and stay still.' },
  { id: 'yoga-sun', title: 'Sun salutation', asana: 'Surya Namaskar', category: 'yoga', level: 1, area: 'mobility', rest: 20, repSeconds: 45, move: 'sunSalutation', measure: 'reps', rule: { sets: 1, amount: 6, days: 3 }, loads: ['wrist', 'shoulder', 'back', 'hip', 'knee', 'shin', 'ankle'], doctorFirst: true,
    setup: 'One round counts as one rep: palms together, reach up, fold, one leg back, plank, cobra, downward dog, the same leg forward, fold, reach up, palms together.', cues: ['One breath for each step.', 'Bend your knees in the folds.', 'Change the leg that steps back in every round.'],
    mistake: 'Rushing, so the breath can’t keep up.', easier: 'Put your knees down in the plank and step instead of jumping.', harder: 'Work up to twelve rounds.', caution: 'Ask your doctor first if you have glaucoma, high blood pressure, a heart condition or a pregnancy.' },
  { id: 'yoga-chair', title: 'Chair pose', asana: 'Utkatasana', category: 'yoga', level: 1, area: 'mobility', kind: 'legs', rest: 15, move: 'chairPose', measure: 'hold', rule: { sets: 2, amount: 30, days: 3 }, loads: ['knee', 'ankle', 'shoulder'],
    setup: 'Stand with your feet close together, sit back as if onto a chair, and reach your arms up.', cues: ['Keep your weight on your heels.', 'Keep your chest up.', 'Breathe, even when your legs burn.'],
    mistake: 'Letting your knees fall inwards.', easier: 'Sit back less and keep your hands at your chest.', harder: 'Sit lower.' },
  { id: 'yoga-tree', title: 'Tree pose', asana: 'Vrikshasana', category: 'yoga', level: 0, area: 'balance', rest: 10, move: 'tree', measure: 'hold', rule: { sets: 1, amount: 30, days: 3 }, perSide: true, loads: ['ankle', 'hip'],
    setup: 'Stand on one leg and put the other foot on the inside of your calf or thigh, never on the knee.', cues: ['Look at one point in front of you.', 'Press your foot and leg together.', 'Reach up when you are steady.'],
    mistake: 'Pressing the foot against the side of your knee.', easier: 'Keep your toes on the floor, or hold a wall.', harder: 'Close your eyes.' },
  { id: 'yoga-warrior-one', title: 'Warrior one', asana: 'Virabhadrasana I', category: 'yoga', level: 1, area: 'mobility', rest: 10, move: 'warriorOne', measure: 'hold', rule: { sets: 1, amount: 30, days: 3 }, perSide: true, loads: ['knee', 'shin', 'ankle', 'hip', 'shoulder'],
    setup: 'Take a long step forward, bend your front knee and turn your back foot slightly out.', cues: ['Turn your hips to the front.', 'Press your back heel down.', 'Reach up through your fingers.'],
    mistake: 'Letting your front knee pass your toes.', easier: 'Take a shorter step.', harder: 'Bend your front knee more.' },
  { id: 'yoga-warrior-two', title: 'Warrior two', asana: 'Virabhadrasana II', category: 'yoga', level: 0, area: 'mobility', rest: 10, move: 'warriorTwo', measure: 'hold', rule: { sets: 1, amount: 30, days: 3 }, perSide: true, loads: ['knee', 'hip', 'shoulder'],
    setup: 'Stand with your feet wide. Turn one foot out, bend that knee, and hold your arms out to the sides.', cues: ['Look over your front hand.', 'Keep your knee over your ankle.', 'Keep your shoulders above your hips.'],
    mistake: 'Leaning over the front leg.', easier: 'Bend your knee less.', harder: 'Bring your thigh level with the floor.' },
  { id: 'yoga-triangle', title: 'Triangle pose', asana: 'Trikonasana', category: 'yoga', level: 1, area: 'mobility', rest: 10, move: 'triangle', measure: 'hold', rule: { sets: 1, amount: 30, days: 3 }, perSide: true, loads: ['back', 'hip'],
    setup: 'Stand with your feet wide and both legs straight. Turn one foot out, then reach over that leg.', cues: ['Reach far to the side before you go down.', 'Rest your hand on your shin.', 'Open your chest to the front.'],
    mistake: 'Dropping forward to reach the floor.', easier: 'Rest your hand on a chair.', harder: 'Look up at your top hand.' },
  { id: 'yoga-butterfly', title: 'Butterfly pose', asana: 'Baddha Konasana', category: 'yoga', level: 0, area: 'mobility', rest: 10, move: 'butterfly', measure: 'hold', rule: { sets: 1, amount: 60, days: 3 }, loads: ['hip', 'knee'],
    setup: 'Sit down, put the soles of your feet together and let your knees open.', cues: ['Sit tall.', 'Hold your feet.', 'Let your knees sink by themselves.'],
    mistake: 'Pushing your knees down with your hands.', easier: 'Sit on a folded blanket.', harder: 'Fold forward with a long back.' },
  { id: 'yoga-twist', title: 'Seated twist', asana: 'Ardha Matsyendrasana', category: 'yoga', level: 1, area: 'mobility', rest: 10, move: 'seatedTwist', measure: 'hold', rule: { sets: 1, amount: 30, days: 3 }, perSide: true, loads: ['back', 'hip', 'knee'], doctorFirst: true,
    setup: 'Sit with your legs straight. Put one foot down outside the other knee, and turn towards the bent leg.', cues: ['Breathe in and grow tall.', 'Breathe out and turn a little more.', 'Turn your head last.'],
    mistake: 'Pulling yourself round with your arm.', easier: 'Hug your knee and turn less.', harder: 'Bend the lower leg too.', caution: 'Leave this out during a pregnancy.' },
  { id: 'yoga-boat', title: 'Boat pose', asana: 'Navasana', category: 'yoga', level: 1, area: 'core', rest: 15, move: 'boat', measure: 'hold', rule: { sets: 2, amount: 20, days: 3 }, loads: ['back', 'hip'], doctorFirst: true,
    setup: 'Sit down, lean back a little, lift your feet and reach your arms forward.', cues: ['Lift your chest.', 'Balance just behind your sitting bones.', 'Keep breathing.'],
    mistake: 'Rounding your lower back.', easier: 'Bend your knees and hold your thighs.', harder: 'Straighten your legs.', caution: 'Leave this out during a pregnancy.' },
  { id: 'yoga-bridge', title: 'Bridge pose', asana: 'Setu Bandhasana', category: 'yoga', level: 0, area: 'mobility', rest: 10, move: 'gluteBridge', measure: 'hold', rule: { sets: 1, amount: 30, days: 3 }, loads: ['back'],
    setup: 'Lie on your back with your knees bent and your feet flat near your hips.', cues: ['Press your feet down and lift your hips.', 'Keep your knees at hip width.', 'Keep your neck still and look up.'],
    mistake: 'Turning your head while your hips are up.', easier: 'Lift your hips only a little.', harder: 'Clasp your hands under your back.' },
  { id: 'yoga-legs-up', title: 'Legs up the wall', asana: 'Viparita Karani', category: 'yoga', level: 0, rest: 10, move: 'legsUp', measure: 'hold', rule: { sets: 1, amount: 120, days: 3 }, loads: [], doctorFirst: true, restful: true,
    setup: 'Sit sideways to a wall, then swing your legs up it and lie back.', cues: ['Let your legs rest against the wall.', 'Let your arms fall open.', 'Breathe slowly into your belly.'],
    mistake: 'Getting up too fast afterwards.', easier: 'Rest your lower legs on a chair.', harder: 'Put a folded blanket under your hips.', caution: 'Ask your doctor first if you have glaucoma, high blood pressure or a pregnancy.' },
  { id: 'yoga-seat', title: 'Easy seat', asana: 'Sukhasana', category: 'yoga', level: 0, rest: 10, move: 'easySeat', measure: 'hold', rule: { sets: 1, amount: 60, days: 3 }, loads: [], restful: true,
    setup: 'Sit with your legs crossed and your hands on your knees. Sit on a cushion or a chair if your knees complain.', cues: ['Sit tall and relax your face.', 'Follow your breath in and out.', 'When your mind wanders, come back to the breath.'],
    mistake: 'Slumping in your lower back.', easier: 'Sit on a chair with both feet on the floor.', harder: 'Count ten slow breaths, then start again.' },
  { id: 'yoga-nostrils', title: 'Alternate nostril breathing', asana: 'Anulom Vilom', category: 'yoga', level: 0, rest: 10, move: 'nostrils', measure: 'hold', rule: { sets: 1, amount: 120, days: 3 }, loads: [], restful: true,
    setup: 'Sit tall. Close your right nostril with your thumb and breathe in through the left.', cues: ['Close the left, open the right and breathe out.', 'Breathe in on the right, then change again.', 'Keep it soft and quiet.'],
    mistake: 'Holding your breath or breathing hard.', easier: 'Breathe slowly through both nostrils.', harder: 'Breathe out twice as long as you breathe in.', caution: 'Breathe normally again if you feel dizzy.' },
  { id: 'yoga-rest', title: 'Resting pose', asana: 'Shavasana', category: 'yoga', level: 0, rest: 0, move: 'corpse', measure: 'hold', rule: { sets: 1, amount: 120, days: 3 }, loads: [], restful: true,
    setup: 'Lie on your back with your arms and legs relaxed and your eyes closed.', cues: ['Let your feet fall open.', 'Relax from your feet up to your face.', 'Do nothing. Just breathe.'],
    mistake: 'Skipping it because it looks like nothing.', easier: 'Put a pillow under your knees. Later in a pregnancy, lie on your side.', harder: 'Stay five minutes without moving.' },
  // Spins and rotations
  { id: 'spin-staff', title: 'Staff figure eight', category: 'spins', level: 1, area: 'katana', skill: true, move: 'staff', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, needs: 'practice_sword', loads: ['wrist', 'shoulder', 'elbow'],
    setup: 'Use a light staff and hold it in the middle. Clear two metres around you.', cues: ['Turn your wrist over at each side.', 'Keep the staff close to your body.', 'Let it swing by its own weight.'],
    mistake: 'Moving the whole arm instead of the wrist.', easier: 'Use two hands.', harder: 'Pass it to the other hand without stopping.' },
  { id: 'spin-turn', title: 'Full turn on one foot', category: 'spins', level: 1, area: 'balance', skill: true, move: 'balance', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 6, days: 3 }, loads: ['ankle', 'knee'],
    setup: 'Wear socks on a smooth floor. A clean try ends still, facing where you started.', cues: ['Look at one point as long as you can.', 'Pull your arms in.', 'Whip your head round last.'],
    mistake: 'Leaning to start the turn.', easier: 'Turn half way.', harder: 'Turn twice.' },
  { id: 'spin-360', title: '360 jump', category: 'spins', level: 2, area: 'legs', skill: true, move: 'hop', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 6, days: 3 }, loads: ['ankle', 'knee'],
    setup: 'Stand on a flat floor with space around you. A clean try lands on both feet, facing forward.', cues: ['Jump up first, then turn.', 'Pull your arms to your chest.', 'Bend your knees to land.'],
    mistake: 'Turning the feet before the jump.', easier: 'Turn half way.', harder: 'Land on one foot.' },
];

/** Two things at the same time are harder than each of them alone. In a row, the hardest one decides. */
export const comboLevel = (style: Style, parts: readonly Pick<Exercise, 'level'>[]) => Math.min(4, Math.max(0, ...parts.map((p) => p.level)) + (style === 'together' ? 1 : 0)) as LevelIndex;

/** Anything on a skateboard, your own tricks too. */
export const onBoard = (e: Pick<Exercise, 'category' | 'needs' | 'gear'>) => e.category === 'skating' || needsOf(e).includes('skateboard');

/** For anything done on a rolling board with busy hands. */
export const ROLLING = 'Wear a helmet and wrist guards, and choose flat, empty ground. If something drops, let it go and step off first.';

const HARD_FIRST: Kind[] = ['legs', 'push', 'pull', 'cardio'];
/** What a combo takes over from its parts, so nothing that hurts or is too hard can hide inside one. */
function fromParts(parts: readonly Exercise[], loads: readonly BodyPart[] = []): Pick<Exercise, 'loads' | 'gear' | 'areas' | 'kind' | 'doctorFirst'> {
  const kinds = parts.map(kindOf);
  return {
    loads: [...new Set([...loads, ...parts.flatMap((p) => p.loads)])], gear: [...new Set(parts.flatMap(needsOf))], areas: [...new Set(parts.flatMap(areasOf))],
    kind: HARD_FIRST.find((k) => kinds.includes(k)) ?? (kinds.includes('skill') ? 'skill' : kinds[0] ?? 'skill'), ...(parts.some((p) => p.doctorFirst) && { doctorFirst: true }),
  };
}

/** A combination as an exercise before anyone saves it, to see whether it is good for someone. */
export const comboOf = (style: Style, parts: readonly Exercise[]): Exercise => ({
  id: '', title: '', category: 'combos', move: 'idle', measure: 'attempts', rule: { sets: 1, tries: 5, amount: 3, days: 3 }, cues: [], skill: true, level: comboLevel(style, parts), style, parts: parts.map((p) => p.id), ...fromParts(parts),
});

const SINGLE: readonly Exercise[] = [
  ...LADDERS.flatMap((ladder) => ladder.steps.map((step, i): Exercise => ({ ...step, category: LADDER_CATEGORY[ladder.id], level: i as LevelIndex, skill: ladder.kind === 'skill', ladder: ladder.id, ...(step.needs === 'weights' && { weighted: true }) }))),
  ...ENTRIES.map((entry): Exercise => ({ skill: false, ...entry })),
];
const BUILT_IN: readonly Exercise[] = [
  ...SINGLE,
  ...READY.map((c): Exercise => { const parts = c.parts.map((id) => SINGLE.find((e) => e.id === id)!); return { ...c, category: 'combos', skill: true, level: comboLevel(c.style, parts), ...fromParts(parts) }; }),
];

/** What the user made or changed. */
export type OwnExercise = {
  id: string; title: string; category: CategoryId; measure: Step['measure']; level: LevelIndex; rule: Rule; is_skill: boolean; per_side: boolean; weighted: boolean;
  loads: Step['loads']; how: string; deleted_at: string | null;
  /** Only combos have these two. */
  parts?: string[]; style?: Style | null;
};
export type SkillGoal = { step_id: string; rule: Rule };

const moveFor = (own: OwnExercise): Step['move'] =>
  own.category === 'calisthenics' || own.category === 'strength' ? 'flex' : own.category === 'skating' ? (own.is_skill ? 'ollie' : 'skate') : own.category === 'mobility' ? 'reach'
    : own.category === 'flexibility' ? 'fold' : own.category === 'balance' ? 'balance' : CATEGORIES.find((c) => c.id === own.category)?.move ?? 'idle';

export type Library = {
  /** Everything that can be chosen now. */
  all: readonly Exercise[];
  /** The ladders, with the user's own targets for skills. */
  ladders: readonly Ladder[];
  /** Finds removed exercises too, so history keeps its names. */
  find: (id: string) => Exercise | null;
};

export function buildLibrary(own: readonly OwnExercise[] = [], goals: readonly SkillGoal[] = []): Library {
  const rules = new Map(goals.map((g) => [g.step_id, g.rule]));
  const mine = own.map((o): Exercise => ({
    id: o.id, title: o.title, category: o.category, move: moveFor(o), measure: o.measure, level: o.level, rule: o.rule, skill: o.is_skill, loads: o.loads, cues: [], own: true,
    ...(o.per_side && { perSide: true }), ...(o.weighted && { weighted: true }), ...(o.how && { setup: o.how }), ...(o.deleted_at && { deleted: true }),
  }));
  const all = [...BUILT_IN.map((e) => (e.skill && rules.has(e.id) ? { ...e, rule: rules.get(e.id)! } : e)), ...mine];
  const byId = new Map(all.map((e) => [e.id, e]));
  // Combos come last, because they are made of the others.
  for (const o of own) {
    if (o.category !== 'combos') continue;
    const e = byId.get(o.id)!, style = o.style ?? 'row', parts = (o.parts ?? []).flatMap((id) => byId.get(id) ?? []);
    const rolls = style === 'together' && parts.some(onBoard);
    const warnings = [...new Set([...(rolls ? [ROLLING] : []), ...parts.flatMap((p) => (p.caution && !(rolls && p.caution === HELMET) ? [p.caution] : []))])];
    Object.assign(e, { parts: o.parts ?? [], style, move: comboMove(style, parts) }, warnings.length && { caution: warnings.join(' ') }, fromParts(parts, o.loads));
  }
  const ladders = rules.size ? LADDERS.map((l) => (l.kind === 'skill' ? { ...l, steps: l.steps.map((s) => ({ ...s, rule: byId.get(s.id)!.rule })) as Ladder['steps'] } : l)) : LADDERS;
  return { all: all.filter((e) => !e.deleted), ladders, find: (id) => byId.get(id) ?? null };
}

export const STANDARD = buildLibrary();
