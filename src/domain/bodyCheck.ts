import type { MoveName } from '@/mo/moves';
import type { BodyPart, LadderId, LevelIndex } from '@/content/path';

/**
 * Body Check: a movement test that finds a starting level per area.
 *
 * The thresholds are MOTION's own starting guide, chosen so a level matches the
 * step you would work on next in The Path. They are not medical or scientific
 * norms. A test can place someone up to Advanced. Elite is only earned on The Path.
 */
export const AREAS = ['push', 'pull', 'legs', 'core', 'balance', 'mobility', 'engine', 'skill'] as const;
export type Area = (typeof AREAS)[number];

export const AREA_NAMES: Record<Area, string> = {
  push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', balance: 'Balance', mobility: 'Mobility', engine: 'Running', skill: 'Skills',
};

export type TestId =
  | 'overhead_squat' | 'overhead_reach' | 'forward_fold' | 'balance_left' | 'balance_right'
  | 'plank' | 'push_ups' | 'dead_hang' | 'pull_ups' | 'run_1km' | 'skills';

type Base = { id: TestId; title: string; move: MoveName; how: string; cues: string[]; loads: BodyPart[]; optional?: string };
export type Test = Base & (
  | { input: 'choice'; options: { value: number; label: string; detail?: string }[] }
  | { input: 'seconds'; max: number }
  | { input: 'reps' }
  | { input: 'time' }
  | { input: 'many'; options: { value: number; label: string }[] }
);

/** Skill answers are stored as a sum of these values. */
export const SKILL_BITS: { value: number; label: string; ladder: LadderId; level: LevelIndex }[] = [
  { value: 1, label: 'Hold a wall plank for 30 seconds', ladder: 'handstand', level: 1 },
  { value: 2, label: 'Hold a chest-to-wall handstand for 45 seconds', ladder: 'handstand', level: 2 },
  { value: 4, label: 'Hold a free handstand for 10 seconds', ladder: 'handstand', level: 3 },
  { value: 8, label: 'Push and stop on a skateboard', ladder: 'skateboard', level: 1 },
  { value: 16, label: 'Land an ollie', ladder: 'skateboard', level: 3 },
  { value: 32, label: 'Spin a staff or practice sword in a figure eight', ladder: 'katana', level: 1 },
];

export const TESTS: Test[] = [
  { id: 'overhead_squat', title: 'Overhead squat', move: 'overheadSquat', input: 'choice', loads: ['knee', 'hip', 'ankle', 'shoulder', 'back'],
    how: 'Raise both arms and squat as deep as you can, five times. Which one looks like you?', cues: ['Feet shoulder width apart', 'Heels stay down', 'Arms stay by your ears'],
    options: [
      { value: 0, label: 'My thighs stay above parallel' },
      { value: 1, label: 'I go deep, but something gives', detail: 'Heels lift, arms fall forward or knees cave in' },
      { value: 2, label: 'Full depth, heels down, arms up' },
      { value: 3, label: 'All of that, and a pistol squat on each leg' },
    ] },
  { id: 'overhead_reach', title: 'Overhead reach', move: 'reach', input: 'choice', loads: ['shoulder'],
    how: 'Stand with your back and head against a wall. Lift straight arms and try to touch the wall with your thumbs.', cues: ['Ribs down', 'Lower back close to the wall'],
    options: [
      { value: 0, label: 'My thumbs do not reach the wall' },
      { value: 1, label: 'They reach, but my back arches' },
      { value: 2, label: 'They reach, and my back stays flat' },
    ] },
  { id: 'forward_fold', title: 'Forward fold', move: 'fold', input: 'choice', loads: ['back', 'hip'],
    how: 'Stand with straight legs and fold down slowly. How far do your hands go without bouncing?', cues: ['Fold from the hips', 'Relax your neck'],
    options: [{ value: 0, label: 'To my shins or higher' }, { value: 1, label: 'To my toes' }, { value: 2, label: 'Palms flat on the floor' }] },
  { id: 'balance_left', title: 'Balance on your left leg', move: 'balance', input: 'seconds', max: 60, loads: ['ankle'],
    how: 'Barefoot, eyes open. Stop the timer when your right foot touches down or you hop. Stop at 60 seconds.', cues: ['Look at one point', 'Keep your knee soft'] },
  { id: 'balance_right', title: 'Balance on your right leg', move: 'balance', input: 'seconds', max: 60, loads: ['ankle'],
    how: 'The same on the other side. Stop at 60 seconds.', cues: ['Look at one point', 'Keep your knee soft'] },
  { id: 'plank', title: 'Plank', move: 'plank', input: 'seconds', max: 300, loads: ['shoulder', 'back'],
    how: 'Forearms down, body straight. Stop when your hips drop or rise, not when you collapse.', cues: ['Elbows under shoulders', 'Keep breathing'] },
  { id: 'push_ups', title: 'Push-ups', move: 'pushup', input: 'reps', loads: ['wrist', 'shoulder', 'elbow'],
    how: 'Count full push-ups from your toes. Stop at the first one that is not clean. Zero is a fine answer.', cues: ['Chest a fist from the floor', 'Straight arms at the top'] },
  { id: 'dead_hang', title: 'Dead hang', move: 'hang', input: 'seconds', max: 180, loads: ['shoulder', 'elbow'], optional: 'I have no bar',
    how: 'Hang from a sturdy bar with straight arms until your grip opens.', cues: ['Thumbs around the bar', 'Step down, do not drop'] },
  { id: 'pull_ups', title: 'Pull-ups', move: 'pullup', input: 'reps', loads: ['shoulder', 'elbow'], optional: 'I have no bar',
    how: 'Rest for two minutes first. Count full pull-ups from straight arms to chin over the bar.', cues: ['No kicking', 'Lower all the way'] },
  { id: 'run_1km', title: 'One kilometre', move: 'run', input: 'time', loads: ['knee', 'ankle'], optional: 'Not today',
    how: 'Run or walk one kilometre at a pace you can hold, then enter your time.', cues: ['Start slowly', 'Walk whenever you need to'] },
  { id: 'skills', title: 'What can you already do?', move: 'handstand', input: 'many', loads: [],
    how: 'Choose only what you can do today, in control. Choose nothing if you are starting fresh.', cues: [], options: SKILL_BITS },
];

export type Result = { test: TestId; value: number | null; pain: boolean };
export type Placement = { area: Area; level: LevelIndex | null; why: string; pain: boolean; /** Raised above the Body Check by recorded training. */ earned?: boolean };

/** The newest answer for each test. Skipping a test in a later check says nothing, so it doesn't lower a level or clear a pain. */
export function latestResults(checks: readonly { results: readonly Result[] }[]): Result[] {
  const newest = new Map<TestId, Result>();
  for (const { results } of checks) for (const r of results) if ((r.value !== null || r.pain) && !newest.has(r.test)) newest.set(r.test, r);
  return [...newest.values()];
}

/** Whether an exercise works the same parts as a test that hurt. One shared part is enough when the test has only one. */
export const worksWhatHurt = (loads: readonly BodyPart[], results: readonly Result[]) => results.some((r) => {
  const parts = r.pain ? TESTS.find((t) => t.id === r.test)?.loads ?? [] : [];
  return parts.length > 0 && parts.filter((part) => loads.includes(part)).length >= Math.min(2, parts.length);
});

/** Highest level whose minimum is reached. `mins` holds the minimums for Builder, Skilled and Advanced. */
function band(value: number, ...mins: number[]): LevelIndex {
  return mins.filter((min) => value >= min).length as LevelIndex;
}

const s = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function placements(results: readonly Result[]): Placement[] {
  const byTest = new Map(results.map((r) => [r.test, r]));
  const value = (id: TestId) => {
    const r = byTest.get(id);
    return r && !r.pain ? r.value : null;
  };
  const hurt = (...ids: TestId[]) => ids.some((id) => byTest.get(id)?.pain);
  const place = (area: Area, tests: TestId[], measured: { level: LevelIndex; why: string } | null): Placement => {
    const pain = hurt(...tests);
    if (measured) return { area, ...measured, pain };
    return { area, level: null, pain, why: pain ? 'You reported pain, so this is paused' : 'Not tested yet' };
  };

  const push = value('push_ups');
  const hang = value('dead_hang');
  const pulls = value('pull_ups');
  const squat = value('overhead_squat');
  const plank = value('plank');
  const left = value('balance_left');
  const right = value('balance_right');
  const reach = value('overhead_reach');
  const fold = value('forward_fold');
  const run = value('run_1km');
  const skills = value('skills');

  return [
    place('push', ['push_ups'], push === null ? null : { level: band(push, 5, 20, 40), why: s(push, 'push-up') }),
    place('pull', ['dead_hang', 'pull_ups'], pulls !== null && pulls > 0
      ? { level: band(pulls, 1, 5, 10), why: s(pulls, 'pull-up') }
      : hang !== null ? { level: band(hang, 30), why: `${s(hang, 'second')} hanging` }
        : pulls !== null ? { level: 0, why: 'No pull-up yet' } : null),
    place('legs', ['overhead_squat'], squat === null ? null : { level: ([0, 0, 1, 3] as const)[squat as 0 | 1 | 2 | 3] ?? 0, why: ['Squat above parallel', 'Deep squat, not yet steady', 'Clean deep squat', 'Pistol squat on each leg'][squat] ?? '' }),
    place('core', ['plank'], plank === null ? null : { level: band(plank, 30, 60, 120), why: `${s(plank, 'second')} of plank` }),
    place('balance', ['balance_left', 'balance_right'], left === null || right === null ? null : { level: band(Math.min(left, right), 30, 60), why: `${left} s left, ${right} s right` }),
    place('mobility', ['overhead_squat', 'overhead_reach', 'forward_fold'], squat === null || reach === null || fold === null ? null
      : { level: band(Math.min(squat, 2) + reach + fold, 3, 5), why: `${Math.min(squat, 2) + reach + fold} of 6 across squat, reach and fold` }),
    place('engine', ['run_1km'], run === null ? null : { level: run > 450 ? 0 : run > 330 ? 1 : run > 270 ? 2 : 3, why: `1 km in ${Math.floor(run / 60)}:${String(Math.round(run % 60)).padStart(2, '0')}` }),
    place('skill', ['skills'], skills === null ? null : {
      level: Math.max(0, ...SKILL_BITS.filter((b) => skills & b.value).map((b) => b.level)) as LevelIndex,
      why: skills ? `${s(SKILL_BITS.filter((b) => skills & b.value).length, 'skill')} already` : 'No skill yet',
    }),
  ];
}

/** Ties go to the areas that support the others: range and trunk first. */
const TIE_ORDER: Area[] = ['mobility', 'core', 'balance', 'pull', 'push', 'legs', 'engine', 'skill'];

/** The two lowest measured areas. Untested areas are never called weak. */
export function weakLinks(all: readonly Placement[]): Area[] {
  const measured = all.filter((p): p is Placement & { level: LevelIndex } => p.level !== null);
  if (measured.length < 3) return [];
  const top = Math.max(...measured.map((p) => p.level));
  return measured
    .filter((p) => p.level < top || top === 0)
    .sort((a, b) => a.level - b.level || TIE_ORDER.indexOf(a.area) - TIE_ORDER.indexOf(b.area))
    .slice(0, 2)
    .map((p) => p.area);
}

/** A clear left-right difference is worth telling the user about. */
export function balanceGap(results: readonly Result[]): { weaker: 'left' | 'right'; left: number; right: number } | null {
  const get = (id: TestId) => results.find((r) => r.test === id && !r.pain)?.value ?? null;
  const left = get('balance_left');
  const right = get('balance_right');
  if (left === null || right === null || Math.max(left, right) < 10) return null;
  return Math.abs(left - right) / Math.max(left, right) >= 0.25 ? { weaker: left < right ? 'left' : 'right', left, right } : null;
}

/** Where each ladder starts, according to a Body Check. */
export function ladderStarts(results: readonly Result[]): Partial<Record<LadderId, LevelIndex>> {
  const starts: Partial<Record<LadderId, LevelIndex>> = {};
  for (const p of placements(results)) if (p.area !== 'skill' && p.level !== null) starts[p.area] = p.level;
  const skills = results.find((r) => r.test === 'skills')?.value ?? 0;
  for (const bit of SKILL_BITS) if (skills & bit.value) starts[bit.ladder] = Math.max(starts[bit.ladder] ?? 0, bit.level) as LevelIndex;
  return starts;
}

/** Levels today: the Body Check, raised where recorded training has since proved more. */
export function currentLevels(results: readonly Result[], progress: Record<LadderId, { current: LevelIndex }>): Placement[] {
  return placements(results).map((p) => {
    if (p.area === 'skill') return p;
    const { current } = progress[p.area];
    return current > (p.level ?? 0) ? { ...p, level: current, why: 'Moved up through your sessions', earned: true } : p;
  });
}
