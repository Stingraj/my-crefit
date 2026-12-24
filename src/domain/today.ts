import type { Exercise, Library } from '@/content/library';
import { LEVELS, type Equipment, type LadderId } from '@/content/path';
import type { BodyCheck, Outing, PlanItem, Profile, Session, TrainingSet } from '@/db/repo';

import { AREA_NAMES, currentLevels, ladderStarts, placements, weakLinks, type Area } from './bodyCheck';
import { addDays, daysBetween, describeDay, weekOf, type Day } from './dates';
import { amountOf, beats, bestOf, formatAmount, formatBest, ladderProgress, qualifyingDays, stageOf, type LadderProgress } from './evidence';
import { formatKm, isRun, proof, runFacts, runsLately } from './runs';

/** A statement that comes straight from saved entries. The coach may only use numbers from these. */
export type Fact = { text: string; from: string };

export type History = { profile: Profile; checks: BodyCheck[]; sessions: Session[]; sets: TrainingSet[]; outings: Outing[]; library: Library; today: Day };

export type Advice = {
  kind: 'check' | 'train' | 'rest' | 'done';
  /** One recommendation in one or two sentences. */
  message: string;
  /** Why the coach says it, in the order it was decided. */
  reasons: string[];
  facts: Fact[];
  title: string;
  focus: LadderId | null;
  plan: PlanItem[];
  minutes: number;
};

const HARD: LadderId[] = ['push', 'pull', 'legs', 'engine', 'handstand', 'skateboard'];
const GOAL_LADDERS: Record<Profile['goals'][number], LadderId[]> = {
  strength: ['push', 'pull', 'legs', 'core'], skills: ['handstand', 'skateboard', 'katana', 'balance'], running: ['engine', 'legs'],
  mobility: ['mobility', 'balance'], consistency: [],
};

/** How the coach names an area in a sentence. Skills use their own name. */
const NOUNS: Partial<Record<LadderId, string>> = {
  push: 'pushing strength', pull: 'pulling strength', legs: 'leg strength', core: 'core strength', balance: 'balance', mobility: 'mobility', engine: 'running',
};
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function allProgress(h: Pick<History, 'checks' | 'sets' | 'library'>): Record<LadderId, LadderProgress> {
  const starts = ladderStarts(h.checks[0]?.results ?? []);
  return Object.fromEntries(h.library.ladders.map((l) => {
    const sets = l.steps.flatMap((step) => proof(h.library.find(step.id)!, h.sets, h.library));
    return [l.id, ladderProgress(l, sets, starts[l.id] ?? 0)];
  })) as Record<LadderId, LadderProgress>;
}

/** The ladder an exercise trains. A bench press also counts as pushing, and the user's own run as running. */
const areaOf = (e: Exercise | null): LadderId | undefined => e?.ladder ?? e?.area ?? (isRun(e) ? 'engine' : undefined);

export function trainedDays(sets: readonly TrainingSet[]): Day[] {
  return [...new Set(sets.map((s) => s.day))].sort();
}

/** A ladder's name, or what the user renamed it to. */
export const ladderName = (h: Pick<History, 'profile' | 'library'>, id: LadderId) => h.profile.skill_names[id] ?? h.library.ladders.find((l) => l.id === id)!.title;

const has = (profile: Profile, need: Equipment | undefined) => !need || profile.equipment.includes(need);

/** Body parts to leave alone: chosen in the profile, or reported as painful in the latest Body Check. */
export function sorePlaces(h: Pick<History, 'profile' | 'checks'>): { parts: Set<string>; areas: Set<Area> } {
  const areas = new Set(placements(h.checks[0]?.results ?? []).filter((p) => p.pain).map((p) => p.area));
  return { parts: new Set(h.profile.pain_areas), areas };
}

/** Rough time for one plan item: work plus rest. */
export function itemMinutes(item: PlanItem, library: Library): number {
  const step = library.find(item.step_id);
  if (!step) return 0;
  const sides = step.perSide ? 2 : 1;
  const work = step.measure === 'hold' ? item.amount : step.measure === 'reps' ? item.amount * 4 : step.measure === 'distance' ? item.amount * 0.42 : (step.rule.tries ?? 10) * 30;
  return (item.sets * (work * sides + item.rest)) / 60;
}

/** One plan line in words, such as "3 sets of 12 reps". */
export function describePlan(step: Exercise, item: PlanItem): string {
  if (step.measure === 'attempts') return `${step.rule.tries} tries`;
  return `${item.sets > 1 ? `${item.sets} sets of ` : ''}${formatAmount(step, item.amount)}${step.perSide ? ' on each side' : ''}`;
}

export function planItem(step: Exercise): PlanItem {
  const long = step.measure === 'distance' || (step.measure === 'hold' && step.rule.amount >= 600);
  return { step_id: step.id, sets: step.rule.sets, amount: step.rule.amount, rest: long && step.rule.sets === 1 ? 0 : step.measure === 'attempts' ? 0 : step.measure === 'hold' ? 60 : 90 };
}

export function decide(h: History): Advice {
  const { profile, today } = h;
  const check = h.checks[0];
  const days = trainedDays(h.sets);
  const progress = allProgress(h);
  const nothing = { plan: [], minutes: 0, focus: null, facts: [], reasons: [] } as const;

  if (days.includes(today)) {
    const session = h.sessions.find((s) => s.day === today);
    const mine = h.sets.filter((s) => s.day === today);
    return {
      ...nothing, kind: 'done', title: 'Done for today', plan: [],
      message: 'You trained today. Eat, drink and sleep, and come back tomorrow.',
      reasons: ['Strength is built while you recover, so one good session a day is enough.'],
      facts: [{ text: `${mine.length} ${mine.length === 1 ? 'set' : 'sets'} recorded today`, from: session?.title ?? 'Today’s session' }, ...(runsLately(h) ? runFacts(h) : [])],
    };
  }

  if (!check) {
    return {
      ...nothing, kind: 'check', title: 'Start with a Body Check', plan: [], minutes: 8,
      message: 'I don’t know your level yet. Eight minutes of testing tells me where to start.',
      reasons: ['A plan without a starting level would be a guess.'], facts: [{ text: 'No Body Check saved yet', from: 'Your history' }],
    };
  }

  const inARow = [1, 2, 3].every((n) => days.includes(addDays(today, -n)));
  const weekDone = weekOf(today).filter((d) => days.includes(d)).length;
  const place = currentLevels(check.results, progress);
  const weak = weakLinks(place);
  const sore = sorePlaces(h);
  const restDay = inARow || weekDone >= Math.max(profile.days_per_week, 1);

  // Also stops the coach from asking for push-ups on the day after a bench press.
  const lastDay = (id: LadderId) => h.sets.filter((s) => areaOf(h.library.find(s.step_id)) === id).reduce<Day | null>((best, s) => (!best || s.day > best ? s.day : best), null);
  const wanted = new Set(profile.goals.flatMap((g) => GOAL_LADDERS[g]));

  const usable = h.library.ladders.filter((ladder) => {
    const step = ladder.steps[progress[ladder.id].current];
    if (profile.medical_flag && HARD.includes(ladder.id)) return false;
    if (!has(profile, step.needs)) return false;
    if (step.loads.some((part) => sore.parts.has(part))) return false;
    if (ladder.kind === 'body' && sore.areas.has(ladder.id as Area)) return false;
    // Skills with their own equipment only appear when they were chosen as a goal.
    return ladder.kind === 'body' || wanted.has(ladder.id);
  }).map((ladder) => {
    const last = lastDay(ladder.id);
    const gap = last ? daysBetween(last, today) : 30;
    const isWeak = weak.includes(ladder.id as Area);
    const score = (isWeak ? 6 : 0) + (wanted.has(ladder.id) ? 4 : 0) + Math.min(gap, 10) - (HARD.includes(ladder.id) && gap < 2 ? 20 : 0);
    return { ladder, last, gap, isWeak, score, step: h.library.find(ladder.steps[progress[ladder.id].current].id)! };
  }).sort((a, b) => b.score - a.score);

  const easyOnly = usable.filter((u) => !HARD.includes(u.ladder.id));
  const pool = restDay ? easyOnly.filter((u) => u.ladder.id === 'mobility' || u.ladder.id === 'balance') : usable;
  const restFacts: Fact[] = [{ text: inARow ? 'You trained on each of the last 3 days' : `${weekDone} of ${profile.days_per_week} training days done this week`, from: 'Your sessions' }];
  const main = pool[0];

  if (!main) {
    return restDay
      ? { ...nothing, kind: 'rest', title: 'Rest day', plan: [], message: inARow ? 'Three days in a row is good work. Rest today.' : 'You reached your goal for this week. Rest today.', reasons: ['Your body adapts between sessions, not during them.'], facts: restFacts }
      : { ...nothing, kind: 'rest', title: 'Let it settle', plan: [], message: 'Every exercise I would pick loads something that hurts. Rest, and see a doctor or physiotherapist if it continues.', reasons: ['You marked body parts that hurt. I leave out everything that loads them.'], facts: profile.pain_areas.map((p) => ({ text: `You marked your ${p} as painful`, from: 'Your profile' })) };
  }

  // Fill the available time: the main step first, then support that does not repeat it.
  const plan: PlanItem[] = [];
  let minutes = restDay ? 0 : 5; // warm-up
  const limit = restDay ? Math.min(15, profile.minutes_per_day) : profile.minutes_per_day;
  const isRun = (id: LadderId) => id === 'engine';
  for (const pick of pool) {
    if (plan.length >= 3) break;
    if (plan.length && (isRun(pick.ladder.id) || isRun(main.ladder.id) && HARD.includes(pick.ladder.id))) continue;
    if (pick.score < -5 && plan.length) continue;
    const item = planItem(pick.step);
    const cost = itemMinutes(item, h.library);
    if (plan.length && minutes + cost > limit) continue;
    plan.push(item);
    minutes += cost;
  }
  if (minutes > limit) {
    const first = plan[0]!;
    while (first.sets > 1 && minutes > limit) { minutes -= itemMinutes({ ...first, sets: 1 }, h.library); first.sets--; }
  }

  const facts: Fact[] = [];
  const reasons: string[] = [];
  const level = place.find((p) => p.area === (main.ladder.id as Area));
  const name = NOUNS[main.ladder.id] ?? (profile.skill_names[main.ladder.id] ?? main.ladder.title).toLowerCase();
  const proven = proof(main.step, h.sets, h.library);
  const best = bestOf(main.step, proven);
  const goalDays = qualifyingDays(main.step, proven).length;
  const target = formatAmount(main.step, main.step.rule.amount);
  let message: string;

  if (restDay) {
    message = `${inARow ? 'Three days in a row is good work.' : 'You reached your goal for this week.'} Keep today light: ${main.step.title.toLowerCase()} and nothing hard.`;
    facts.push(...restFacts);
    reasons.push('Easy movement helps you recover without adding load.');
  } else if (best && goalDays > 0) {
    const left = main.step.rule.days - goalDays;
    message = `${main.step.title}: ${goalDays} of ${main.step.rule.days} days done. ${left === 1 ? 'One more good day and you move up.' : 'Match it again today.'}`;
    facts.push({ text: `You met the target for ${main.step.title.toLowerCase()} on ${goalDays} ${goalDays === 1 ? 'day' : 'days'}`, from: 'Your sets' });
  } else if (best && main.ladder.id === 'engine' && main.step.measure === 'distance' && main.step.rule.sets === 1) {
    message = `Your best towards ${target} is ${formatKm(best.amount)}. Try the full distance today, at a pace you can hold.`;
  } else if (best) {
    message = `Your best ${main.step.title.toLowerCase()} is ${formatBest(main.step, best)}. Aim for ${target} today, with clean form.`;
    facts.push({ text: `Best ${main.step.title.toLowerCase()}: ${formatBest(main.step, best)}`, from: `Your sets, ${describeDay(best.day, today)}` });
  } else if (main.isWeak && level?.level != null) {
    message = `Your weakest area is ${name}. Start with ${main.step.title.toLowerCase()} today.`;
  } else {
    message = `Today is for ${name}. Start with ${main.step.title.toLowerCase()} and stop while it still looks clean.`;
  }

  if (level?.level != null) facts.push({ text: `${AREA_NAMES[level.area]}: ${LEVELS[level.level]}. ${level.why}`, from: level.earned ? 'Your sessions' : `Body Check, ${describeDay(check.day, today)}` });
  if (main.ladder.id === 'engine' || runsLately(h)) facts.push(...runFacts(h));
  if (!restDay) {
    if (main.isWeak) reasons.push(`${capital(name)} is one of your two weakest areas, and it limits the others.`);
    if (wanted.has(main.ladder.id)) reasons.push('It fits the goals you chose.');
    reasons.push(main.last ? `You last trained it ${describeDay(main.last, today)}.` : 'You haven’t trained it in MOTION yet.');
  }
  if (profile.medical_flag) reasons.push('You told me a health condition limits your training, so I keep to light work until you change that in your profile.');
  if (sore.parts.size) reasons.push(`I left out everything that loads your ${[...sore.parts].join(' and ')}.`);
  const age = daysBetween(check.day, today);
  if (age >= 28) reasons.push(`Your Body Check is ${age} days old. Repeat it soon so your levels stay true.`);

  return { kind: restDay ? 'rest' : 'train', title: restDay ? 'Light day' : [...new Set(plan.map((p) => ladderName(h, h.library.find(p.step_id)!.ladder!)))].join(', ').replace(/, ([^,]*)$/, ' and $1'), message, reasons, facts, focus: main.ladder.id, plan, minutes: Math.max(5, Math.round(minutes / 5) * 5) };
}

/** How long a session took. A run typed in afterwards counts with its own time, not the time it took to type. */
export function sessionMinutes(session: Pick<Session, 'id' | 'started_at' | 'finished_at'>, sets: readonly TrainingSet[]): number {
  const open = session.finished_at ? (Date.parse(session.finished_at) - Date.parse(session.started_at)) / 1000 : 0;
  const recorded = sets.reduce((n, s) => (s.session_id === session.id ? n + (s.seconds ?? 0) : n), 0);
  return Math.max(1, Math.round(Math.max(open, recorded) / 60));
}

/**
 * The length of a session while its sets are being typed in or corrected. A saved session gets longer
 * or shorter by what changed in its recorded times. `onlyRuns` is for a new entry with nothing but steady runs.
 */
export function followTime(saved: { minutes: number; sets: readonly Timed[] } | null, sets: readonly Timed[], onlyRuns = false): number {
  const seconds = (list: readonly Timed[]) => list.reduce((n, s) => n + (s.seconds ?? 0), 0);
  if (saved) return Math.max(1, Math.round(saved.minutes + (seconds(sets) - seconds(saved.sets)) / 60));
  const own = Math.round(seconds(sets) / 60);
  return onlyRuns && sets.length && sets.every((s) => s.seconds) ? Math.max(1, own) : Math.max(30, own);
}
type Timed = Pick<TrainingSet, 'seconds'>;

/** What changed because of one session. Compares it with everything recorded before. */
export function sessionReview(session: Session, sets: readonly TrainingSet[], library: Library): { id: string; title: string; detail: string; record: boolean }[] {
  const mine = sets.filter((s) => s.session_id === session.id);
  const before = sets.filter((s) => s.session_id !== session.id && s.day <= session.day);
  return [...new Set(mine.map((s) => s.step_id))].map((id) => {
    const step = library.find(id);
    const count = mine.filter((s) => s.step_id === id).length;
    const amount = `${count} ${count === 1 ? 'set' : 'sets'}`;
    if (!step) return { id, title: 'Unknown exercise', detail: amount, record: false };
    const now = bestOf(step, mine);
    const old = bestOf(step, before);
    if (!now) return { id, title: step.title, detail: `${amount}, no clean one yet`, record: false };
    if (old && beats(now, old)) return { id, title: step.title, detail: `New best: ${formatBest(step, now)}, up from ${old.weight ? formatBest(step, old) : old.amount}`, record: true };
    return { id, title: step.title, detail: `${amount}, best ${formatBest(step, now)}${old ? '' : '. Your first record here'}`, record: false };
  });
}

const REST_IS_LONG = 14;

/** What was trained before and has been left alone for two weeks or more, longest first. */
export function neglected(h: History): { id: string; ladder?: LadderId; title: string; last: Day; days: number }[] {
  const last = new Map<string, Day>();
  for (const set of h.sets) {
    const e = h.library.find(set.step_id);
    if (!e || e.deleted) continue;
    const key = e.ladder ?? (e.skill ? e.id : areaOf(e));
    if (key && (last.get(key) ?? '') < set.day) last.set(key, set.day);
  }
  return [...last].flatMap(([key, day]) => {
    const days = daysBetween(day, h.today);
    if (days < REST_IS_LONG) return [];
    const ladder = h.library.ladders.find((l) => l.id === key);
    return [ladder ? { id: key, ladder: ladder.id, title: ladderName(h, ladder.id), last: day, days } : { id: key, title: h.library.find(key)!.title, last: day, days }];
  }).sort((a, b) => b.days - a.days);
}

/** What to do next with one exercise, from its own records. */
export function nextPractice(step: Exercise, sets: readonly TrainingSet[]): string {
  const { rule } = step;
  const mine = sets.filter((s) => s.step_id === step.id);
  const harder = step.harder ? ` To go further: ${step.harder.charAt(0).toLowerCase()}${step.harder.slice(1)}` : '';
  if (!mine.length) return step.measure === 'attempts' ? `Start with ${rule.tries} tries and count every one, clean or missed.` : 'Do one easy session first. It shows you where you start.';
  const good = qualifyingDays(step, sets).length;
  const stage = stageOf(step, sets);
  if (stage === 'Mastered') return `You have ${good} good days. Practise it now and then to keep it.${harder}`;
  if (stage === 'Consistent') return `You reach your target reliably.${harder}`;
  if (good) return `${good} of ${rule.days} good days done. Reach your target again on another day.`;
  if (step.measure === 'attempts') {
    const day = mine.reduce((a, b) => (b.day > a ? b.day : a), '');
    const last = mine.filter((s) => s.day === day);
    const tries = last.reduce((n, s) => n + (s.attempts ?? 0), 0);
    const clean = last.reduce((n, s) => n + (s.successes ?? 0), 0);
    if (!clean) return `No clean one in your last ${tries} tries. ${step.easier ? `Make it easier: ${step.easier.charAt(0).toLowerCase()}${step.easier.slice(1)}` : 'Slow it down or split it into parts.'}`;
    return `Last time ${clean} of ${tries} were clean. Your target is ${rule.amount} of ${rule.tries}.`;
  }
  const best = bestOf(step, mine);
  if (!best) return 'Do one easy session first. It shows you where you start.';
  if (best.amount < rule.amount) {
    const next = Math.min(rule.amount, best.amount + Math.max(1, Math.ceil(best.amount * 0.1)));
    return `Your best is ${formatBest(step, best)}. Aim for ${formatAmount(step, next)} next time.`;
  }
  const perDay = new Map<Day, number>();
  for (const s of mine) if (amountOf(step, s) >= rule.amount) perDay.set(s.day, (perDay.get(s.day) ?? 0) + 1);
  const most = Math.max(...perDay.values());
  return `You did ${most === 1 ? 'one set' : `${most} sets`} of ${formatAmount(step, rule.amount)} in one day. Your target is ${rule.sets * (step.perSide ? 2 : 1)} sets.`;
}
