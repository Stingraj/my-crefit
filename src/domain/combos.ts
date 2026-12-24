import { comboMove, FITS, READY, type Fit, type Style } from '@/content/combos';
import { areasOf, comboLevel, comboOf, kindOf, needsOf, onBoard, STANDARD, type Exercise, type Library, type OwnExercise } from '@/content/library';
import type { LadderId, LevelIndex, Rule } from '@/content/path';

import type { TrainingSet } from '@/db/repo';

import { currentLevels, latestResults, weakLinks } from './bodyCheck';
import { daysBetween } from './dates';
import { describeRule, qualifyingDays, stageOf } from './evidence';
import { attemptSoon } from './officialRecords';
import { runToday } from './runPlan';
import { allProgress, GOAL_LADDERS, type History } from './today';
import { allowed } from './workouts';

/** What an exercise means for the one beside it. What moves, swings or is heavy can be seen from any exercise, also your own. */
function fitOf(id: string, library: Library): Partial<Fit> {
  const fit: Partial<Fit> = FITS[id] ?? {}, e = library.find(id);
  return !e ? fit : {
    ...fit, ...((fit.moving || onBoard(e) || ['running', 'walking', 'cycling'].includes(e.category)) && { moving: true }), ...((fit.alone || e.category === 'cycling') && { alone: true }), ...((fit.swings || needsOf(e).includes('practice_sword') || (e.own && e.category === 'spins')) && { swings: true }),
    ...((fit.heavy || e.weighted || needsOf(e).includes('weights')) && { heavy: true }),
  };
}

/** What speaks against doing some exercises at the same time. A danger comes before what is only awkward. */
function against(parts: readonly string[], library: Library): { text: string; danger: boolean } | null {
  const fits = parts.map((id) => fitOf(id, library));
  let awkward: string | null = null;
  for (const [i, one] of fits.entries()) for (const two of fits.slice(i + 1)) {
    if (one.alone || two.alone) return { text: 'Riding a bike needs both hands and your eyes on the road.', danger: true };
    if ((one.swings && two.moving) || (two.swings && one.moving)) return { text: 'Swinging something long on the move can hit you or someone else.', danger: true };
    if ((one.heavy && two.moving) || (two.heavy && one.moving)) return { text: 'With a weight in your hands you can’t catch yourself on the move.', danger: true };
    if (one.busy && one.busy === two.busy) awkward ??= `Both need your ${one.busy} at the same time.`;
  }
  return awkward ? { text: awkward, danger: false } : null;
}
/** Why some exercises can't be done at the same time, or null when nothing is known against it. */
export const clash = (parts: readonly string[], library: Library = STANDARD) => against(parts, library)?.text ?? null;
/** Only what can hurt someone. */
export const danger = (parts: readonly string[], library: Library = STANDARD) => { const found = against(parts, library); return found?.danger ? found.text : null; };
/** For a combo as it was saved. */
export const riskOf = (combo: Pick<Exercise, 'parts' | 'style'>, library: Library) => (combo.style === 'together' ? danger(combo.parts ?? [], library) : null);

/** Why a combination is not for this person now, or null. Looks at all of it, because two halves can add up to too much. */
export const whyNot = (style: Style, ids: readonly string[], h: Pick<History, 'profile' | 'checks' | 'library'>) => allowed(comboOf(style, ids.flatMap((id) => h.library.find(id) ?? [])), h);

const PART_WORDS: [RegExp, string][] = [
  [/\bjuggl\w*/, 'bal-juggle'], [/\b(shadow ?)?box(ing)?\b(?! (jumps?|steps?|breath\w*))|\bpunch\w*/, 'cal-boxing'], [/\bstaffs?\b/, 'spin-staff'], [/\b(swords?|katana)\b/, 'katana-1'],
  [/\b(overhead |shoulder )?press(es|ing)?\b(?![ -]?ups?)/, 'str-press'], [/\bcurls?\b/, 'str-curl'], [/\bskat(e|es|ing|eboard\w*)\b/, 'sk8-cruise'], [/\bmanuals?\b/, 'skateboard-2'], [/\b(run|running|jog|jogging)\b/, 'run-easy'], [/(?<!\bfarmer.{0,3} )\bwalk(s|ing)?\b(?! lung)/, 'walk-easy'], [/\b(cycling|bicycl\w*|bikes?|biking)\b/, 'ride-easy'], [/\bhigh knees\b/, 'cal-high-knees'],
  [/\b(one|single)[ -]leg(ged)?\b|\bbalanc(e|ing)\b/, 'balance-1'], [/\btree( pose)?\b/, 'yoga-tree'], [/\bwarrior\b/, 'yoga-warrior-two'], [/\bchair pose\b/, 'yoga-chair'], [/\bdeep squats?\b/, 'mobility-2'], [/\bwall ?-?sits?\b/, 'cal-wall-sit'],
  [/\bcalf raises?\b/, 'cal-calf-raise'], [/(?<!\bdeep )\bsquat(s|ting)?\b/, 'legs-1'], [/\blung(e|es|ing)\b/, 'cal-lunge'], [/\bstep[ -]?ups?\b/, 'cal-step-up'],
];
/** The exercises a message names that can be one half of a pair, in the order the app lists pairs: legs first. */
export function partsIn(text: string): string[] {
  const t = text.toLowerCase();
  return PART_WORDS.filter(([r]) => r.test(t)).map(([, id]) => id).sort((a, b) => Number(FITS[a]!.busy === 'hands') - Number(FITS[b]!.busy === 'hands'));
}

export type Idea = {
  /** Set when it is a ready combo with its own page. */
  id: string | null;
  title: string; style: Style; parts: string[]; level: LevelIndex; move: Exercise['move'];
  /** Why it was chosen for you. Only says what your records or settings show. */
  why: string;
};

/** Rows of areas that go well one after another. Each one takes the step you are on. */
const ROWS: LadderId[][] = [
  ['push', 'legs', 'balance'], ['core', 'mobility', 'balance'], ['legs', 'core', 'push'], ['mobility', 'legs', 'balance'], ['core', 'push', 'mobility'], ['core', 'push', 'balance'], ['pull', 'core', 'legs'],
  ['balance', 'mobility'], ['skateboard', 'push', 'legs'], ['skateboard', 'balance', 'core'], ['handstand', 'core', 'mobility'], ['katana', 'legs', 'balance'],
];
const AREA_WORDS: Record<LadderId, string> = { push: 'push', pull: 'pull', legs: 'legs', core: 'core', balance: 'balance', mobility: 'mobility', engine: 'running', handstand: 'handstand', skateboard: 'skate', katana: 'sword' };

/** Inside a sentence. */
const noun = (id: LadderId) => (id === 'skateboard' ? 'skating' : AREA_WORDS[id]);
const lower = (e: Pick<Exercise, 'title'>) => (/^[A-Z][a-z]/.test(e.title) ? e.title.charAt(0).toLowerCase() + e.title.slice(1) : e.title);
const list = (items: readonly string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
export const sameParts = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

/** Shuffles without chance: the same words always give the same number from 0 to 1. */
function mixUp(text: string): number {
  let n = 2166136261;
  for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 16777619);
  n = Math.imul(n ^ (n >>> 15), 2246822507);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

type Known = Pick<History, 'checks' | 'sets' | 'library'>;
/** Long work, such as half an hour of skating, is known after one try. */
const isLong = (e: Exercise) => (e.measure === 'hold' && e.rule.amount >= 600) || (e.measure === 'distance' && e.rule.amount >= 1000);
/** Whether the records show that someone can do this on its own. */
function records(e: Exercise, sets: Known['sets']): boolean {
  return isLong(e) ? sets.some((s) => s.step_id === e.id && ((s.seconds ?? 0) >= 300 || (s.metres ?? 0) >= 1000)) : qualifyingDays(e, sets).length > 0;
}
export function knows(e: Exercise, h: Known, progress = () => allProgress(h)): boolean {
  if (records(e, h.sets)) return true;
  if (!e.ladder) return false;
  const { ladder, current } = progress()[e.ladder];
  return ladder.steps.findIndex((s) => s.id === e.id) < current;
}

const CAP: Record<History['profile']['experience'], number> = { new: 1, some: 2, regular: 3 };

/** Two things at once is what MOTION is about, so those come up more often than rows. */
const TOGETHER = 0.5;

/** Every combination that fits this person now, best first. The order changes from day to day. */
function ranked(h: History, asked: boolean): Idea[] {
  const { library, profile } = h;
  const progress = allProgress(h);
  const weak = weakLinks(currentLevels(latestResults(h.checks), progress)) as readonly string[];
  const wanted = new Set(profile.goals.flatMap((g) => GOAL_LADDERS[g]));
  const mine = library.all.filter((e) => e.own && e.parts);
  // Before a record attempt nothing hard, and beside a run nothing for the legs. Someone who asks for an exercise by name still gets it.
  const run = runToday(h), attempt = attemptSoon(h);
  const resting = (e: Exercise) => { const kind = kindOf(e); return !asked && ((!!attempt && ['push', 'pull', 'legs', 'cardio'].includes(kind)) || (!!(run?.due || run?.spare) && ['legs', 'cardio'].includes(kind))); };
  const can = new Map<string, boolean>();
  const able = (e: Exercise) => { let yes = can.get(e.id); if (yes === undefined) can.set(e.id, yes = !e.deleted && allowed(e, h) === null && !resting(e)); return yes; };
  // Years of sets are sorted by exercise once, because every pair asks for them.
  const byStep = new Map<string, TrainingSet[]>();
  for (const s of h.sets) { const mine = byStep.get(s.step_id); if (mine) mine.push(s); else byStep.set(s.step_id, [s]); }
  const setsOf = (e: Exercise) => byStep.get(e.id) ?? [];
  const known = new Map<string, boolean>();
  const does = (e: Exercise) => { let yes = known.get(e.id); if (yes === undefined) known.set(e.id, yes = knows(e, { ...h, sets: setsOf(e) }, () => progress)); return yes; };
  const practised = new Set([...byStep.keys()].map((id) => library.find(id)?.ladder));
  const last = new Map<string, string>();
  for (const s of h.sets) if ((last.get(s.step_id) ?? '') < s.day) last.set(s.step_id, s.day);

  const found: { idea: Idea; score: number }[] = [];
  const offer = (title: string, style: Style, parts: Exercise[], ready: Exercise | null) => {
    const ids = parts.map((p) => p.id);
    if (!parts.every(able) || (ready ? !able(ready) : whyNot(style, ids, h))) return;
    if (mine.some((e) => e.style === style && sameParts(e.parts!, ids)) || found.some((f) => f.idea.style === style && sameParts(f.idea.parts, ids))) return;
    const level = comboLevel(style, parts);
    const good = parts.filter(does);
    if (level > CAP[profile.experience] && good.length < parts.length) return;
    // Nobody's hands get busy on a moving board before their records show that they can skate.
    if (style === 'together' && parts.some((p) => onBoard(p) && !does(p))) return;
    // With a health condition only light work is left, and two things at once are rarely light.
    if (profile.medical_flag && level > 1) return;
    const areas = [...new Set(parts.flatMap(areasOf))];
    const helps = areas.filter((a) => weak.includes(a));
    const recorded = parts.filter((p) => records(p, setsOf(p)));
    const fresh = parts.filter((p) => !good.includes(p));
    const cap = (text: string) => text.replace(/^./, (x) => x.toUpperCase());
    const hands = parts.find((p) => FITS[p.id]?.busy === 'hands'), feet = parts.find((p) => FITS[p.id]?.busy === 'feet');
    const first = recorded.length === parts.length ? `You already do ${parts.length === 2 ? 'both' : 'all of it'}: ${list(parts.map(lower))}.`
      : recorded.length && fresh.length ? `You know ${list(recorded.map(lower))}. ${cap(list(fresh.map(lower)))} ${fresh.length === 1 ? 'is new for you, so start with that on its own' : 'are new for you, so start with those on their own'}.`
        : style === 'together' && hands && feet ? `${cap(lower(hands))} for your hands, ${lower(feet)} for your legs.`
          : areas.length === 1 ? `Every part trains your ${noun(areas[0]!)}.` : areas.length ? `It trains ${list(areas.map(noun))} in one go.` : `${cap(list(parts.map(lower)))} in one go.`;
    const second = helps.length ? ` It works your ${list(helps.map(noun))}, your weakest ${helps.length > 1 ? 'areas' : 'area'}.` : '';
    const day = ready && last.get(ready.id);
    const score = (recorded.length === parts.length ? 5 : recorded.length ? 3 : 0) + (helps.length ? 2 : 0) + (areas.some((a) => wanted.has(a)) ? 1.5 : 0) + (style === 'together' ? TOGETHER : 0)
      - (day ? (daysBetween(day, h.today) < 7 ? 4 : 1) : 0) - (ready && ['Consistent', 'Mastered'].includes(stageOf(ready, setsOf(ready))) ? 3 : 0) + mixUp(`${h.today}${ids.join()}`) * 7;
    found.push({ idea: { id: ready?.id ?? null, title, style, parts: ids, level, move: ready?.move ?? comboDraft(style, ids, h).move, why: first + second }, score });
  };

  for (const c of READY) { const ready = library.find(c.id)!; offer(c.title, c.style, c.parts.map((id) => library.find(id)!), ready); }
  for (const [hand, a] of Object.entries(FITS)) if (a.busy === 'hands') for (const [foot, b] of Object.entries(FITS)) {
    if (b.busy === 'feet' && !clash([hand, foot])) offer(`${a.words} ${b.words}`, 'together', [library.find(foot)!, library.find(hand)!], null);
  }
  for (const row of ROWS) {
    const ladders = row.map((id) => progress[id]);
    // A skill joins only when it is a goal or was practised, like in the daily plan.
    if (ladders.some((p) => p.ladder.kind === 'skill' && !wanted.has(p.ladder.id) && !practised.has(p.ladder.id))) continue;
    offer(`${list(row.map((id) => AREA_WORDS[id])).replace(/^./, (x) => x.toUpperCase())} flow`, 'row', ladders.map((p) => library.find(p.ladder.steps[profile.medical_flag ? Math.min(1, p.current) : p.current]!.id)!), null);
  }

  // Best first, but not the same exercise again and again.
  const out: Idea[] = [];
  const rest = found.sort((a, b) => b.score - a.score || (a.idea.title < b.idea.title ? -1 : 1));
  while (rest.length) {
    const before = out.slice(-2).flatMap((i) => i.parts);
    let best = 0, top = -Infinity;
    for (const [i, f] of rest.entries()) { const score = f.score - 3 * f.idea.parts.filter((p) => before.includes(p)).length; if (score > top) { top = score; best = i; } }
    out.push(rest.splice(best, 1)[0]!.idea);
  }
  return out;
}

/** A few ideas. Every `turn` shows the next ones, and after the last it starts again. `part` keeps only those with this exercise. */
export function ideas(h: History, turn = 0, count = 3, part: string | null = null): Idea[] {
  // Any trick will do for someone who asks about skating.
  const fits = (id: string) => id === part || (part === 'sk8-cruise' && h.library.find(id)?.category === 'skating');
  const all = ranked(h, !!part).filter((i) => !part || i.parts.some(fits));
  return Array.from({ length: Math.min(count, all.length) }, (_, i) => all[(turn * count + i) % all.length]!);
}
export const ideaOfTheDay = (h: History): Idea | null => ideas(h, 0, 1)[0] ?? null;

/** What one part looks like inside a row: enough to feel it, short enough to go on. Only long things together, such as a run and a ride, are longer. */
function portion(e: Exercise, _: number, all: readonly Exercise[]): string {
  const long = all.every(isLong);
  const side = e.perSide ? ' each side' : '';
  if (e.measure === 'reps') return `${Math.max(3, Math.round(e.rule.amount / 3))} reps of ${lower(e)}${side}`;
  if (e.measure === 'attempts') return `one try of ${lower(e)}`;
  if (e.measure === 'distance') return `${e.category === 'cycling' ? (long ? '3 km' : '1 km') : long ? '1 km' : '100 metres'} of ${lower(e)}`;
  return `${long ? '5 minutes' : `${isLong(e) ? 60 : Math.min(20, e.rule.amount)} seconds`} of ${lower(e)}${side}`;
}

export type ComboDraft = Omit<OwnExercise, 'id' | 'deleted_at'> & { parts: string[]; style: Style; move: Exercise['move'] };

/** A first version of your own combo, with a target that can be reached. You can change everything. */
export function comboDraft(style: Style, ids: readonly string[], h: Pick<History, 'library'>, title = ''): ComboDraft {
  const parts = ids.flatMap((id) => h.library.find(id) ?? []);
  const names = parts.map((p, i) => (i ? lower(p) : p.title));
  const hands = ids.find((id) => FITS[id]?.busy === 'hands'), feet = ids.find((id) => FITS[id]?.busy === 'feet');
  const named = title || (style === 'together' && ids.length === 2 && hands && feet ? `${FITS[hands]!.words} ${FITS[feet]!.words}` : style === 'together' ? list(names) : names.join(', '));
  const reps = parts.length > 1 && parts.every((p) => p.measure === 'reps');
  const measure = style === 'row' ? 'attempts' : reps ? 'reps' : parts.some((p) => p.measure === 'distance') ? 'distance' : 'hold';
  const once = parts.length > 1 && parts.every(isLong); // Five rounds of a run and a ride would be 20 km.
  const rule: Rule = style === 'row' ? (once ? { sets: 1, tries: 1, amount: 1, days: 3 } : { sets: 1, tries: 5, amount: 3, days: 3 }) : reps ? { sets: 3, amount: 8, days: 3 } : measure === 'distance' ? { sets: 1, amount: 400, days: 3 } : { sets: 3, amount: 20, days: 3 };
  return {
    title: named.slice(0, 60), category: 'combos', measure, level: comboLevel(style, parts), rule, is_skill: true,
    per_side: style === 'together' && measure !== 'distance' && parts.some((p) => p.perSide), weighted: reps && parts.some((p) => p.weighted), loads: [...new Set(parts.flatMap((p) => p.loads))],
    how: parts.length < 2 ? '' : style === 'row' ? `One round: ${parts.map(portion).join(', then ')}. A clean round goes from one to the next without a break.`
      : `Do ${list(parts.map(lower))} at the same time. Start slowly, and stop while it still looks clean.`,
    parts: [...ids], style, move: comboMove(style, parts),
  };
}

export type ComboStep = { title: string; detail: string; done: boolean; /** The exercise to open. */ id: string };

/** The way to a combo. A step is only ticked when the records show it. */
export function comboSteps(combo: Exercise, h: Known): ComboStep[] {
  const parts = [...new Set(combo.parts ?? [])].flatMap((id) => h.library.find(id) ?? []);
  const together = combo.style === 'together';
  const stage = stageOf(combo, h.sets);
  return [
    ...parts.map((p): ComboStep => ({ id: p.id, title: `${p.title} on its own`, detail: isLong(p) ? 'Once for five minutes or a kilometre, so you’re safe in it' : `One good day: ${describeRule(p, { ...p.rule, days: 1 }).replace(/, on one day$/, '')}`, done: knows(p, h) })),
    { id: combo.id, title: together ? `${parts.length > 2 ? 'All' : 'Both'} together, the easy way` : 'One slow round, with pauses', detail: combo.easier ?? (together ? 'Slowly, and only for a few seconds.' : 'Stop between the parts, and learn the order.'), done: stage !== 'Not started' },
    { id: combo.id, title: 'The full combo', detail: describeRule(combo), done: stage === 'Consistent' || stage === 'Mastered' },
  ];
}

const TWISTS = ['Film one round without a cut. A video shows what you can’t feel.', 'Start with the other foot or the other hand.', 'Show it to someone. It’s harder when people watch.', 'Add a third thing to it, and save that as a new combo.'];
/** These take your ears or your head away, so not on wheels and not where others move. */
const INDOOR_TWISTS = ['Do it to music and stay on the beat.', 'Count backwards from fifty out loud while you do it.'];
/** Only for standing still with nothing heavy or long in your hands. */
const STILL_TWISTS = ['Stand on a folded towel.', 'Do it in slow motion.', 'Do it barefoot on grass.'];

const STILL = ['balance-1', 'yoga-tree', 'yoga-warrior-two', 'yoga-chair', 'bal-juggle', 'cal-boxing'];

/** Something new to try once a combo works, a different one each day. */
export function twist(combo: Exercise, h: Pick<History, 'sets' | 'library' | 'today'>): string | null {
  if (!combo.parts || !['Consistent', 'Mastered'].includes(stageOf(combo, h.sets))) return null;
  const still = combo.parts.every((id) => STILL.includes(id));
  const moves = combo.parts.some((id) => fitOf(id, h.library).moving);
  const all = [...TWISTS, ...(moves ? [] : INDOOR_TWISTS), ...(still ? STILL_TWISTS : [])];
  return all[Math.floor(mixUp(`${h.today}${combo.id}`) * all.length)]!;
}
