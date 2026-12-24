import type { MoveName } from '@/mo/moves';

import type { Exercise } from './library';
import type { Measure, Rule } from './path';

/** At the same time, or one after another without a break. */
export type Style = 'together' | 'row';

/** A ready combination. Its loads, level, equipment and areas follow from its parts. */
export type Combo = {
  id: string; title: string; style: Style; parts: readonly string[]; move: MoveName; measure: Measure; rule: Rule; perSide?: boolean; weighted?: boolean;
  setup: string; cues: readonly string[]; mistake: string; easier: string; harder: string; caution?: string;
};

export const READY: readonly Combo[] = [
  { id: 'combo-skate-juggle', title: 'Skate and juggle', style: 'together', parts: ['sk8-cruise', 'bal-juggle'], move: 'skateJuggle', measure: 'hold', rule: { sets: 3, amount: 20, days: 3 },
    setup: 'Choose a flat, smooth, empty place without cars or people. Push once or twice, get both feet on the board, and only then start to throw.', cues: ['Bend your knees and stay low.', 'Throw a little ahead, the balls travel with you.', 'Look through the balls at the way ahead.'],
    mistake: 'Bending for a dropped ball while the board still rolls.', easier: 'Stand on the board on grass or carpet, where it can’t roll, and juggle there.', harder: 'Carve gentle turns while you juggle, then go for time.',
    caution: 'Wear a helmet and wrist guards. When a ball drops, let it go, step off and stop first.' },
  { id: 'combo-manual-juggle', title: 'Manual while juggling', style: 'together', parts: ['skateboard-2', 'bal-juggle'], move: 'skateJuggle', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 2, days: 3 },
    setup: 'You need a safe manual and a calm juggle first. Roll slowly, start the pattern, then lift the front wheels. A clean try keeps three catches in the manual.', cues: ['Start the pattern before the manual.', 'Balance with your hips, because your arms are busy.', 'Keep the throws low.'],
    mistake: 'Leaning back to save a throw. Step off instead.', easier: 'Hold a manual with one ball, tossed from hand to hand.', harder: 'Land the front wheels and keep juggling.',
    caution: 'Wear a helmet and wrist guards. You fall backwards from a manual, so learn to step off first.' },
  { id: 'combo-jog-juggle', title: 'Joggling', style: 'together', parts: ['run-easy', 'bal-juggle'], move: 'runJuggle', measure: 'distance', rule: { sets: 1, amount: 400, days: 3 },
    setup: 'Jogging while juggling is a sport of its own. Use a running track or an empty, flat path.', cues: ['One throw for each step.', 'Throw a little forward, not up.', 'Short, quiet steps.'],
    mistake: 'Running faster than your pattern.', easier: 'Walk and juggle, one throw for each step.', harder: 'Joggle one kilometre without a drop.' },
  { id: 'combo-balance-juggle', title: 'Juggle on one leg', style: 'together', parts: ['balance-1', 'bal-juggle'], move: 'balanceJuggle', measure: 'hold', rule: { sets: 2, amount: 20, days: 3 }, perSide: true,
    setup: 'Stand on one leg on a firm floor with space around you.', cues: ['Press your big toe into the floor.', 'Start to throw once you stand still.', 'Look at the top of the throws.'],
    mistake: 'Hopping after a bad throw. Put your foot down and start again.', easier: 'Keep the toes of your other foot on the floor.', harder: 'Stand on a folded towel.' },
  { id: 'combo-wall-box', title: 'Punches in a wall sit', style: 'together', parts: ['cal-wall-sit', 'cal-boxing'], move: 'wallPunch', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 },
    setup: 'Lean your back on a wall and slide down until your thighs are nearly level. Then punch straight ahead.', cues: ['Keep your whole back on the wall.', 'Breathe out with every punch.', 'Bring each hand back to your chin.'],
    mistake: 'Sliding up when your legs burn.', easier: 'Sit higher.', harder: 'Punch faster for the last ten seconds.' },
  { id: 'combo-squat-press', title: 'Squat to press', style: 'together', parts: ['legs-1', 'str-press'], move: 'squatPress', measure: 'reps', weighted: true, rule: { sets: 3, amount: 8, days: 3 },
    setup: 'Hold two dumbbells at your shoulders. Choose a weight you can press ten times.', cues: ['Squat first, elbows up.', 'Stand up fast and let the weights fly up.', 'Lock out above your head, ribs down.'],
    mistake: 'Leaning back during the press.', easier: 'Use no weights and reach up instead.', harder: 'Add a little weight, or press with one arm at a time.' },
  { id: 'combo-lunge-curl', title: 'Lunge and curl', style: 'together', parts: ['cal-lunge', 'str-curl'], move: 'lungeCurl', measure: 'reps', weighted: true, perSide: true, rule: { sets: 3, amount: 8, days: 3 },
    setup: 'Hold two light dumbbells beside you, with space in front for one long step.', cues: ['Curl as you go down.', 'Lower the weights as you come up.', 'Keep your chest tall.'],
    mistake: 'Swinging the weights with your back.', easier: 'Hold the lunge still and curl.', harder: 'Pause for two seconds at the bottom.' },
  { id: 'combo-press-balance', title: 'Press on one leg', style: 'together', parts: ['balance-1', 'str-press'], move: 'balancePress', measure: 'reps', weighted: true, perSide: true, rule: { sets: 3, amount: 6, days: 3 },
    setup: 'Take half the weight you normally press. Stand on one leg with the dumbbells at your shoulders.', cues: ['Squeeze the hip you stand on.', 'Press slowly.', 'Keep your ribs down.'],
    mistake: 'Using your normal weight.', easier: 'Rest your other foot on its toes.', harder: 'Press with one arm, on the side of the lifted leg.',
    caution: 'Clear the floor. If you lose your balance, put your foot down and don’t fight for the weight.' },
  { id: 'combo-staff-balance', title: 'Staff on one leg', style: 'together', parts: ['balance-1', 'spin-staff'], move: 'balanceStaff', measure: 'hold', perSide: true, rule: { sets: 2, amount: 20, days: 3 },
    setup: 'Use a light staff and clear two metres around you. Start the figure eight, then lift one foot.', cues: ['Small, calm circles.', 'Keep your hips still.', 'Look past the staff at one point.'],
    mistake: 'Making the circles bigger to keep your balance.', easier: 'Keep the toes of your other foot on the floor.', harder: 'Change hands without putting your foot down.' },
  { id: 'combo-warrior-sword', title: 'Sword flow in warrior two', style: 'together', parts: ['yoga-warrior-two', 'katana-1'], move: 'warriorSword', measure: 'hold', perSide: true, rule: { sets: 2, amount: 30, days: 3 },
    setup: 'Take a wooden or foam practice sword and clear two metres around you. Settle into warrior two, then start the figure eight.', cues: ['Keep your front knee over your foot.', 'Let the wrist do the work.', 'Breathe slowly.'],
    mistake: 'Coming up out of the stance as you get tired.', easier: 'Stand with straight legs.', harder: 'Change sides without stopping the sword.' },
  // One after another
  { id: 'combo-ollie-line', title: 'Ollie, kickturn, ollie', style: 'row', parts: ['skateboard-3', 'sk8-kickturn'], move: 'ollie', measure: 'attempts', rule: { sets: 1, tries: 5, amount: 2, days: 3 },
    setup: 'Find a flat stretch of twenty metres. One ollie, turn round with a kickturn, one ollie back. A clean try has no step off the board.', cues: ['Land with bent knees, ready for the next one.', 'Look at the next trick early.', 'Take the same speed into each one.'],
    mistake: 'Rushing the second ollie.', easier: 'Roll out for a while between the tricks.', harder: 'Put a kickflip at the end.', caution: 'Wear a helmet.' },
  { id: 'combo-skate-strength', title: 'Skate and strength loop', style: 'row', parts: ['sk8-cruise', 'push-1', 'legs-1'], move: 'skate', measure: 'attempts', rule: { sets: 1, tries: 3, amount: 3, days: 3 },
    setup: 'One round: skate for three minutes, step off, do 10 incline push-ups on a bench or a wall and 15 squats. Three rounds. A clean round has no long break.', cues: ['Walk the board to the side before you go down.', 'Keep the push-ups clean, not fast.', 'Use the skate to get your breath back.'],
    mistake: 'Sprinting the first round.', easier: 'Do half the push-ups and squats.', harder: 'Do the push-ups on the floor.', caution: 'Wear a helmet. Tired legs miss more, so keep the last round easy.' },
  { id: 'combo-turn-freeze', title: 'Turn and freeze', style: 'row', parts: ['spin-turn', 'balance-1'], move: 'balance', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 6, days: 3 },
    setup: 'Wear socks on a smooth floor. Make one full turn on one foot, then stay on that foot for five seconds. A clean try has no second step.', cues: ['Fix your eyes on one point.', 'Stop the turn with your arms.', 'Bend your knee a little as you land.'],
    mistake: 'Looking down as you stop.', easier: 'Turn half way.', harder: 'Turn the other way straight after.' },
  { id: 'combo-floor-flow', title: 'Floor flow', style: 'row', parts: ['core-1', 'mob-down-dog', 'mobility-1'], move: 'downDog', measure: 'attempts', rule: { sets: 1, tries: 4, amount: 3, days: 3 },
    setup: 'One round: 20 seconds of plank, push back into downward dog for three breaths, walk your feet to your hands and sit in a deep squat for 20 seconds. A clean round has no pause.', cues: ['Move with your breath.', 'Slow is harder, and better.', 'Keep your hands where they are.'],
    mistake: 'Holding your breath in the plank.', easier: 'Rest on your knees between the parts.', harder: 'Go back the same way without standing up.' },
  { id: 'combo-rope-balance', title: 'Rope and still', style: 'row', parts: ['bal-rope', 'balance-1'], move: 'hop', measure: 'attempts', rule: { sets: 1, tries: 5, amount: 4, days: 3 },
    setup: 'One round: skip for 45 seconds, drop the rope and stand on one leg for 15 seconds. Change the leg each round. A clean round has no wobble that puts your foot down.', cues: ['Jump low and land softly.', 'Breathe out before you lift your foot.', 'Look at one point.'],
    mistake: 'Skipping so hard that you can’t stand still.', easier: 'Skip for 20 seconds.', harder: 'Close your eyes for the stand.' },
];

/** How an exercise can be done together with another one. */
export type Fit = {
  /** What it keeps busy. The other part has to leave that free. */
  busy: 'hands' | 'feet';
  /** Words for the name: "Juggle" and "in a wall sit". */
  words: string;
  /** You travel or jump, so nothing long or heavy goes with it. */
  moving?: true;
  /** Long things that swing. */
  swings?: true;
  heavy?: true;
  /** Holds a handlebar and needs your eyes on the road, so nothing goes with it. */
  alone?: true;
};

/** Only exercises that work as one half of a pair. Everything else is combined in a row. */
export const FITS: Readonly<Record<string, Fit>> = {
  'bal-juggle': { busy: 'hands', words: 'Juggle' },
  'cal-boxing': { busy: 'hands', words: 'Shadow box' },
  'spin-staff': { busy: 'hands', words: 'Spin a staff', swings: true },
  'katana-1': { busy: 'hands', words: 'Sword figure eight', swings: true },
  'str-press': { busy: 'hands', words: 'Overhead press', heavy: true },
  'str-curl': { busy: 'hands', words: 'Curls', heavy: true },
  'sk8-cruise': { busy: 'feet', words: 'while skating', moving: true },
  'skateboard-2': { busy: 'feet', words: 'in a manual', moving: true },
  'run-easy': { busy: 'feet', words: 'while jogging', moving: true },
  'walk-easy': { busy: 'feet', words: 'while walking', moving: true },
  'ride-easy': { busy: 'feet', words: 'while cycling', moving: true, alone: true },
  'cal-high-knees': { busy: 'feet', words: 'with high knees', moving: true },
  'balance-1': { busy: 'feet', words: 'on one leg' },
  'yoga-tree': { busy: 'feet', words: 'in tree pose' },
  'yoga-warrior-two': { busy: 'feet', words: 'in warrior two' },
  'yoga-chair': { busy: 'feet', words: 'in chair pose' },
  'mobility-2': { busy: 'feet', words: 'in a deep squat' },
  'cal-wall-sit': { busy: 'feet', words: 'in a wall sit' },
  'cal-calf-raise': { busy: 'feet', words: 'with calf raises' },
  'legs-1': { busy: 'feet', words: 'with squats' },
  'cal-lunge': { busy: 'feet', words: 'with lunges' },
  'cal-step-up': { busy: 'feet', words: 'with step-ups' },
};

/** Moves Mo can do with his legs and arms at the same time, by the moves they are made of. */
const MIXED: Partial<Record<`${MoveName}+${MoveName}`, MoveName>> = {
  'skate+juggle': 'skateJuggle', 'run+juggle': 'runJuggle', 'balance+juggle': 'balanceJuggle', 'tree+juggle': 'balanceJuggle', 'wallSit+juggle': 'wallJuggle', 'wallSit+punch': 'wallPunch', 'highKnees+punch': 'kneesPunch',
  'squat+press': 'squatPress', 'splitSquat+curl': 'lungeCurl', 'balance+press': 'balancePress', 'balance+staff': 'balanceStaff', 'tree+staff': 'balanceStaff', 'warriorTwo+spin': 'warriorSword',
};

/** The move that shows a combination best. */
export function comboMove(style: Style, parts: readonly Pick<Exercise, 'id' | 'move'>[]): MoveName {
  const feet = parts.find((p) => FITS[p.id]?.busy === 'feet') ?? parts[0];
  const hands = parts.find((p) => FITS[p.id]?.busy === 'hands');
  return (style === 'together' && feet && hands && MIXED[`${feet.move}+${hands.move}`]) || (feet?.move ?? 'flex');
}
