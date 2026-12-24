import type { MealSlot, Session, TrainingSet } from '@/db/repo';

import { addDays, daysBetween, type Day } from './dates';
import { sleepMinutes, sayLength } from './sleep';
import { sessionMinutes, type History } from './today';

/**
 * Something to do on every day of a challenge. All kinds except `hand` tick themselves from what is saved.
 * `amount` is in minutes for moving and sleeping, in millilitres for water and in meals for food.
 */
export type TaskKind = 'move' | 'skill' | 'water' | 'sleep' | 'food' | 'hand';
export type Task = { id: string; kind: TaskKind; amount: number; /** Only for `hand`. */ title?: string };
/** `carry`: a missed day is added at the end. `restart`: it begins again at day 1. */
export type MissRule = 'carry' | 'restart';
export type DayChallenge = { id: string; title: string; days: number; rule: MissRule; tasks: Task[]; started_on: Day; /** The last day that counted, when it was stopped early. */ ended_on: Day | null };
/** A task that was ticked by hand. */
export type Tick = { challenge_id: string; day: Day; task_id: string };
export type ChallengeLog = { list: DayChallenge[]; ticks: Tick[] };

export const MIN_DAYS = 3, MAX_DAYS = 365, MAX_TASKS = 7;

type Records = Pick<History, 'sessions' | 'sets' | 'library' | 'water' | 'nights' | 'meals'>;

export function taskTitle(task: Task): string {
  switch (task.kind) {
    case 'move': return `Move for ${task.amount} minutes`;
    case 'skill': return 'Practise a skill';
    case 'water': return `Drink ${task.amount / 1000} ${task.amount === 1000 ? 'litre' : 'litres'} of water`;
    case 'sleep': return `Sleep ${sayLength(task.amount)} or more`;
    case 'food': return `Log ${task.amount} ${task.amount === 1 ? 'meal' : 'meals'}`;
    case 'hand': return task.title ?? 'Your own task';
  }
}

/** What was saved on each day, added up once for the whole challenge. */
function totalsFrom(h: Records, from: Day) {
  const minutes = new Map<Day, number>(), skills = new Map<Day, number>(), meals = new Map<Day, Set<MealSlot>>();
  const bySession = new Map<string, TrainingSet[]>();
  for (const set of h.sets) {
    if (set.day < from) continue;
    const mine = bySession.get(set.session_id);
    if (mine) mine.push(set); else bySession.set(set.session_id, [set]);
    if (h.library.find(set.step_id)?.skill) skills.set(set.day, (skills.get(set.day) ?? 0) + 1);
  }
  for (const s of h.sessions as readonly Session[]) if (s.day >= from) minutes.set(s.day, (minutes.get(s.day) ?? 0) + sessionMinutes(s, bySession.get(s.id) ?? []));
  for (const m of h.meals) if (m.day >= from) meals.set(m.day, (meals.get(m.day) ?? new Set()).add(m.meal));
  const water = new Map(h.water.map((w) => [w.day, w.ml]));
  const nights = new Map(h.nights.map((n) => [n.day, sleepMinutes(n.bed_time, n.wake_time)]));
  return (kind: TaskKind, day: Day): number => {
    switch (kind) {
      case 'move': return minutes.get(day) ?? 0;
      case 'skill': return skills.get(day) ?? 0;
      case 'water': return water.get(day) ?? 0;
      case 'sleep': return nights.get(day) ?? 0;
      case 'food': return meals.get(day)?.size ?? 0;
      case 'hand': return 0;
    }
  };
}

export type TaskState = { task: Task; title: string; /** How much is saved so far. */ now: number; /** Reached with saved records. */ saved: boolean; byHand: boolean; done: boolean };
export type Mark = 'done' | 'missed' | 'open' | 'ahead';
export type ChallengeState = {
  status: 'soon' | 'active' | 'done' | 'stopped';
  /** The day someone is on, from 1. It moves on at midnight, not when the last task is ticked. */
  number: number;
  /** Complete days that count at the moment. */
  count: number;
  /** The first day of this try. */
  from: Day;
  /** How often it began again after at least one complete day. */
  restarts: number;
  doneOn: Day | null;
  tasks: TaskState[];
  todayDone: boolean;
  /** Yesterday isn't complete and can still be filled in. `number` is the day someone is on after doing so. */
  rescue: { day: Day; number: number } | null;
  /** This try, day by day, with the days that are still to come. */
  days: { day: Day; mark: Mark }[];
};

/** Looks up quickly what was ticked by hand in one challenge. */
function tickedIn(c: DayChallenge, ticks: readonly Tick[]) {
  const mine = new Set(ticks.flatMap((t) => (t.challenge_id === c.id ? [`${t.day} ${t.task_id}`] : [])));
  return (day: Day, task: Task) => mine.has(`${day} ${task.id}`);
}

export function tasksOn(c: DayChallenge, day: Day, h: Records, ticks: readonly Tick[], read = totalsFrom(h, day), ticked = tickedIn(c, ticks)): TaskState[] {
  return c.tasks.map((task) => {
    const now = read(task.kind, day);
    const saved = task.kind !== 'hand' && now >= task.amount;
    const byHand = ticked(day, task);
    return { task, title: taskTitle(task), now, saved, byHand, done: saved || byHand };
  });
}

/** Where a challenge stands. Nothing of this is stored, so a workout typed in later puts everything right again. */
export function challengeState(c: DayChallenge, h: Records & { today: Day }, ticks: readonly Tick[]): ChallengeState {
  const { today } = h;
  const read = totalsFrom(h, c.started_on), ticked = tickedIn(c, ticks);
  const complete = (day: Day) => c.tasks.every((task) => ticked(day, task) || (task.kind !== 'hand' && read(task.kind, day) >= task.amount));
  const last = c.ended_on && c.ended_on < today ? c.ended_on : today;

  const walk = (given: Day | null) => {
    let from = c.started_on, count = 0, restarts = 0, doneOn: Day | null = null;
    let marks: { day: Day; mark: Mark }[] = [];
    for (let day = c.started_on; day <= last && !doneOn; day = addDays(day, 1)) {
      if (day === given || complete(day)) {
        marks.push({ day, mark: 'done' });
        if (++count === c.days) doneOn = day;
      } else if (day === today) marks.push({ day, mark: 'open' });
      else if (c.rule === 'carry') marks.push({ day, mark: 'missed' });
      else { if (count) restarts++; count = 0; marks = []; from = addDays(day, 1); }
    }
    return { from, count, restarts, doneOn, marks };
  };

  const { from, count, restarts, doneOn, marks } = walk(null);
  const status = doneOn ? 'done' : c.ended_on ? 'stopped' : today < c.started_on ? 'soon' : 'active';
  const tasks = tasksOn(c, today, h, ticks, read, ticked);
  const todayDone = marks.at(-1)?.day === today && marks.at(-1)!.mark === 'done';
  const numberOf = (n: number, done: boolean) => Math.min(c.days, n + (done ? 0 : 1));
  const yesterday = addDays(today, -1);
  const open = status === 'active' && yesterday >= c.started_on && !complete(yesterday);
  const saved = open ? walk(yesterday) : null;

  const days = [...marks];
  if (status === 'active' || status === 'soon') {
    const left = c.days - count - (marks.some((m) => m.mark === 'open') ? 1 : 0);
    for (let i = 0, day = marks.length ? addDays(marks.at(-1)!.day, 1) : from; i < left; i++, day = addDays(day, 1)) days.push({ day, mark: 'ahead' });
  }
  return {
    status, number: numberOf(count, todayDone), count, from, restarts, doneOn, tasks, todayDone, days,
    rescue: saved ? { day: yesterday, number: numberOf(saved.count, todayDone) } : null,
  };
}

/** The challenge that is running. There can be two when two phones each started one, and then the newer one counts. */
export function currentChallenge(log: ChallengeLog, h: Records & { today: Day }): { challenge: DayChallenge; state: ChallengeState } | null {
  for (const challenge of [...log.list].reverse()) {
    if (challenge.ended_on) continue;
    const state = challengeState(challenge, h, log.ticks);
    if (state.status === 'active' || state.status === 'soon') return { challenge, state };
  }
  return null;
}

/** When every finished challenge was finished, with its length. */
export function finishedChallenges(log: ChallengeLog, h: Records & { today: Day }): { challenge: DayChallenge; day: Day }[] {
  return log.list.flatMap((challenge) => {
    const { doneOn } = challengeState(challenge, h, log.ticks);
    return doneOn ? [{ challenge, day: doneOn }] : [];
  }).sort((a, b) => (a.day < b.day ? -1 : 1));
}

/** The last day of a challenge if nothing is missed from here on. */
export const lastDay = (s: Pick<ChallengeState, 'days'>, today: Day): Day => s.days.at(-1)?.day ?? today;
export const daysLeft = (s: Pick<ChallengeState, 'days'>, today: Day) => Math.max(0, daysBetween(today, lastDay(s, today)));
