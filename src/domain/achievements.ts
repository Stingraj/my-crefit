import { WARDROBE, type Wear } from '@/content/wardrobe';
import type { TrainingSet } from '@/db/repo';

import { finishedChallenges } from './challenge';
import { addDays, daysBetween, weekOf, type Day } from './dates';
import { beats, bestOf, qualifyingDays, type Best } from './evidence';
import { isWholeRun, proof } from './outings';
import { sleepMinutes, toMinutes, type Night } from './sleep';
import { trainedDays, type History } from './today';

export type AchievementGroup = 'Training days' | 'Weeks in a row' | 'Skills and records' | 'Sleep' | 'Food and water' | 'Challenges';
export type Achievement = {
  id: string; group: AchievementGroup; title: string; how: string;
  /** What stands on the badge itself. */
  mark: string;
  earnedOn: Day | null;
  /** How far along, for example 12 of 25. */
  have: number; need: number;
  /** What Mo gets for it. */
  wear: Wear | null;
};

/** Seven hours is what most adults need at least. It doesn't move with the user's own goal, so nothing earned is lost by changing it. */
const FULL_NIGHT = 420;
const STEADY = 60;
/** Two training days make a week count here. That leaves room for rest, and for weeks with a smaller goal. */
const WEEK = 2;

/** For every week in a row, the day on which it counted. The list begins again after a gap. */
function weekRuns(days: readonly Day[]): Day[][] {
  const reached = new Map<Day, Day>();
  const count = new Map<Day, number>();
  for (const day of days) {
    const monday = weekOf(day)[0]!;
    const n = (count.get(monday) ?? 0) + 1;
    count.set(monday, n);
    if (n === WEEK) reached.set(monday, day);
  }
  const runs: Day[][] = [];
  let before = '';
  for (const [monday, day] of [...reached].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (before && addDays(before, 7) === monday) runs.at(-1)!.push(day);
    else runs.push([day]);
    before = monday;
  }
  return runs;
}

/** The days on which an older best was beaten, for all exercises together. */
function recordDays(sets: readonly TrainingSet[], library: History['library']): Day[] {
  const byStep = new Map<string, Map<Day, TrainingSet[]>>();
  for (const set of sets) {
    const days = byStep.get(set.step_id) ?? byStep.set(set.step_id, new Map()).get(set.step_id)!;
    days.set(set.day, [...(days.get(set.day) ?? []), set]);
  }
  const out: Day[] = [];
  for (const [id, days] of byStep) {
    const step = library.find(id);
    if (!step) continue;
    let best: Best | null = null;
    for (const day of [...days.keys()].sort()) {
      const now = bestOf(step, days.get(day)!);
      if (!now) continue;
      if (best && beats(now, best)) out.push(day);
      if (!best || beats(now, best)) best = now;
    }
  }
  return out.sort();
}

/** The last days of every stretch of seven nights with bedtimes within an hour. */
function steadyNights(nights: readonly Night[]): { have: number; day: Day | null } {
  const sorted = [...nights].sort((a, b) => (a.day < b.day ? -1 : 1));
  // Counted from noon, so 23:30 and 00:15 are close together.
  const bed = (n: Night) => (toMinutes(n.bed_time) + 720) % 1440;
  let have = 0;
  for (let end = 0; end < sorted.length; end++) {
    let low = Infinity, high = -Infinity, length = 0;
    for (let i = end; i >= 0 && length < 7; i--) {
      if (i < end && daysBetween(sorted[i]!.day, sorted[i + 1]!.day) !== 1) break;
      low = Math.min(low, bed(sorted[i]!)); high = Math.max(high, bed(sorted[i]!));
      if (high - low > STEADY) break;
      length++;
    }
    if (length === 7) return { have: 7, day: sorted[end]!.day };
    have = length;
  }
  return { have, day: null };
}

const unique = (days: Day[]) => [...new Set(days)].sort();

/** Everything that can be earned, with the day it was earned. Nothing is stored, so a corrected record corrects it too. */
export function achievements(h: History): Achievement[] {
  const { library } = h;
  const trained = trainedDays(h.sets, library);
  const runs = weekRuns(trained);
  const longest = Math.max(0, ...runs.map((r) => r.length));
  const daysOf = (test: (set: TrainingSet) => boolean) => unique(h.sets.filter(test).map((x) => x.day));
  const byStep = new Map<string, TrainingSet[]>();
  for (const set of h.sets) { const mine = byStep.get(set.step_id); if (mine) mine.push(set); else byStep.set(set.step_id, [set]); }
  const provenOn = ({ id }: { id: string }) => { const step = library.find(id)!, mine = isWholeRun(step) ? proof(step, h.sets, library) : byStep.get(id); return mine ? qualifyingDays(step, mine)[step.rule.days - 1] ?? null : null; };
  const steps = library.ladders.flatMap((l) => l.steps.flatMap((x) => provenOn(x) ?? [])).sort();
  const paths = library.ladders.flatMap((l) => provenOn(l.steps[4]) ?? []).sort();
  const records = recordDays(h.sets, library);
  const skate = daysOf((x) => library.find(x.step_id)?.category === 'skating');
  const sword = daysOf((x) => { const e = library.find(x.step_id); return (e?.ladder ?? e?.area) === 'katana'; });
  const yoga = daysOf((x) => library.find(x.step_id)?.category === 'yoga');
  const full = unique(h.nights.filter((n) => sleepMinutes(n.bed_time, n.wake_time) >= FULL_NIGHT).map((n) => n.day));
  const steady = steadyNights(h.nights);
  const food = unique(h.meals.map((m) => m.day));
  const water = unique(h.water.filter((w) => w.ml > 0).map((w) => w.day));
  const finished = finishedChallenges(h.challenges, h);

  const wear = (id: string) => WARDROBE.find((w) => w.needs === id) ?? null;
  const one = (group: AchievementGroup, id: string, need: number, days: readonly Day[], title: string, how: string, mark = String(need)): Achievement =>
    ({ id, group, title, how, mark, need, have: Math.min(need, days.length), earnedOn: days[need - 1] ?? null, wear: wear(id) });
  const long = (n: number) => finished.filter((f) => f.challenge.days >= n).map((f) => f.day);

  return [
    ...[1, 10, 25, 50, 100, 200, 365].map((n) => one('Training days', `days-${n}`, n, trained, n === 1 ? 'First training day' : `${n} training days`, n === 1 ? 'Finish your first session.' : `Train on ${n} days. They don’t have to follow each other.`)),
    ...[2, 4, 8, 12, 26, 52].map((n): Achievement => ({
      id: `weeks-${n}`, group: 'Weeks in a row', title: `${n} weeks in a row`, how: `Train on two days or more in ${n} weeks that follow each other.`, mark: String(n), need: n, have: Math.min(n, longest),
      earnedOn: runs.flatMap((r) => r[n - 1] ?? []).sort()[0] ?? null, wear: wear(`weeks-${n}`),
    })),
    ...[1, 5, 15, 30].map((n) => one('Skills and records', `steps-${n}`, n, steps, n === 1 ? 'First step proven' : `${n} steps proven`, `Reach the goal of ${n === 1 ? 'one step' : `${n} steps`} on your training paths.`)),
    one('Skills and records', 'path-1', 1, paths, 'A whole path', 'Reach the goal of the last step on any path.', '★'),
    ...[1, 10, 50].map((n) => one('Skills and records', `records-${n}`, n, records, n === 1 ? 'Beat your best' : `${n} times better`, n === 1 ? 'Do more than ever before in an exercise you already know.' : `Beat your own best ${n} times.`, `+${n}`)),
    one('Skills and records', 'skate-5', 5, skate, 'Skater', 'Practise skateboarding on 5 days.'),
    one('Skills and records', 'sword-5', 5, sword, 'Sword student', 'Practise with a sword or staff on 5 days.'),
    one('Skills and records', 'yoga-10', 10, yoga, 'Yogi', 'Do yoga on 10 days.'),
    ...[7, 30, 100].map((n) => one('Sleep', `nights-${n}`, n, full, `${n} full nights`, `Sleep seven hours or more in ${n} nights.`)),
    { id: 'steady-7', group: 'Sleep', title: 'Steady bedtime', how: 'Go to bed within the same hour on 7 nights in a row.', mark: '7', need: 7, have: steady.have, earnedOn: steady.day, wear: wear('steady-7') },
    ...[7, 30, 100].map((n) => one('Food and water', `food-${n}`, n, food, `${n} days of food`, `Log something you ate on ${n} days. What and how much doesn’t matter.`)),
    ...[7, 30, 100].map((n) => one('Food and water', `water-${n}`, n, water, `${n} days of water`, `Log water on ${n} days.`)),
    ...[1, 3, 10].map((n) => one('Challenges', `challenge-${n === 1 ? 1 : `x${n}`}`, n, finished.map((f) => f.day), n === 1 ? 'First challenge' : `${n} challenges`, `Finish ${n === 1 ? 'a challenge of any length' : `${n} challenges`}.`, `${n}×`)),
    ...[30, 75].map((n) => one('Challenges', `challenge-${n}`, 1, long(n), `${n} days done`, `Finish a challenge of ${n} days or longer.`, String(n))),
  ];
}

export const earnedOnly = (all: readonly Achievement[]) => all.filter((a) => a.earnedOn);

/** The one that is closest, for a nudge. Ones that haven't been started don't count. */
export function nextUp(all: readonly Achievement[], count = 3): Achievement[] {
  // One of each kind, so the list isn't three numbers of the same thing.
  const seen = new Set<string>();
  return all.filter((a) => !a.earnedOn && a.have > 0).sort((a, b) => b.have / b.need - a.have / a.need).filter((a) => { const kind = a.id.replace(/-.*/, ''); return seen.has(kind) ? false : !!seen.add(kind); }).slice(0, count);
}

export const soFar = (a: Pick<Achievement, 'have' | 'need'>) => `${a.have} of ${a.need}`;
