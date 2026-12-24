import type { MoveName } from '@/mo/moves';

export const LEVELS = ['Foundation', 'Builder', 'Skilled', 'Advanced', 'Elite'] as const;
export type LevelIndex = 0 | 1 | 2 | 3 | 4;

export type Measure = 'reps' | 'hold' | 'attempts' | 'distance';
export type Equipment = 'bar' | 'skateboard' | 'practice_sword' | 'weights';
export type BodyPart = 'wrist' | 'shoulder' | 'elbow' | 'back' | 'hip' | 'knee' | 'shin' | 'ankle';

/**
 * What has to be recorded before a step counts as done.
 * reps: repetitions, hold: seconds, distance: metres, all per set.
 * attempts: `amount` clean ones out of `tries` in one day.
 * A skill is Mastered after `mastered` good days, or twice `days` if that is not set.
 */
export type Rule = { sets: number; amount: number; tries?: number; days: number; mastered?: number };

export type Step = {
  id: string;
  title: string;
  move: MoveName;
  measure: Measure;
  rule: Rule;
  perSide?: boolean;
  needs?: Equipment;
  /** Body parts this step loads. Reported pain there removes it from the plan. */
  loads: BodyPart[];
  setup: string;
  cues: [string, string, string];
  mistake: string;
  easier: string;
  harder: string;
  caution?: string;
};

export type LadderId =
  | 'push' | 'pull' | 'legs' | 'core' | 'balance' | 'mobility' | 'engine'
  | 'handstand' | 'skateboard' | 'katana';

export type Ladder = {
  id: LadderId;
  title: string;
  /** Skills live in the Skills tab. The rest live in Train. */
  kind: 'body' | 'skill';
  summary: string;
  steps: [Step, Step, Step, Step, Step];
};

export const LADDERS: Ladder[] = [
  {
    id: 'push', title: 'Push', kind: 'body', summary: 'Chest, shoulders and triceps, from an incline push-up to the planche.',
    steps: [
      { id: 'push-1', title: 'Incline push-up', move: 'inclinePushup', measure: 'reps', rule: { sets: 3, amount: 10, days: 3 }, loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Put your hands on a sturdy table, step or bed frame, a little wider than your shoulders. Walk your feet back until your body is straight.',
        cues: ['Squeeze your glutes so your hips stay in line.', 'Lower your chest to the edge, elbows about 45 degrees from your body.', 'Push the surface away until your arms are straight.'],
        mistake: 'Letting the hips sag. If that happens, end the set there.', easier: 'Use a higher surface, or push against a wall.', harder: 'Use a lower surface.' },
      { id: 'push-2', title: 'Push-up', move: 'pushup', measure: 'reps', rule: { sets: 3, amount: 12, days: 3 }, loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Hands under your shoulders, fingers spread, feet together. Your body makes one line from head to heels.',
        cues: ['Brace as if someone is about to poke your stomach.', 'Lower until your chest is a fist away from the floor.', 'Finish every rep with straight arms.'],
        mistake: 'Half reps. Fewer full ones count for more.', easier: 'Go back to a low incline.', harder: 'Take three seconds to lower.' },
      { id: 'push-3', title: 'Archer push-up', move: 'pushup', measure: 'reps', rule: { sets: 3, amount: 5, days: 3 }, perSide: true, loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Take a wide push-up position with your hands turned slightly out.',
        cues: ['Shift your chest towards one hand as you lower.', 'Keep the other arm straight and use it only for balance.', 'Push back to the middle before you change sides.'],
        mistake: 'Twisting the hips towards the working arm.', easier: 'Do it with your hands on a low step.', harder: 'Lift the fingers of the straight arm.' },
      { id: 'push-4', title: 'Pseudo-planche push-up', move: 'pushup', measure: 'reps', rule: { sets: 3, amount: 8, days: 3 }, loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Start in a push-up with your hands beside your lower ribs, fingers turned out. Warm your wrists up for two minutes first.',
        cues: ['Lean forward until your shoulders pass your hands.', 'Keep that lean for the whole rep.', 'Round your upper back at the top.'],
        mistake: 'Losing the lean on the way up.', easier: 'Lean less.', harder: 'Put your feet on a low step.', caution: 'Hard on the wrists. Stop if they hurt.' },
      { id: 'push-5', title: 'Tuck planche', move: 'pushup', measure: 'hold', rule: { sets: 3, amount: 10, days: 3 }, loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Kneel with your hands flat on the floor or on parallettes. Work on a mat.',
        cues: ['Lock your elbows before you lift.', 'Lean forward until your feet feel light.', 'Pull your knees to your chest and round your back.'],
        mistake: 'Bending the elbows to get off the floor.', easier: 'Keep one toe on the floor.', harder: 'Open your knees and lengthen your hips.', caution: 'Elite step. Work with a coach in person and build up over months.' },
    ],
  },
  {
    id: 'pull', title: 'Pull', kind: 'body', summary: 'Back, grip and biceps, from hanging on a bar to the front lever.',
    steps: [
      { id: 'pull-1', title: 'Dead hang', move: 'hang', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, needs: 'bar', loads: ['shoulder', 'elbow'],
        setup: 'Check that the bar holds your weight. Grip it a little wider than your shoulders with your thumbs around it.',
        cues: ['Let your body go long and still.', 'Pull your shoulders slightly away from your ears.', 'Breathe slowly through the nose.'],
        mistake: 'Swinging, which tires your grip early.', easier: 'Keep your toes on a chair.', harder: 'Hang from one arm for part of the time.' },
      { id: 'pull-2', title: 'Pull-up', move: 'pullup', measure: 'reps', rule: { sets: 3, amount: 5, days: 3 }, needs: 'bar', loads: ['shoulder', 'elbow'],
        setup: 'Start from a still dead hang with straight arms.',
        cues: ['Start by pulling your shoulders down.', 'Drive your elbows to your ribs.', 'Lower for two seconds, all the way to straight arms.'],
        mistake: 'Kicking the legs to reach the bar.', easier: 'Jump to the top and lower for five seconds.', harder: 'Pause for a second with your chin over the bar.' },
      { id: 'pull-3', title: 'Ten pull-ups', move: 'pullup', measure: 'reps', rule: { sets: 2, amount: 10, days: 3 }, needs: 'bar', loads: ['shoulder', 'elbow'],
        setup: 'Same start as a pull-up. Rest three minutes between sets.',
        cues: ['Keep the first five reps easy and smooth.', 'Aim your upper chest at the bar.', 'Breathe out at the top of each rep.'],
        mistake: 'Shortening the bottom when you get tired.', easier: 'Split it into 6 and 4 with a short break.', harder: 'Touch the bar with your chest on every rep.' },
      { id: 'pull-4', title: 'Muscle-up', move: 'pullup', measure: 'reps', rule: { sets: 3, amount: 1, days: 3 }, needs: 'bar', loads: ['shoulder', 'elbow', 'wrist'],
        setup: 'Use a stable bar with space above it. You should have ten clean pull-ups first.',
        cues: ['Pull fast, towards your belly button.', 'Move your chest over the bar as soon as it is level.', 'Press to straight arms.'],
        mistake: 'Turning one elbow over before the other.', easier: 'Use a resistance band, or a low bar with a small jump.', harder: 'Remove the swing completely.', caution: 'Ask someone to spot your first tries.' },
      { id: 'pull-5', title: 'Front lever', move: 'hang', measure: 'hold', rule: { sets: 3, amount: 5, days: 3 }, needs: 'bar', loads: ['shoulder', 'elbow', 'back'],
        setup: 'Hang from a stable bar over a mat.',
        cues: ['Push the bar down towards your hips with straight arms.', 'Squeeze your glutes and point your toes.', 'Hold only as long as your body stays flat.'],
        mistake: 'Hips dropping below the shoulders.', easier: 'Tuck one or both knees.', harder: 'Pull from a hang into the lever.', caution: 'Elite step. Work with a coach in person and build up over months.' },
    ],
  },
  {
    id: 'legs', title: 'Legs', kind: 'body', summary: 'Strong, controlled legs for jumping, landing and running.',
    steps: [
      { id: 'legs-1', title: 'Squat', move: 'squat', measure: 'reps', rule: { sets: 3, amount: 15, days: 3 }, loads: ['knee', 'hip'],
        setup: 'Feet shoulder width apart, toes turned out a little.',
        cues: ['Sit down between your heels.', 'Keep your knees in line with your toes.', 'Stand up by pushing the floor away.'],
        mistake: 'Heels lifting. Widen your stance if they do.', easier: 'Sit to a chair and stand up again.', harder: 'Pause for three seconds at the bottom.' },
      { id: 'legs-2', title: 'Split squat', move: 'splitSquat', measure: 'reps', rule: { sets: 3, amount: 10, days: 3 }, perSide: true, loads: ['knee', 'hip'],
        setup: 'Take a long step and stay there. Lift your back heel.',
        cues: ['Drop your back knee straight down.', 'Keep your weight on the front foot.', 'Stay tall through your chest.'],
        mistake: 'A step so short that the front knee does all the work.', easier: 'Hold a wall.', harder: 'Put your back foot on a chair.' },
      { id: 'legs-3', title: 'Shrimp squat', move: 'splitSquat', measure: 'reps', rule: { sets: 3, amount: 5, days: 3 }, perSide: true, loads: ['knee', 'hip'],
        setup: 'Stand on one leg and hold your other foot behind you. Put a cushion under the back knee.',
        cues: ['Lean forward a little as you go down.', 'Touch the cushion softly.', 'Drive up without pushing off the back foot.'],
        mistake: 'Dropping the last few centimetres.', easier: 'Let go of the back foot and tap it down.', harder: 'Hold the foot with both hands.' },
      { id: 'legs-4', title: 'Pistol squat', move: 'pistol', measure: 'reps', rule: { sets: 3, amount: 5, days: 3 }, perSide: true, loads: ['knee', 'hip', 'ankle'],
        setup: 'Stand on one leg with the other leg straight in front of you.',
        cues: ['Reach your arms forward to balance.', 'Go down slowly with your heel on the floor.', 'Stay tight at the bottom before you stand.'],
        mistake: 'Bouncing off the bottom.', easier: 'Hold a door frame, or sit to a low box.', harder: 'Pause for two seconds at the bottom.' },
      { id: 'legs-5', title: 'Weighted pistol', move: 'pistol', measure: 'reps', rule: { sets: 3, amount: 5, days: 3 }, perSide: true, needs: 'weights', loads: ['knee', 'hip', 'ankle', 'back'],
        setup: 'Hold a weight of about a tenth of your body weight against your chest.',
        cues: ['Keep the weight close.', 'Use the same slow descent as without weight.', 'Stop the set when your heel lifts.'],
        mistake: 'Adding weight before the plain version is easy.', easier: 'Use a lighter weight.', harder: 'Add a kilogram when all sets feel controlled.', caution: 'Elite step. Have your form checked by a coach.' },
    ],
  },
  {
    id: 'core', title: 'Core', kind: 'body', summary: 'A trunk that stays solid while everything else moves.',
    steps: [
      { id: 'core-1', title: 'Forearm plank', move: 'plank', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, loads: ['shoulder', 'back'],
        setup: 'Forearms on the floor, elbows under your shoulders, feet together.',
        cues: ['Tuck your hips under slightly.', 'Push the floor away.', 'Keep breathing.'],
        mistake: 'Holding on after the lower back starts to sag.', easier: 'Drop your knees to the floor.', harder: 'Squeeze every muscle as hard as you can.' },
      { id: 'core-2', title: 'One-minute plank', move: 'plank', measure: 'hold', rule: { sets: 3, amount: 60, days: 3 }, loads: ['shoulder', 'back'],
        setup: 'The same position as the forearm plank. Rest 90 seconds between sets.',
        cues: ['Set your hips before you start the clock.', 'Look at the floor between your hands.', 'Take slow breaths, five seconds each.'],
        mistake: 'Hips creeping up to make it easier.', easier: 'Do two sets of 45 seconds.', harder: 'Lift one foot for ten seconds at a time.' },
      { id: 'core-3', title: 'Hollow hold', move: 'hollow', measure: 'hold', rule: { sets: 3, amount: 40, days: 3 }, loads: ['back'],
        setup: 'Lie on your back with your arms over your head.',
        cues: ['Press your lower back into the floor first.', 'Lift your shoulders and legs a little.', 'Go only as low as your back stays flat.'],
        mistake: 'Lower back arching off the floor.', easier: 'Bend your knees.', harder: 'Rock gently without losing the shape.' },
      { id: 'core-4', title: 'L-sit', move: 'lsit', measure: 'hold', rule: { sets: 3, amount: 15, days: 3 }, loads: ['wrist', 'shoulder', 'hip'],
        setup: 'Sit with straight legs and your hands beside your hips, or use two sturdy blocks.',
        cues: ['Push your shoulders down and lock your elbows.', 'Lift your hips, then your heels.', 'Point your toes.'],
        mistake: 'Shoulders rising to the ears.', easier: 'Tuck your knees.', harder: 'Lift your feet above your hips.' },
      { id: 'core-5', title: 'Dragon flag', move: 'hollow', measure: 'reps', rule: { sets: 3, amount: 5, days: 3 }, loads: ['back', 'shoulder'],
        setup: 'Lie on a bench and hold the edge behind your head.',
        cues: ['Lift your body to your shoulders in one piece.', 'Lower for four seconds.', 'Keep your hips open.'],
        mistake: 'Folding at the hips on the way down.', easier: 'Tuck one knee.', harder: 'Pause just above the bench.', caution: 'Keep your weight on your shoulders, never on your neck.' },
    ],
  },
  {
    id: 'balance', title: 'Balance', kind: 'body', summary: 'Quiet ankles and hips. Every board skill starts here.',
    steps: [
      { id: 'balance-1', title: 'Single-leg stand', move: 'balance', measure: 'hold', rule: { sets: 2, amount: 30, days: 3 }, perSide: true, loads: ['ankle'],
        setup: 'Stand barefoot near a wall, in case you need it.',
        cues: ['Spread your toes and grip the floor.', 'Fix your eyes on one point.', 'Keep the standing knee soft.'],
        mistake: 'Locking the knee.', easier: 'Rest one finger on the wall.', harder: 'Turn your head slowly from side to side.' },
      { id: 'balance-2', title: 'One-minute stand', move: 'balance', measure: 'hold', rule: { sets: 2, amount: 60, days: 3 }, perSide: true, loads: ['ankle'],
        setup: 'The same position, without touching the wall.',
        cues: ['Keep your hips level.', 'Make small corrections from the ankle.', 'Breathe normally.'],
        mistake: 'Waving the arms instead of using the ankle.', easier: 'Keep your arms wide.', harder: 'Stand on a folded towel.' },
      { id: 'balance-3', title: 'Eyes-closed stand', move: 'balance', measure: 'hold', rule: { sets: 3, amount: 20, days: 3 }, perSide: true, loads: ['ankle'],
        setup: 'Stand in a clear space beside a wall. Find your balance, then close your eyes.',
        cues: ['Settle for two breaths first.', 'Feel the pressure move under your foot.', 'Open your eyes before you fall.'],
        mistake: 'Closing the eyes too early.', easier: 'Open your eyes for a moment every five seconds.', harder: 'Turn your head slowly.' },
      { id: 'balance-4', title: 'Airplane', move: 'airplane', measure: 'reps', rule: { sets: 3, amount: 8, days: 3 }, perSide: true, loads: ['ankle', 'hip', 'back'],
        setup: 'Stand on one leg with a soft knee.',
        cues: ['Tip forward as your back leg lifts.', 'Keep both hips facing the floor.', 'Come back up without touching down.'],
        mistake: 'Opening the hip to the side.', easier: 'Touch a chair at the bottom.', harder: 'Pause for three seconds when you are flat.' },
      { id: 'balance-5', title: 'Eyes-closed airplane', move: 'airplane', measure: 'reps', rule: { sets: 3, amount: 5, days: 3 }, perSide: true, loads: ['ankle', 'hip', 'back'],
        setup: 'Clear the space around you and stand on a flat floor.',
        cues: ['Move half as fast as you want to.', 'Keep pressure on your big toe.', 'Finish tall before you open your eyes.'],
        mistake: 'Rushing the way back up.', easier: 'Close your eyes only on the way down.', harder: 'Do it on a folded towel.', caution: 'Practise next to a wall.' },
    ],
  },
  {
    id: 'mobility', title: 'Mobility', kind: 'body', summary: 'The range you need for deep squats, handstands and safe landings.',
    steps: [
      { id: 'mobility-1', title: 'Supported deep squat', move: 'deepSquat', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, loads: ['knee', 'hip', 'ankle'],
        setup: 'Hold a door frame and sit into the deepest squat you can.',
        cues: ['Keep your heels down.', 'Let your hips sink a little on every breath out.', 'Use your arms only as much as you need.'],
        mistake: 'Forcing the depth. A stretch is fine, pain is not.', easier: 'Put a folded towel under your heels.', harder: 'Use one hand.' },
      { id: 'mobility-2', title: 'Deep squat hold', move: 'deepSquat', measure: 'hold', rule: { sets: 3, amount: 60, days: 3 }, loads: ['knee', 'hip', 'ankle'],
        setup: 'The same squat without holding on.',
        cues: ['Push your knees out with your elbows.', 'Lift your chest.', 'Shift your weight slowly from foot to foot.'],
        mistake: 'Letting your arches collapse inward.', easier: 'Hold a small weight in front of you.', harder: 'Reach one arm at a time to the ceiling.' },
      { id: 'mobility-3', title: 'Palms-flat fold', move: 'fold', measure: 'hold', rule: { sets: 3, amount: 45, days: 3 }, loads: ['back', 'hip'],
        setup: 'Stand with your feet together after a short warm-up.',
        cues: ['Fold from the hips, not the back.', 'Bend your knees slightly if you need to.', 'Relax your neck.'],
        mistake: 'Bouncing to get lower.', easier: 'Rest your hands on blocks or books.', harder: 'Straighten your knees fully.' },
      { id: 'mobility-4', title: 'Overhead squat', move: 'overheadSquat', measure: 'reps', rule: { sets: 3, amount: 8, days: 3 }, loads: ['shoulder', 'back', 'hip', 'knee', 'ankle'],
        setup: 'Hold a towel or stick above your head with straight arms.',
        cues: ['Pull the towel apart the whole time.', 'Sit between your heels.', 'Take four seconds to go down.'],
        mistake: 'Arms drifting forward at the bottom.', easier: 'Use a wider grip.', harder: 'Bring your hands closer together.' },
      { id: 'mobility-5', title: 'Front split', move: 'splitSquat', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, perSide: true, loads: ['hip', 'knee', 'back'],
        setup: 'Warm up for ten minutes. Start in a low lunge with blocks beside you.',
        cues: ['Slide the front heel forward slowly.', 'Keep your hips square.', 'Hold where you can still breathe calmly.'],
        mistake: 'Turning the back hip out to get lower.', easier: 'Keep your weight on the blocks.', harder: 'Raise the front foot.', caution: 'Never push into a sharp pain.' },
    ],
  },
  {
    id: 'engine', title: 'Running', kind: 'body', summary: 'Your engine, from walk and run intervals to a half marathon.',
    steps: [
      { id: 'engine-1', title: 'Walk and run', move: 'run', measure: 'hold', rule: { sets: 1, amount: 1200, days: 3 }, loads: ['knee', 'shin', 'ankle', 'hip'],
        setup: 'Twenty minutes in total. Run for one minute, walk for two, and repeat.',
        cues: ['Run slowly enough to talk.', 'Take short, quick steps.', 'Relax your hands.'],
        mistake: 'Starting too fast.', easier: 'Walk the whole time, briskly.', harder: 'Run for two minutes and walk for one.' },
      { id: 'engine-2', title: '5 km run', move: 'run', measure: 'distance', rule: { sets: 1, amount: 5000, days: 2 }, loads: ['knee', 'shin', 'ankle', 'hip'],
        setup: 'Pick a flat route you know.',
        cues: ['Keep the first kilometre easy.', 'Lean slightly from the ankles.', 'Land with your foot under your hips.'],
        mistake: 'Racing every run.', easier: 'Add short walking breaks.', harder: 'Make the last kilometre the fastest.' },
      { id: 'engine-3', title: '10 km', move: 'run', measure: 'distance', rule: { sets: 1, amount: 10000, days: 2 }, loads: ['knee', 'shin', 'ankle', 'hip'],
        setup: 'Build up by about one kilometre a week. Carry water on warm days.',
        cues: ['Stay relaxed through your shoulders.', 'Keep an even pace.', 'Walk for five minutes at the end.'],
        mistake: 'Adding distance and speed in the same week.', easier: 'Run 7 km.', harder: 'Choose a hilly route.' },
      { id: 'engine-4', title: '400 m intervals', move: 'run', measure: 'distance', rule: { sets: 6, amount: 400, days: 3 }, loads: ['knee', 'shin', 'ankle', 'hip'],
        setup: 'Warm up for ten minutes. Run six fast 400 m laps with two minutes of walking between them.',
        cues: ['Run every lap at the same speed.', 'Drive your arms back.', 'Finish knowing you could do one more.'],
        mistake: 'A first lap that ruins the other five.', easier: 'Run four laps.', harder: 'Shorten the rest to 90 seconds.' },
      { id: 'engine-5', title: 'Half marathon', move: 'run', measure: 'distance', rule: { sets: 1, amount: 21100, days: 1 }, loads: ['knee', 'shin', 'ankle', 'hip'],
        setup: 'Give yourself at least ten weeks of steady training before this one.',
        cues: ['Start slower than feels right.', 'Drink small amounts early.', 'Count kilometres, not minutes.'],
        mistake: 'Trying new shoes on the day.', easier: 'Run 16 km.', harder: 'Beat your last time.', caution: 'See a doctor first if you have a heart condition or chest pain.' },
    ],
  },
  {
    id: 'handstand', title: 'Handstand', kind: 'skill', summary: 'From a plank on the wall to pressing up from the floor.',
    steps: [
      { id: 'handstand-1', title: 'Wall plank', move: 'wallHandstand', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, loads: ['wrist', 'shoulder'],
        setup: 'Warm up your wrists. Start in a push-up with your feet at the wall and walk them up to hip height.',
        cues: ['Push tall through your shoulders.', 'Look at your hands.', 'Squeeze your legs together.'],
        mistake: 'Bending the elbows when the arms get tired.', easier: 'Keep your feet lower.', harder: 'Walk your hands closer to the wall.' },
      { id: 'handstand-2', title: 'Chest-to-wall handstand', move: 'wallHandstand', measure: 'hold', rule: { sets: 3, amount: 45, days: 3 }, loads: ['wrist', 'shoulder'],
        setup: 'Face the wall and walk your feet up until your hands are a hand width away.',
        cues: ['Push the floor away.', 'Pull your ribs in.', 'Come down before you are exhausted.'],
        mistake: 'Arching the back.', easier: 'Stay a little further from the wall.', harder: 'Take one foot off the wall, then the other.', caution: 'Learn to walk back down before you go close to the wall.' },
      { id: 'handstand-3', title: 'Freestanding handstand', move: 'handstand', measure: 'hold', rule: { sets: 3, amount: 10, days: 3 }, loads: ['wrist', 'shoulder'],
        setup: 'Practise on grass or a mat with space on all sides. Learn to cartwheel out first.',
        cues: ['Kick up softly.', 'Steer with your fingertips.', 'Keep your whole body tight.'],
        mistake: 'Kicking too hard and falling over.', easier: 'Kick up near a wall and touch it lightly.', harder: 'Hold for 20 seconds.', caution: 'Clear the space around you.' },
      { id: 'handstand-4', title: 'Long handstand', move: 'handstand', measure: 'hold', rule: { sets: 3, amount: 45, days: 3 }, loads: ['wrist', 'shoulder'],
        setup: 'Take full rests of two to three minutes. Quality drops quickly here.',
        cues: ['Find your line, then stop moving.', 'Breathe in small sips.', 'Correct early and gently.'],
        mistake: 'Practising when the shoulders are tired.', easier: 'Hold for 20 to 30 seconds.', harder: 'Change leg shapes while you hold.', caution: 'Have your line checked by a coach if you can.' },
      { id: 'handstand-5', title: 'Press to handstand', move: 'handstand', measure: 'reps', rule: { sets: 3, amount: 3, days: 3 }, loads: ['wrist', 'shoulder', 'back'],
        setup: 'Start in a wide straddle with your hands flat on the floor.',
        cues: ['Lean until your toes get light.', 'Lift your hips over your shoulders first.', 'Let your legs follow.'],
        mistake: 'Jumping off the toes.', easier: 'Start with your feet on a step.', harder: 'Start from a pike with your legs together.', caution: 'Elite step. Work with a coach in person.' },
    ],
  },
  {
    id: 'skateboard', title: 'Skateboard', kind: 'skill', summary: 'From your first push to a full line of tricks.',
    steps: [
      { id: 'skateboard-1', title: 'Push and stop', move: 'skate', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 8, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
        setup: 'Find smooth, empty, flat ground. Wear a helmet and wrist guards.',
        cues: ['Point your front foot forward while you push.', 'Bend your knees when you roll.', 'Drag your back foot flat to stop.'],
        mistake: 'Standing up straight on the board.', easier: 'Practise on grass, where the board does not roll.', harder: 'Stop on a chosen line.', caution: 'Helmet and wrist guards, every time.' },
      { id: 'skateboard-2', title: 'Manual', move: 'skate', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 5, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
        setup: 'Roll at walking speed. Your back foot covers the tail. A clean try holds for two metres.',
        cues: ['Shift your hips back, not your shoulders.', 'Keep your front leg long.', 'Use your arms to balance.'],
        mistake: 'Leaning back until the tail hits the ground.', easier: 'Balance on the back wheels without rolling.', harder: 'Hold it for four metres.', caution: 'Helmet and wrist guards, every time.' },
      { id: 'skateboard-3', title: 'Ollie', move: 'ollie', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 5, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
        setup: 'Back foot on the tail, front foot behind the bolts. Start still, then try it rolling.',
        cues: ['Snap the tail and jump at the same moment.', 'Drag your front foot up the board.', 'Land with both feet over the bolts.'],
        mistake: 'Kicking the front foot forward instead of up.', easier: 'Hold a rail while you learn the snap.', harder: 'Clear a small stick.', caution: 'Helmet, every time. Stop when your legs are too tired to land softly.' },
      { id: 'skateboard-4', title: 'Kickflip', move: 'ollie', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 3, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
        setup: 'Start from your ollie stance with your front foot turned a little and the heel off the edge.',
        cues: ['Ollie first, then flick off the corner.', 'Keep your knees high and wait for the board.', 'Catch it with your back foot.'],
        mistake: 'Flicking down instead of out.', easier: 'Land with one foot and learn the flip.', harder: 'Do it at a higher speed.', caution: 'Helmet, every time.' },
      { id: 'skateboard-5', title: 'Line of three tricks', move: 'ollie', measure: 'attempts', rule: { sets: 1, tries: 5, amount: 2, days: 3 }, needs: 'skateboard', loads: ['shin', 'ankle', 'knee'],
        setup: 'Choose three tricks you land most of the time and walk the line before you ride it.',
        cues: ['Set your feet early between tricks.', 'Ride away from every landing in balance.', 'Keep your speed even.'],
        mistake: 'Putting the hardest trick last when you are tired.', easier: 'Link two tricks.', harder: 'Add a turn or a ledge.', caution: 'Skate with someone who can help if you fall.' },
    ],
  },
  {
    id: 'katana', title: 'Katana spin', kind: 'skill', summary: 'Flowing rotations with a wooden or foam practice sword.',
    steps: [
      { id: 'katana-1', title: 'Figure eight', move: 'spin', measure: 'hold', rule: { sets: 3, amount: 30, days: 3 }, needs: 'practice_sword', loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Use a wooden or foam practice sword. Clear two metres around you in every direction and above you.',
        cues: ['Hold it loosely, mostly with thumb and first finger.', 'Turn from the wrist, not the shoulder.', 'Draw a flat figure eight beside your body.'],
        mistake: 'Gripping too tightly.', easier: 'Use a short light stick.', harder: 'Make the circles smaller and smoother.', caution: 'Never practise spins with a sharp blade.' },
      { id: 'katana-2', title: 'Both directions', move: 'spin', measure: 'hold', rule: { sets: 3, amount: 45, days: 3 }, needs: 'practice_sword', loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Start with your figure eight, then reverse it. Give each hand the same time.',
        cues: ['Stop fully before you reverse.', 'Keep your elbow close.', 'Match the speed of both directions.'],
        mistake: 'Practising only the strong side.', easier: 'Reverse without the figure eight.', harder: 'Reverse without stopping.', caution: 'Never practise spins with a sharp blade.' },
      { id: 'katana-3', title: 'Hand change', move: 'spin', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 7, days: 3 }, needs: 'practice_sword', loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Pass the sword from one hand to the other during a slow spin. A clean try does not lose its rhythm.',
        cues: ['Meet the handle, do not chase it.', 'Change when the blade points down.', 'Continue the same circle in the new hand.'],
        mistake: 'Looking at the tip instead of the handle.', easier: 'Change hands from a stop.', harder: 'Change hands on every rotation.', caution: 'Never practise spins with a sharp blade.' },
      { id: 'katana-4', title: 'Behind-the-back pass', move: 'spin', measure: 'attempts', rule: { sets: 1, tries: 10, amount: 5, days: 3 }, needs: 'practice_sword', loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Stand tall with space behind you. Learn it with a foam sword first.',
        cues: ['Bring both hands to your lower back.', 'Turn your palm to receive the handle.', 'Lead with your hips.'],
        mistake: 'Bending forward to make space.', easier: 'Pass it behind you without spinning.', harder: 'Continue straight into a figure eight.', caution: 'Never practise spins with a sharp blade.' },
      { id: 'katana-5', title: 'Flow sequence', move: 'spin', measure: 'hold', rule: { sets: 3, amount: 60, days: 3 }, needs: 'practice_sword', loads: ['wrist', 'shoulder', 'elbow'],
        setup: 'Link at least four different moves for a minute without stopping.',
        cues: ['Plan your first and last move.', 'Let your feet travel with the sword.', 'Keep one steady rhythm.'],
        mistake: 'Speeding up when it gets difficult.', easier: 'Link two moves.', harder: 'Follow the beat of a song.', caution: 'Never practise spins with a sharp blade.' },
    ],
  },
];

export const LADDER_BY_ID = Object.fromEntries(LADDERS.map((l) => [l.id, l])) as Record<LadderId, Ladder>;

const STEP_INDEX = new Map(LADDERS.flatMap((ladder) => ladder.steps.map((step, index) => [step.id, { ladder, step, index: index as LevelIndex }] as const)));

export function findStep(id: string) {
  return STEP_INDEX.get(id) ?? null;
}
