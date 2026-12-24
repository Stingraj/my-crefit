import { RACES, type RaceId } from '@/content/runPlans';

import { addDays, daysBetween, fromDay, toDay, type Day } from './dates';
import { planState } from './runPlan';
import { distanceIn, goalWeeks, reachedOn, runsOf, type Run } from './running';
import type { History } from './today';

export type ChallengeKind = 'distance' | 'runs' | 'longest';
/** `month` is its first day. The target is in metres, or in runs. */
export type Challenge = { id: string; month: Day; kind: ChallengeKind; target: number };

export const monthOf = (day: Day): Day => `${day.slice(0, 7)}-01`;
export const monthEnd = (day: Day): Day => { const d = fromDay(monthOf(day)); return toDay(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); };

const reached = (kind: ChallengeKind, runs: readonly Run[], from: Day, to: Day) =>
  kind === 'distance' ? distanceIn(runs, from, to)
    : runs.filter((r) => r.day >= from && r.day <= to).reduce((n, r) => (kind === 'runs' ? n + 1 : Math.max(n, r.longest)), 0);

export type ChallengeState = { done: number; status: 'active' | 'done' | 'missed'; daysLeft: number; doneOn: Day | null };

export function challengeState({ month, kind, target }: Challenge, runs: readonly Run[], today: Day): ChallengeState {
  const end = monthEnd(month);
  const doneOn = kind === 'longest'
    ? runs.find((r) => r.day >= month && r.day <= end && r.longest >= target)?.day ?? null
    : reachedOn(runs, month, end, target, (r) => (kind === 'runs' ? 1 : r.metres));
  return { done: reached(kind, runs, month, end), status: doneOn ? 'done' : today > end ? 'missed' : 'active', daysLeft: Math.max(0, daysBetween(today, end) + 1), doneOn };
}

/** One of each kind for the month around `day`. If two phones made the same kind, the newest counts. Expects the oldest first. */
export function monthChallenges(challenges: readonly Challenge[], day: Day): Challenge[] {
  const mine = new Map(challenges.filter((c) => c.month === monthOf(day)).map((c) => [c.kind, c]));
  return (['distance', 'runs', 'longest'] as const).flatMap((kind) => mine.get(kind) ?? []);
}

/** Safe steps for a single run: a quarter more than the longest of the last six weeks, or a first 3 km. */
const LONGEST_STEP = 1.25;

/** About 10% more than last month for the days that are left, on top of what is done already. A gentle start without last month. */
export function suggestTarget(kind: ChallengeKind, runs: readonly Run[], today: Day): number {
  const month = monthOf(today);
  const before = monthOf(addDays(month, -1));
  const last = reached(kind, runs, before, monthEnd(before));
  const done = reached(kind, runs, month, today);
  if (kind === 'longest') {
    const lately = Math.max(3000, reached(kind, runs, addDays(today, -41), today) * LONGEST_STEP);
    const more = last ? Math.max(last + 500, last * 1.1) : 3000;
    return Math.max(Math.min(Math.round(more / 500), Math.floor(lately / 500)), Math.floor(done / 500) + 1) * 500;
  }
  const end = monthEnd(today);
  const left = (daysBetween(today, end) + 1) / (daysBetween(month, end) + 1);
  if (kind === 'runs') return done + Math.max(1, Math.round((last ? Math.max(last + 1, last * 1.1) : 8) * left));
  return Math.max(Math.floor(done / 1000) + 1, Math.round((done + (last ? Math.max(last + 1000, last * 1.1) : 10_000) * left) / 1000)) * 1000;
}

export type Badge = { id: string; group: 'Distance in one run' | 'Kilometres in total' | 'Weekly goals' | 'Plans' | 'Monthly challenges'; title: string; how: string;
  /** What stands on the badge itself. */
  mark: string; earnedOn: Day | null };

const FIRST = [{ id: '5', title: '5 km', metres: 5000 }, { id: '10', title: '10 km', metres: 10_000 }, { id: 'half', title: 'Half marathon', metres: 21_000 }];
const TOTALS = [25, 50, 100, 250, 500, 1000];

/** Every badge, with the day its run earned it. Nothing is stored, so a corrected run corrects the badge. */
export function badges(h: Pick<History, 'sets' | 'library' | 'today' | 'running'>): Badge[] {
  const runs = runsOf(h.sets, h.library);
  const always = '9999-12-31';
  const weeks = goalWeeks(h.running.goals, runs, h.today).sort();
  const months = [...new Set(h.running.challenges.map((c) => c.month))].flatMap((month) => monthChallenges(h.running.challenges, month))
    .flatMap((c) => challengeState(c, runs, h.today).doneOn ?? []).sort();
  const finished = (race: RaceId) => h.running.plans.filter((p) => p.race === race).flatMap((p) => planState(p, runs, h.today).finishedOn ?? []).sort()[0] ?? null;
  return [
    { id: 'first', group: 'Distance in one run', title: 'First run', mark: '1', how: 'Save your first run.', earnedOn: runs[0]?.day ?? null },
    ...FIRST.map((d): Badge => ({ id: `distance-${d.id}`, group: 'Distance in one run', title: d.title, mark: String(Math.floor(d.metres / 1000)), how: d.id === 'half' ? 'Run 21 km without splitting it.' : `Run ${d.title} without splitting it.`, earnedOn: runs.find((r) => r.longest >= d.metres)?.day ?? null })),
    ...TOTALS.map((km): Badge => ({ id: `total-${km}`, group: 'Kilometres in total', title: `${km.toLocaleString('en-IN')} km`, mark: km === 1000 ? '1k' : String(km), how: `Run ${km.toLocaleString('en-IN')} km, all runs together.`, earnedOn: reachedOn(runs, '', always, km * 1000, (r) => r.metres) })),
    ...[1, 4, 12, 26].map((n): Badge => ({ id: `goals-${n}`, group: 'Weekly goals', title: n === 1 ? 'First weekly goal' : `${n} weekly goals`, mark: `${n}×`, how: n === 1 ? 'Reach your weekly distance goal.' : `Reach your weekly distance goal in ${n} weeks. They don’t have to follow each other.`, earnedOn: weeks[n - 1] ?? null })),
    ...Object.values(RACES).map((race): Badge => ({ id: `plan-${race.id}`, group: 'Plans', title: race.id === 'half' ? 'Half marathon plan' : `${race.metres / 1000} km plan`, mark: String(Math.floor(race.metres / 1000)), how: `Finish the plan “${race.title}”.`, earnedOn: finished(race.id) })),
    ...[1, 3, 6, 12].map((n): Badge => ({ id: `challenges-${n}`, group: 'Monthly challenges', title: n === 1 ? 'First challenge' : `${n} challenges`, mark: `${n}×`, how: `Finish ${n === 1 ? 'a monthly challenge' : `${n} monthly challenges`}.`, earnedOn: months[n - 1] ?? null })),
  ];
}

/** Badges that would not be there without this session. */
export function newBadges(h: Pick<History, 'sets' | 'library' | 'today' | 'running'>, sessionId: string): Badge[] {
  const before = new Map(badges({ ...h, sets: h.sets.filter((s) => s.session_id !== sessionId) }).map((b) => [b.id, b.earnedOn]));
  return badges(h).filter((b) => b.earnedOn && !before.get(b.id));
}
