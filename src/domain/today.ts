import { findExercise } from '@/content/exercises';
import { LADDER_BY_ID, LADDERS, LEVELS, type Equipment, type LadderId, type Step } from '@/content/path';
import type { BodyCheck, Meal, PlanItem, Profile, Session, TrainingSet, WaterDay, Weight } from '@/db/repo';

import { AREA_NAMES, currentLevels, ladderStarts, placements, weakLinks, type Area } from './bodyCheck';
import { addDays, daysBetween, describeDay, weekOf, type Day } from './dates';
import { bestOf, formatAmount, ladderProgress, qualifyingDays, recordOf, type LadderProgress } from './evidence';
import { QUALITIES, readiness, sayLength, sleepMinutes, type Intensity, type Night } from './sleep';

/** A statement that comes straight from saved entries. The coach may only use numbers from these. */
export type Fact = { text: string; from: string };

export type History = {
  profile: Profile; checks: BodyCheck[]; sessions: Session[]; sets: TrainingSet[]; today: Day;
  /** Newest first. */
  nights: Night[];
  /** These three are oldest first. */
  meals: Meal[]; weights: Weight[]; water: WaterDay[];
};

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
  /** Set by last night's sleep. */
  intensity: Intensity;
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

export function allProgress(h: Pick<History, 'checks' | 'sets'>): Record<LadderId, LadderProgress> {
  const starts = ladderStarts(h.checks[0]?.results ?? []);
  return Object.fromEntries(LADDERS.map((l) => [l.id, ladderProgress(l, h.sets, starts[l.id] ?? 0)])) as Record<LadderId, LadderProgress>;
}

export function trainedDays(sets: readonly TrainingSet[]): Day[] {
  return [...new Set(sets.map((s) => s.day))].sort();
}

const has = (profile: Profile, need: Equipment | undefined) => !need || profile.equipment.includes(need);

/** Body parts to leave alone: chosen in the profile, or reported as painful in the latest Body Check. */
export function sorePlaces(h: Pick<History, 'profile' | 'checks'>): { parts: Set<string>; areas: Set<Area> } {
  const areas = new Set(placements(h.checks[0]?.results ?? []).filter((p) => p.pain).map((p) => p.area));
  return { parts: new Set(h.profile.pain_areas), areas };
}

/** Rough time for one plan item: work plus rest. */
export function itemMinutes(item: PlanItem): number {
  const step = findExercise(item.step_id)!.step;
  const sides = step.perSide ? 2 : 1;
  const work = step.measure === 'hold' ? item.amount : step.measure === 'reps' ? item.amount * 4 : step.measure === 'distance' ? item.amount * 0.42 : (step.rule.tries ?? 10) * 30;
  return (item.sets * (work * sides + item.rest)) / 60;
}

export function planItem(step: Step): PlanItem {
  const extra = findExercise(step.id)?.extra;
  if (extra) return { step_id: step.id, sets: step.rule.sets, amount: step.rule.amount, rest: extra.rest };
  const long = step.measure === 'distance' || (step.measure === 'hold' && step.rule.amount >= 600);
  return { step_id: step.id, sets: step.rule.sets, amount: step.rule.amount, rest: long && step.rule.sets === 1 ? 0 : step.measure === 'attempts' ? 0 : step.measure === 'hold' ? 60 : 90 };
}

export function decide(h: History): Advice {
  const { profile, today } = h;
  const check = h.checks[0];
  const days = trainedDays(h.sets);
  const progress = allProgress(h);
  const night = h.nights.find((n) => n.day === today);
  const intensity = readiness(night);
  const nothing = { plan: [], minutes: 0, focus: null, facts: [], reasons: [], intensity } as const;

  if (days.includes(today)) {
    const session = h.sessions.find((s) => s.day === today);
    const mine = h.sets.filter((s) => s.day === today);
    return {
      ...nothing, kind: 'done', title: 'Done for today', plan: [],
      message: 'You trained today. Eat, drink and sleep, and come back tomorrow.',
      reasons: ['Strength is built while you recover, so one good session a day is enough.'],
      facts: [{ text: `${mine.length} ${mine.length === 1 ? 'set' : 'sets'} recorded today`, from: session?.title ?? 'Today’s session' }],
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

  const lastDay = (id: LadderId) => {
    const ids = new Set<string>(LADDER_BY_ID[id].steps.map((s) => s.id));
    return h.sets.filter((s) => ids.has(s.step_id)).reduce<Day | null>((best, s) => (!best || s.day > best ? s.day : best), null);
  };
  const wanted = new Set(profile.goals.flatMap((g) => GOAL_LADDERS[g]));

  const usable = LADDERS.filter((ladder) => {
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
    return { ladder, last, gap, isWeak, score, step: ladder.steps[progress[ladder.id].current] };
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
    const cost = itemMinutes(item);
    if (plan.length && minutes + cost > limit) continue;
    plan.push(item);
    minutes += cost;
  }
  if (minutes > limit) {
    const first = plan[0]!;
    while (first.sets > 1 && minutes > limit) { minutes -= itemMinutes({ ...first, sets: 1 }); first.sets--; }
  }

  const facts: Fact[] = [];
  const reasons: string[] = [];
  if (night && !restDay) {
    const slept = `${sayLength(sleepMinutes(night.bed_time, night.wake_time))} of sleep, and it felt ${QUALITIES[night.quality - 1]!.label.toLowerCase()}`;
    facts.push({ text: capital(slept), from: 'Your sleep, last night' });
    if (intensity === 'light') {
      for (const item of plan) if (item.sets > 1) { minutes -= itemMinutes({ ...item, sets: 1 }); item.sets--; }
      reasons.push(`You had ${slept}. I took one set off each exercise, because tired muscles learn less and get hurt more easily.`);
    } else if (intensity === 'strong') reasons.push(`You had ${slept}. That makes today a good day to go for a record.`);
  }
  const level = place.find((p) => p.area === (main.ladder.id as Area));
  const name = NOUNS[main.ladder.id] ?? (profile.skill_names[main.ladder.id] ?? main.ladder.title).toLowerCase();
  const best = bestOf(main.step, h.sets);
  const goalDays = qualifyingDays(main.step, h.sets).length;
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
  } else if (best) {
    message = `Your best ${main.step.title.toLowerCase()} is ${formatAmount(main.step, best.amount)}. Aim for ${target} today, with clean form.`;
    facts.push({ text: `Best ${main.step.title.toLowerCase()}: ${formatAmount(main.step, best.amount)}`, from: `Your sets, ${describeDay(best.day, today)}` });
  } else if (main.isWeak && level?.level != null) {
    message = `Your weakest area is ${name}. Start with ${main.step.title.toLowerCase()} today.`;
  } else {
    message = `Today is for ${name}. Start with ${main.step.title.toLowerCase()} and stop while it still looks clean.`;
  }

  if (level?.level != null) facts.push({ text: `${AREA_NAMES[level.area]}: ${LEVELS[level.level]}. ${level.why}`, from: level.earned ? 'Your sessions' : `Body Check, ${describeDay(check.day, today)}` });
  if (!restDay) {
    if (main.isWeak) reasons.push(`${capital(name)} is one of your two weakest areas, and it limits the others.`);
    if (wanted.has(main.ladder.id)) reasons.push('It fits the goals you chose.');
    reasons.push(main.last ? `You last trained it ${describeDay(main.last, today)}.` : 'You haven’t trained it in MOTION yet.');
  }
  if (profile.medical_flag) reasons.push('You told me a health condition limits your training, so I keep to light work until you change that in your profile.');
  if (sore.parts.size) reasons.push(`I left out everything that loads your ${[...sore.parts].join(' and ')}.`);
  const age = daysBetween(check.day, today);
  if (age >= 28) reasons.push(`Your Body Check is ${age} days old. Repeat it soon so your levels stay true.`);

  return { kind: restDay ? 'rest' : 'train', title: restDay ? 'Light day' : [...new Set(plan.map((p) => { const l = findExercise(p.step_id)!.ladder!; return profile.skill_names[l.id] ?? l.title; }))].join(', ').replace(/, ([^,]*)$/, ' and $1'), message, reasons, facts, intensity, focus: main.ladder.id, plan, minutes: Math.max(5, Math.round(minutes / 5) * 5) };
}

/** How long a session took. A run typed in afterwards counts with its own time, not the time it took to type. */
export function sessionMinutes(session: Pick<Session, 'id' | 'started_at' | 'finished_at'>, sets: readonly TrainingSet[]): number {
  const open = session.finished_at ? (Date.parse(session.finished_at) - Date.parse(session.started_at)) / 1000 : 0;
  const recorded = sets.reduce((n, s) => (s.session_id === session.id ? n + (s.seconds ?? 0) : n), 0);
  return Math.max(1, Math.round(Math.max(open, recorded) / 60));
}

/** What changed because of one session. Compares it with everything recorded before. */
export function sessionReview(session: Session, sets: readonly TrainingSet[]): { title: string; detail: string; record: boolean }[] {
  const mine = sets.filter((s) => s.session_id === session.id);
  const before = sets.filter((s) => s.session_id !== session.id && s.day <= session.day);
  return [...new Set(mine.map((s) => s.step_id))].flatMap((id): { title: string; detail: string; record: boolean }[] => {
    const found = findExercise(id);
    if (!found) return [];
    const { step } = found;
    const now = recordOf(step, mine);
    const old = recordOf(step, before);
    const count = mine.filter((s) => s.step_id === id).length;
    const sets_ = `${count} ${count === 1 ? 'set' : 'sets'}`;
    if (!now) return [{ title: step.title, detail: `${sets_}, no clean one yet`, record: false }];
    const text = (r: NonNullable<typeof now>) => formatAmount(step, r.amount) + (r.kg ? ` with ${r.kg} kg` : '');
    if (old && (now.kg ?? 0) > (old.kg ?? 0)) return [{ title: step.title, detail: `New best: ${text(now)}${old.kg ? `, up from ${old.kg} kg` : ''}`, record: true }];
    if (old && now.kg === old.kg && now.amount > old.amount) return [{ title: step.title, detail: `New best: ${text(now)}, up from ${old.amount}`, record: true }];
    return [{ title: step.title, detail: `${sets_}, best ${text(now)}${old ? '' : '. Your first record here'}`, record: false }];
  });
}
