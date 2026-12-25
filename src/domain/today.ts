import { areasOf, STANDARD, type CategoryId, type Exercise, type Library } from '@/content/library';
import { LEVELS, type Equipment, type LadderId } from '@/content/path';
import type { BodyCheck, Kitchen, Meal, Outing, PlanItem, Profile, Session, TrainingSet, WaterDay, Weight } from '@/db/repo';

import { AREA_NAMES, currentLevels, ladderStarts, latestResults, weakLinks, type Area } from './bodyCheck';
import type { ChallengeLog } from './challenge';
import { addDays, daysBetween, describeDay, weekOf, type Day } from './dates';
import { amountOf, beats, bestOf, formatAmount, formatBest, ladderProgress, qualifyingDays, stageOf, type LadderProgress } from './evidence';
import { attemptSoon, type OfficialRecord } from './officialRecords';
import { proof } from './outings';
import type { Challenge } from './rewards';
import { runToday, type RunPlan } from './runPlan';
import type { DistanceGoal, Shoe } from './running';
import { QUALITIES, readiness, sayLength, sleepMinutes, type Intensity, type Night } from './sleep';
import { partName, sorePlaces } from './sore';

/** A statement that comes straight from saved entries. The coach may only use numbers from these. */
export type Fact = { text: string; from: string };

/** What the user chose for running. Progress is always worked out from the saved runs. */
export type Running = { plans: RunPlan[]; goals: DistanceGoal[]; challenges: Challenge[]; shoes: Shoe[] };

export type History = {
  profile: Profile; checks: BodyCheck[]; sessions: Session[]; sets: TrainingSet[]; library: Library; today: Day;
  /** What GPS measured. The routes themselves are not part of this. */
  outings: Outing[];
  /** Newest first. */
  nights: Night[];
  /** These three are oldest first. */
  meals: Meal[]; weights: Weight[]; water: WaterDay[];
  running: Running;
  /** Challenges over several days. */
  challenges: ChallengeLog;
  /** National and world records the user holds or wants to break. */
  official: OfficialRecord[];
  /** Your own foods and prices, planned meals and shopping ticks. */
  kitchen: Kitchen;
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
export const GOAL_LADDERS: Record<Profile['goals'][number], LadderId[]> = {
  strength: ['push', 'pull', 'legs', 'core'], skills: ['handstand', 'skateboard', 'katana', 'balance'], running: ['engine', 'legs'],
  mobility: ['mobility', 'balance'], consistency: [],
};

/** How the coach names an area in a sentence. Skills use their own name. */
const NOUNS: Partial<Record<LadderId, string>> = {
  push: 'pushing strength', pull: 'pulling strength', legs: 'leg strength', core: 'core strength', balance: 'balance', mobility: 'mobility', engine: 'running',
};
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function allProgress(h: Pick<History, 'checks' | 'sets' | 'library'>): Record<LadderId, LadderProgress> {
  const starts = ladderStarts(latestResults(h.checks));
  const setsOf = (l: Library['ladders'][number]) => (l.id === 'engine' ? l.steps.flatMap((s) => proof(h.library.find(s.id)!, h.sets, h.library)) : h.sets);
  return Object.fromEntries(h.library.ladders.map((l) => [l.id, ladderProgress(l, setsOf(l), starts[l.id] ?? 0)])) as Record<LadderId, LadderProgress>;
}

/** Sets that make a training day. Five minutes of breathing or a walk are good for you, but don't take the place of a session. */
const training = (sets: readonly TrainingSet[], library: Library) => sets.filter((s) => { const e = library.find(s.step_id); return !e?.restful && e?.category !== 'walking'; });
/** Days with training. The coach, the week on Today, the streak and Progress all count these. */
export function trainedDays(sets: readonly TrainingSet[], library: Library): Day[] {
  return [...new Set(training(sets, library).map((s) => s.day))].sort();
}

/** A ladder's name, or what the user renamed it to. */
export const ladderName = (h: Pick<History, 'profile' | 'library'>, id: LadderId) => h.profile.skill_names[id] ?? h.library.ladders.find((l) => l.id === id)!.title;

const has = (profile: Profile, need: Equipment | undefined) => !need || profile.equipment.includes(need);

const HALF_KM = 500;
const down = (metres: number) => Math.max(1000, Math.floor(metres / HALF_KM) * HALF_KM);
const LONGEST_EASY = 10_000;

/**
 * How far to run now. About one kilometre a week more than the longest run of the last six weeks,
 * because legs and tendons need longer to adapt than lungs. After a long break it starts small again.
 */
export function nextRun(h: Pick<History, 'sets' | 'library' | 'today'>): { metres: number; longest: { metres: number; day: Day } | null } {
  let longest: { metres: number; day: Day } | null = null;
  let before = 0; // More than a week ago. Runs of this week don't raise the limit again.
  for (const s of h.sets) {
    const ago = daysBetween(s.day, h.today);
    if (!s.metres || s.metres < 1000 || ago >= 42 || h.library.find(s.step_id)?.category !== 'running') continue;
    if (!longest || s.metres > longest.metres) longest = { metres: s.metres, day: s.day };
    if (ago >= 7) before = Math.max(before, s.metres);
  }
  return { metres: down(Math.max(before ? before + Math.max(1000, before * 0.1) : 3000, longest?.metres ?? 0)), longest };
}

/** The run to do next: the step you are on when you are ready for it, or an easy run that leads there. */
export function runItem(h: Pick<History, 'checks' | 'sets' | 'library' | 'today'>, minutes = Infinity): PlanItem {
  const { ladder, current, complete } = allProgress(h).engine;
  const step = h.library.find(ladder.steps[current].id)!;
  const time = Math.max(10, minutes - 5) * 60;
  if (step.measure === 'hold') return { ...planItem(step), amount: Math.min(step.rule.amount, time) };
  const { metres, longest } = nextRun(h);
  if (step.rule.sets > 1 && (longest?.metres ?? 0) >= 5000) return planItem(step);
  const goal = complete ? LONGEST_EASY : step.rule.sets > 1 ? 5000 : step.rule.amount;
  const now = Math.min(goal, metres, time / SECONDS_PER_METRE);
  return now >= goal && !complete && step.rule.sets === 1 ? planItem(step) : { step_id: 'run-easy', sets: 1, amount: down(now), rest: 0 };
}

const isRun = (step: Exercise | null | undefined) => step?.category === 'running' && step.measure === 'distance';

/** One set less for each exercise. A run gets a quarter shorter. */
export const lighten = (plan: readonly PlanItem[], library: Library): PlanItem[] => plan.map((p) => (
  p.sets === 1 && isRun(library.find(p.step_id)) ? { ...p, step_id: 'run-easy', amount: down(p.amount * 0.75) } : { ...p, sets: Math.max(1, p.sets - 1) }));

/** A slow, easy pace: seven minutes for a kilometre. */
const SECONDS_PER_METRE = 0.42;
/** An everyday walk is about 5 kilometres an hour, an everyday bike ride about 15. */
const OTHER_PACE: Partial<Record<CategoryId, number>> = { walking: 0.72, cycling: 0.24 };

/** Rough time for one plan item: work plus rest. */
export function itemMinutes(item: PlanItem, library: Library): number {
  const step = library.find(item.step_id);
  if (!step) return 0;
  const sides = step.perSide ? 2 : 1;
  const work = step.measure === 'hold' ? item.amount : step.measure === 'reps' ? item.amount * (step.repSeconds ?? 4) : step.measure === 'distance' ? item.amount * (OTHER_PACE[step.category] ?? SECONDS_PER_METRE) : (step.rule.tries ?? 10) * 30;
  return (item.sets * (work * sides + item.rest)) / 60;
}

/** One plan line in words, such as "3 sets of 12 reps". */
export function describePlan(step: Exercise, item: PlanItem): string {
  if (step.measure === 'attempts') return `${step.rule.tries} tries`;
  return `${item.sets > 1 ? `${item.sets} sets of ` : ''}${formatAmount(step, item.amount)}${step.perSide ? ' on each side' : ''}`;
}

export function planItem(step: Exercise): PlanItem {
  if (step.rest !== undefined) return { step_id: step.id, sets: step.rule.sets, amount: step.rule.amount, rest: step.rest };
  const long = step.measure === 'distance' || (step.measure === 'hold' && step.rule.amount >= 600);
  return { step_id: step.id, sets: step.rule.sets, amount: step.rule.amount, rest: long && step.rule.sets === 1 ? 0 : step.measure === 'attempts' ? 0 : step.measure === 'hold' ? 60 : 90 };
}

export function decide(h: History): Advice {
  const { profile, today } = h;
  const check = h.checks[0];
  const days = trainedDays(h.sets, h.library);
  const progress = allProgress(h);
  const run = runToday(h);
  const night = h.nights.find((n) => n.day === today);
  const intensity = readiness(night);
  const nothing = { plan: [], minutes: 0, focus: null, facts: [], reasons: [], intensity } as const;

  if (days.includes(today)) {
    const mine = training(h.sets.filter((s) => s.day === today), h.library);
    const session = h.sessions.find((s) => s.id === mine.at(-1)!.session_id);
    return {
      ...nothing, kind: 'done', title: 'Done for today', plan: [],
      message: run?.due ? 'You trained today. Today’s run is still open, if you have the energy.' : 'You trained today. Eat, drink and sleep, and come back tomorrow.',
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
  const place = currentLevels(latestResults(h.checks), progress);
  const weak = weakLinks(place);
  const sore = sorePlaces(h);
  // Runs still to come this week take training days too, so strength doesn't use them up.
  const runsAhead = run && !run.paused && run.state.status !== 'finished' ? run.state.runs.filter((r) => !r.doneOn && r.day > today && r.day <= weekOf(today)[6]!).length : 0;
  const soon = attemptSoon(h);
  const runDay = !!run?.due && !soon;
  const restDay = !!soon || runDay || inARow || weekDone + runsAhead >= Math.max(profile.days_per_week, 1);

  const lastDay = (id: LadderId) => {
    // A bench press also counts as pushing, so the coach doesn't ask for push-ups the next day.
    const trains = (stepId: string) => { const e = h.library.find(stepId); return !!e && areasOf(e).includes(id); };
    return h.sets.filter((s) => trains(s.step_id)).reduce<Day | null>((best, s) => (!best || s.day > best ? s.day : best), null);
  };
  const wanted = new Set(profile.goals.flatMap((g) => GOAL_LADDERS[g]));

  // With a health condition nothing goes above the second step, whatever the records say.
  const stepOf = (id: LadderId) => { const p = progress[id]; return h.library.find(p.ladder.steps[profile.medical_flag ? Math.min(1, p.current) : p.current]!.id)!; };
  const usable = h.library.ladders.filter((ladder) => {
    const step = stepOf(ladder.id);
    if (profile.medical_flag && HARD.includes(ladder.id)) return false;
    // The running plan decides when to run. While it is paused, nobody does.
    if (run && run.state.status !== 'finished' && ladder.id === 'engine') return false;
    if (!has(profile, step.needs)) return false;
    if (sore.why(step)) return false;
    if (ladder.id === 'legs' && run?.spare) return false;
    // Skills with their own equipment only appear when they were chosen as a goal.
    return ladder.kind === 'body' || wanted.has(ladder.id);
  }).map((ladder) => {
    const last = lastDay(ladder.id);
    const gap = last ? daysBetween(last, today) : 30;
    const isWeak = weak.includes(ladder.id as Area);
    const score = (isWeak ? 6 : 0) + (wanted.has(ladder.id) ? 4 : 0) + Math.min(gap, 10) - (HARD.includes(ladder.id) && gap < 2 ? 20 : 0);
    return { ladder, last, gap, isWeak, score, step: stepOf(ladder.id) };
  }).sort((a, b) => b.score - a.score);

  const easyOnly = usable.filter((u) => !HARD.includes(u.ladder.id));
  const pool = restDay ? easyOnly.filter((u) => u.ladder.id === 'mobility' || u.ladder.id === 'balance') : usable;
  const why = soon ? `Your record attempt is ${soon.when}, so save your strength.` : runDay ? 'Today is for your run.' : inARow ? 'Three days in a row is good work.' : runsAhead ? 'The training days you have left this week are for running.' : 'You reached your goal for this week.';
  const restFacts: Fact[] = [{ text: inARow ? 'You trained on each of the last 3 days' : `${weekDone} of ${profile.days_per_week} training days done this week`, from: 'Your sessions' }];
  if (soon) restFacts.push({ text: `${soon.title}, ${soon.when}`, from: 'Your record book' });
  if (runDay || runsAhead) restFacts.push({ text: `${run!.state.runs.filter((r) => !r.doneOn).length} planned runs left this week`.replace(/^1 planned runs/, '1 planned run'), from: 'Your running plan' });
  const main = pool[0];

  if (!main) {
    if (run?.spare && !restDay && !sore.parts.size && !sore.areas.size) return { ...nothing, kind: 'rest', title: 'Rest day', plan: [], message: `${run.spare} Nothing else is needed.`, reasons: ['Your body adapts between sessions, not during them.'], facts: restFacts };
    return restDay
      ? { ...nothing, kind: 'rest', title: runDay ? 'Beside your run' : 'Rest day', plan: [], message: runDay ? `${why} Nothing else is needed.` : `${why} Rest today.`, reasons: ['Your body adapts between sessions, not during them.'], facts: restFacts }
      : { ...nothing, kind: 'rest', title: 'Let it settle', plan: [], message: 'Every exercise I would pick loads something that hurts. Rest, and see a doctor or physiotherapist if it continues.', reasons: ['You marked body parts that hurt. I leave out everything that loads them.'], facts: profile.pain_areas.map((p) => ({ text: `You marked your ${partName(p)} as painful`, from: 'Your profile' })) };
  }

  // Fill the available time: the main step first, then support that does not repeat it.
  let plan: PlanItem[] = [];
  let minutes = restDay ? 0 : 5; // warm-up
  const limit = restDay ? Math.min(15, profile.minutes_per_day) : profile.minutes_per_day;
  const runs = (id: LadderId) => id === 'engine';
  for (const pick of pool) {
    if (plan.length >= 3) break;
    if (plan.length && (runs(pick.ladder.id) || runs(main.ladder.id) && HARD.includes(pick.ladder.id))) continue;
    if (pick.score < -5 && plan.length) continue;
    const item = runs(pick.ladder.id) ? runItem(h, limit) : planItem(pick.step);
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
  if (night && !restDay) {
    const slept = `${sayLength(sleepMinutes(night.bed_time, night.wake_time))} of sleep, and it felt ${QUALITIES[night.quality - 1]!.label.toLowerCase()}`;
    facts.push({ text: capital(slept), from: 'Your sleep, last night' });
    if (intensity === 'light') {
      const less = lighten(plan, h.library);
      const saved = plan.reduce((n, item, i) => n + itemMinutes(item, h.library) - itemMinutes(less[i]!, h.library), 0);
      plan = less;
      minutes -= saved;
      reasons.push(`You had ${slept}. ${!saved ? 'Go easy today' : plan.some((p) => isRun(h.library.find(p.step_id))) ? 'I made today shorter' : 'I took one set off each exercise'}, because tired muscles learn less and get hurt more easily.`);
    } else if (intensity === 'strong' && !profile.medical_flag) reasons.push(`You had ${slept}. That makes today a good day to go for a record.`);
  }
  const level = place.find((p) => p.area === (main.ladder.id as Area));
  const name = NOUNS[main.ladder.id] ?? (profile.skill_names[main.ladder.id] ?? main.ladder.title).toLowerCase();
  const proven = proof(main.step, h.sets, h.library);
  const best = bestOf(main.step, proven);
  const goalDays = qualifyingDays(main.step, proven).length;
  const target = formatAmount(main.step, main.step.rule.amount);
  let message: string;

  if (restDay) {
    message = runDay ? `${why} If you want more, keep it easy: ${main.step.title.toLowerCase()}.` : `${why} Keep today light: ${main.step.title.toLowerCase()} and nothing hard.`;
    facts.push(...restFacts);
    reasons.push(runDay ? 'Hard leg work on the same day would make the run worse.' : 'Easy movement helps you recover without adding load.');
  } else if (runs(main.ladder.id) && isRun(h.library.find(plan[0]!.step_id)) && plan[0]!.sets === 1) {
    const { longest } = nextRun(h);
    const amount = plan[0]!.amount;
    const goal = progress.engine.complete ? '' : amount >= main.step.rule.amount * main.step.rule.sets ? ' That’s your next step.' : ` Your next goal is ${main.step.rule.sets > 1 ? main.step.title : target}.`;
    message = `Run ${formatAmount(main.step, amount)} today, at a pace where you can still talk.${longest ? ` Your longest run in the last six weeks is ${formatAmount(main.step, longest.metres)}.` : ''}${goal}`;
    if (longest) facts.push({ text: `Longest run in the last six weeks: ${formatAmount(main.step, longest.metres)}`, from: `Your sets, ${describeDay(longest.day, today)}` });
    reasons.push('I add about one kilometre a week at most, and I keep to the time you have. Legs and tendons need longer to get used to it than your lungs.');
  } else if (best && goalDays > 0) {
    const left = main.step.rule.days - goalDays;
    message = left <= 0 ? `You finished ${main.step.title.toLowerCase()}, the last step there. Do it again today to keep it.`
      : `${main.step.title}: ${goalDays} of ${main.step.rule.days} days done. ${left === 1 ? 'One more good day and you move up.' : 'Match it again today.'}`;
    facts.push({ text: `You met the target for ${main.step.title.toLowerCase()} on ${goalDays} ${goalDays === 1 ? 'day' : 'days'}`, from: 'Your sets' });
  } else if (best) {
    message = `Your best ${main.step.title.toLowerCase()} is ${formatBest(main.step, best)}. Aim for ${target} today, with clean form.`;
    facts.push({ text: `Best ${main.step.title.toLowerCase()}: ${formatBest(main.step, best)}`, from: `Your sets, ${describeDay(best.day, today)}` });
  } else if (main.isWeak && level?.level != null) {
    message = `Your weakest area is ${name}. Start with ${main.step.title.toLowerCase()} today.`;
  } else {
    message = `Today is for ${name}. Start with ${main.step.title.toLowerCase()} and stop while it still looks clean.`;
  }
  if (run?.spare && !restDay) reasons.push(run.spare);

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

  return { kind: restDay ? 'rest' : 'train', title: runDay ? 'Beside your run' : restDay ? 'Light day' : [...new Set(plan.map((p) => ((e) => ladderName(h, (e.ladder ?? e.area)!))(h.library.find(p.step_id)!)))].join(', ').replace(/, ([^,]*)$/, ' and $1'), message, reasons, facts, intensity, focus: main.ladder.id, plan, minutes: Math.max(5, Math.round(minutes / 5) * 5) };
}

/** How long a session took. A run typed in afterwards counts with its own time, not the time it took to type. */
export function sessionMinutes(session: Pick<Session, 'id' | 'started_at' | 'finished_at'>, sets: readonly TrainingSet[]): number {
  const open = session.finished_at ? (Date.parse(session.finished_at) - Date.parse(session.started_at)) / 1000 : 0;
  const recorded = sets.reduce((n, s) => (s.session_id === session.id ? n + (s.seconds ?? 0) : n), 0);
  return Math.max(1, Math.round(Math.max(open, recorded) / 60));
}

type Timed = { id?: string; seconds: number | null };
/**
 * The length of a session in minutes while its sets are typed in or corrected. A corrected time, a new set or a removed one
 * changes a saved session by just that. Adding a missing time doesn't, because that time was always part of the session.
 * `onlyRuns` is for a new entry with nothing but runs, walks and rides.
 */
export function followTime(saved: { minutes: number; sets: readonly Timed[] } | null, sets: readonly Timed[], onlyRuns = false): number {
  const recorded = sets.reduce((n, s) => n + (s.seconds ?? 0), 0) / 60;
  if (!saved) return onlyRuns && sets.length && sets.every((s) => s.seconds) ? Math.max(1, Math.round(recorded)) : Math.max(30, Math.round(recorded));
  const before = new Map(saved.sets.map((s) => [s.id, s.seconds]));
  let change = 0;
  for (const { id, seconds } of sets) {
    const old = id ? before.get(id) : 0;
    before.delete(id);
    if (seconds && (old || !id)) change += seconds - (old ?? 0);
  }
  for (const old of before.values()) change -= old ?? 0;
  return Math.max(1, Math.round(Math.max(saved.minutes + change / 60, recorded)));
}

/** What changed because of one session. Compares it with everything recorded before. */
export function sessionReview(session: Session, sets: readonly TrainingSet[], library: Library): { id: string; title: string; detail: string; record: boolean; first: boolean }[] {
  const mine = sets.filter((s) => s.session_id === session.id);
  const before = sets.filter((s) => s.session_id !== session.id && s.day <= session.day);
  return [...new Set(mine.map((s) => s.step_id))].map((id) => {
    const step = library.find(id);
    const count = mine.filter((s) => s.step_id === id).length;
    const amount = `${count} ${count === 1 ? 'set' : 'sets'}`;
    if (!step) return { id, title: 'Unknown exercise', detail: amount, record: false, first: false };
    const now = bestOf(step, mine);
    const old = bestOf(step, before);
    if (!now) return { id, title: step.title, detail: `${amount}, no clean one yet`, record: false, first: false };
    if (old && beats(now, old)) return { id, title: step.title, detail: `New best: ${formatBest(step, now)}, up from ${old.weight || step.measure !== 'reps' ? formatBest(step, old) : old.amount}`, record: true, first: false };
    return { id, title: step.title, detail: `${amount}, best ${formatBest(step, now)}${old ? '' : '. Your first record here'}`, record: false, first: !old };
  });
}

const REST_IS_LONG = 14;

/** What was trained before and has been left alone for two weeks or more, longest first. What loads a painful place rests on purpose. */
export function neglected(h: History): { id: string; ladder?: LadderId; title: string; last: Day; days: number }[] {
  const last = new Map<string, Day>();
  for (const set of h.sets) {
    const e = h.library.find(set.step_id);
    if (!e || e.deleted) continue;
    const key = e.ladder ?? (e.skill ? e.id : e.area);
    if (key && (last.get(key) ?? '') < set.day) last.set(key, set.day);
  }
  const { why } = sorePlaces(h);
  const progress = allProgress(h);
  return [...last].flatMap(([key, day]) => {
    const days = daysBetween(day, h.today);
    if (days < REST_IS_LONG) return [];
    const ladder = h.library.ladders.find((l) => l.id === key);
    const next = ladder ? progress[ladder.id] && ladder.steps[progress[ladder.id].current] : h.library.find(key);
    if (next && why(next)) return [];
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
