import { areasOf, kindOf, type Exercise } from '@/content/library';
import type { LadderId } from '@/content/path';
import type { PlanItem, TrainingSet } from '@/db/repo';

import { AREA_NAMES, AREAS, type Area } from './bodyCheck';
import { riskOf } from './combos';
import { daysBetween, describeDay, type Day } from './dates';
import { amountOf, qualifyingDays } from './evidence';
import { attemptSoon } from './officialRecords';
import { runToday } from './runPlan';
import { readiness } from './sleep';
import { sorePlaces } from './sore';
import { allProgress, GOAL_LADDERS, lighten, planItem, runItem, type History } from './today';
import { allowed, planMinutes, type Built } from './workouts';

/**
 * The whole body: what you train enough to improve, what you only keep, and what is slipping.
 *
 * Studies back the ends of this: strength is kept with about one hard session a week, endurance with two, and training each
 * muscle twice a week builds more. The same numbers for balance, mobility and skills are MOTION's own rule of thumb.
 */
export type BodyState = 'Growing' | 'Kept' | 'Due' | 'Fading' | 'Not started' | 'Resting';
export type BodyRow = {
  area: Area; title: string; state: BodyState;
  /** Part of a goal, so it should grow. The rest is kept. */
  goal: boolean;
  /** Days trained in the last seven, and how many there should be. */
  days: number; target: number; last: Day | null; text: string;
};

const areaOf = (id: LadderId): Area => (id === 'handstand' || id === 'skateboard' || id === 'katana' ? 'skill' : id);
const NAMES: Record<Area, string> = { ...AREA_NAMES, engine: 'Endurance' };

/** Which areas an exercise trains. A combo trains the areas of all its parts, and is a skill of its own. */
export function bodyAreas(e: Exercise): Area[] {
  const areas = new Set<Area>(areasOf(e).map(areaOf));
  const kind = kindOf(e);
  if (e.parts) areas.add('skill');
  else if (!areas.size && !e.restful && e.category !== 'walking') areas.add(kind === 'cardio' ? 'engine' : e.skill || e.category === 'balance' ? 'skill' : kind);
  return [...areas];
}

/** Ten minutes of running, riding or skating also train your heart and lungs. */
const LONG = 600;
const outside = (e: Exercise) => e.category === 'running' || e.category === 'skating' || e.category === 'cycling' || (!!e.parts && areasOf(e).some((a) => a === 'engine' || a === 'skateboard'));
/** A walk is no training session here, but its minutes are good for your heart. */
const walks = (e: Exercise) => e.category === 'walking' || !!e.parts?.includes('walk-easy');
const areasOfSet = (e: Exercise, set: TrainingSet) => [...new Set([...bodyAreas(e), ...(outside(e) && (set.seconds ?? 0) >= LONG ? ['engine' as const] : [])])];

const GROW: Partial<Record<Area, number>> = { engine: 3 };
const KEEP: Partial<Record<Area, number>> = { engine: 2 };
const FADES_AFTER = 14;

function daysByArea(h: Pick<History, 'sets' | 'library'>): Map<Area, Set<Day>> {
  const out = new Map<Area, Set<Day>>(AREAS.map((a) => [a, new Set()]));
  for (const set of h.sets) {
    const e = h.library.find(set.step_id);
    if (e && (amountOf(e, set) > 0 || (set.attempts ?? 0) > 0)) for (const a of areasOfSet(e, set)) out.get(a)!.add(set.day);
  }
  return out;
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function bodyState(h: History): BodyRow[] {
  const trained = daysByArea(h);
  const sore = sorePlaces(h);
  const wanted = new Set(h.profile.goals.flatMap((g) => GOAL_LADDERS[g]).map(areaOf));
  return AREAS.map((area): BodyRow => {
    const all = [...trained.get(area)!].filter((d) => d <= h.today).sort();
    const last = all.at(-1) ?? null;
    const days = all.filter((d) => daysBetween(d, h.today) < 7).length;
    const grow = GROW[area] ?? 2, keep = KEEP[area] ?? 1, goal = wanted.has(area), target = goal ? grow : keep;
    const state: BodyState = sore.areas.has(area) ? 'Resting' : !last ? 'Not started' : days >= grow ? 'Growing' : days >= keep ? 'Kept' : daysBetween(last, h.today) > FADES_AFTER ? 'Fading' : 'Due';
    const more = target - days, week = `${count(days, 'day')} in the last seven`;
    const text = state === 'Resting' ? 'It hurt in your Body Check, so it rests.' : state === 'Not started' ? 'Nothing recorded yet.'
      : state === 'Growing' ? `${week}. That’s often enough to improve.` : state === 'Kept' ? (more > 0 ? `${week}. ${count(more, 'more day')} to improve.` : `${week}. That’s enough to keep it.`)
        : state === 'Fading' ? `Last trained ${describeDay(last!, h.today)}. Bring it back gently.` : days ? `${week}. One more keeps it.` : `Last trained ${describeDay(last!, h.today)}. One session keeps it.`;
    return { area, title: NAMES[area], state, goal, days, target, last, text };
  });
}

/** Minutes of running, walking, riding, skating and cardio in the last seven days, from recorded times only. */
export function movingMinutes(h: Pick<History, 'sets' | 'library' | 'today'>): number {
  const seconds = h.sets.reduce((n, s) => {
    const ago = daysBetween(s.day, h.today), e = ago >= 0 && ago < 7 ? h.library.find(s.step_id) : null;
    return e && (outside(e) || walks(e) || kindOf(e) === 'cardio') ? n + (s.seconds ?? 0) : n;
  }, 0);
  return Math.round(seconds / 60);
}

const HARD: Area[] = ['push', 'pull', 'legs', 'engine'];
/** Skill and balance need a fresh head. Mobility and a run come after strength. */
const ORDER: Area[] = ['skill', 'balance', 'legs', 'push', 'pull', 'core', 'mobility', 'engine'];
const URGENT: Record<BodyState, number> = { Fading: 3, 'Not started': 2, Due: 1, Kept: 0, Growing: 0, Resting: 0 };

/** One session from what is still missing this week. What you only keep gets fewer sets, not easier ones. */
export function bodyPlan(h: History): Built {
  const { library, profile } = h;
  const rows = bodyState(h);
  const progress = allProgress(h);
  const left: Built['left'] = [];
  const practised = new Set(h.sets.map((s) => s.step_id));
  const run = runToday(h);
  const planned = !!run && run.state.status !== 'finished';
  const attempt = attemptSoon(h);

  const missing = rows.filter((r) => {
    if (r.state === 'Resting') { left.push({ title: r.title, why: 'hurt in your Body Check' }); return false; }
    if (r.days >= r.target) return false;
    if (r.area === 'skill' && !r.goal && !r.last) return false; // Nobody has to learn a skill.
    if (attempt && HARD.includes(r.area)) { left.push({ title: r.title, why: 'rests before your record attempt' }); return false; }
    if (r.area === 'engine' && planned) { left.push({ title: r.title, why: 'is in your running plan' }); return false; }
    if (r.area === 'legs' && planned && (run!.due || run!.spare)) { left.push({ title: r.title, why: 'should rest for your running plan' }); return false; }
    if (HARD.includes(r.area) && r.last && daysBetween(r.last, h.today) <= 1) { left.push({ title: r.title, why: r.last === h.today ? 'was trained today' : 'was trained yesterday' }); return false; }
    return true;
  }).sort((a, b) => Number(b.goal) - Number(a.goal) || URGENT[b.state] - URGENT[a.state]);
  const open = new Set(missing.map((r) => r.area));
  const goalAreas = new Set(rows.filter((r) => r.goal).map((r) => r.area));

  const plan: PlanItem[] = [];
  const add = (step: Exercise, item: PlanItem) => {
    // Rather one set than none.
    for (let sets = item.sets; sets > 0; sets--) {
      const next = [...plan, { ...item, sets }];
      if (planMinutes(next, library) <= profile.minutes_per_day) { plan.push({ ...item, sets }); for (const a of bodyAreas(step)) open.delete(a); return true; }
    }
    return false;
  };
  const fewer = (item: PlanItem, areas: Area[]) => (areas.some((a) => goalAreas.has(a)) ? item : { ...item, sets: Math.max(1, item.sets - 1) });

  // A combo you can do already may cover two areas at once.
  const covers = (e: Exercise) => bodyAreas(e).filter((a) => a !== 'skill');
  const combo = library.all.filter((e) => e.parts && !e.deleted && !riskOf(e, library) && practised.has(e.id) && covers(e).length > 1 && covers(e).every((a) => open.has(a)) && !allowed(e, h) && qualifyingDays(e, h.sets).length > 0)
    .sort((a, b) => covers(b).length - covers(a).length)[0];
  if (combo) add(combo, fewer(planItem(combo), covers(combo)));

  const pick = (area: Area): { step: Exercise | null; why: string } => {
    const ladders = library.ladders.filter((l) => areaOf(l.id) === area && (l.kind === 'body' || profile.goals.some((g) => GOAL_LADDERS[g].includes(l.id)) || l.steps.some((s) => practised.has(s.id))));
    const at = (l: (typeof ladders)[number]) => (profile.medical_flag ? Math.min(1, progress[l.id].current) : progress[l.id].current);
    const steps = ladders.flatMap((l) => l.steps.slice(0, at(l) + 1).reverse().map((s) => library.find(s.id)!));
    const level = Math.max(0, ...ladders.map(at));
    const others = library.all.filter((e) => !e.deleted && !e.parts && !e.own && !e.ladder && !e.restful && bodyAreas(e).includes(area) && (area === 'skill' ? practised.has(e.id) : e.level <= level)).sort((a, b) => b.level - a.level);
    const options = [...steps, ...others];
    return { step: options.find((e) => !allowed(e, h)) ?? null, why: options[0] ? allowed(options[0], h) ?? 'has no exercise for you yet' : 'has no exercise for you yet' };
  };
  for (const { area, title } of missing) {
    if (!open.has(area)) continue;
    const { step, why } = pick(area);
    if (!step) { left.push({ title, why }); continue; }
    const spare = profile.minutes_per_day - planMinutes(plan, library);
    const item = step.ladder === 'engine' ? runItem(h, spare) : fewer(planItem(step), [area]);
    if (!add(step, item)) left.push({ title, why: 'needs more time than you have today' });
  }

  const place = (item: PlanItem) => Math.min(...bodyAreas(library.find(item.step_id)!).map((a) => ORDER.indexOf(a)));
  plan.sort((a, b) => place(a) - place(b));

  const intensity = readiness(h.nights.find((n) => n.day === h.today));
  const final = intensity === 'light' ? lighten(plan, library) : plan;
  return { plan: final, minutes: planMinutes(final, library), intensity, left };
}
