/** @jest-environment ./tests/support/zones.js */
import { STANDARD } from '@/content/library';
import { dress, WARDROBE } from '@/content/wardrobe';
import type { Meal, TrainingSet } from '@/db/repo';
import { achievements, nextUp, type Achievement } from '@/domain/achievements';
import { addDays, type Day } from '@/domain/dates';
import type { Night } from '@/domain/sleep';
import type { History } from '@/domain/today';

import { EMPTY_HISTORY, EMPTY_SET } from './support/db';

const START = '2026-03-02'; // A Monday.
const day = (n: number) => addDays(START, n);
let n = 0;
const set = (at: Day, step_id: string, more: Partial<TrainingSet> = {}): TrainingSet => ({ ...EMPTY_SET, id: `x${++n}`, session_id: `s${n}`, position: 0, day: at, step_id, reps: 10, ...more });
const history = (more: Partial<History>): History => ({ ...EMPTY_HISTORY, today: day(400), ...more });
const earned = (more: Partial<History>) => Object.fromEntries(achievements(history(more)).filter((a) => a.earnedOn).map((a) => [a.id, a.earnedOn]));
const find = (more: Partial<History>, id: string) => achievements(history(more)).find((a) => a.id === id)!;

describe('achievements', () => {
  it('start with nothing earned and have different ids', () => {
    const all = achievements(history({}));
    expect(all.filter((a) => a.earnedOn || a.have)).toEqual([]);
    expect(new Set(all.map((a) => a.id)).size).toBe(all.length);
    expect(nextUp(all)).toEqual([]);
  });

  it('count training days, however many sets a day has', () => {
    const sets = Array.from({ length: 10 }, (_, i) => [set(day(i * 3), 'push-2'), set(day(i * 3), 'legs-1')]).flat();
    expect(earned({ sets })).toMatchObject({ 'days-1': day(0), 'days-10': day(27) });
    expect(find({ sets }, 'days-25')).toMatchObject({ have: 10, need: 25, earnedOn: null });
  });

  it('do not count five minutes of breathing as training', () => {
    expect(earned({ sets: [set(day(0), 'yoga-rest', { reps: null, seconds: 300 })] })['days-1']).toBeUndefined();
  });

  it('need two training days a week, in weeks that follow each other', () => {
    const weeks = (...list: number[]) => list.flatMap((w) => [set(day(w * 7), 'push-2'), set(day(w * 7 + 5), 'push-2')]);
    expect(earned({ sets: weeks(0, 1, 2, 3) })).toMatchObject({ 'weeks-2': day(12), 'weeks-4': day(26) });
    // One week off in the middle.
    expect(earned({ sets: weeks(0, 1, 3, 4) })['weeks-4']).toBeUndefined();
    expect(find({ sets: weeks(0, 1, 3, 4, 5) }, 'weeks-4').have).toBe(3);
    // One training day is not enough.
    expect(earned({ sets: [...weeks(0), set(day(7), 'push-2')] })['weeks-2']).toBeUndefined();
  });

  it('stay when the weekly goal changes', () => {
    const sets = [0, 5, 7, 12].map((d) => set(day(d), 'push-2'));
    for (const days_per_week of [1, 2, 6]) expect(earned({ sets, profile: { ...EMPTY_HISTORY.profile, days_per_week } })['weeks-2']).toBe(day(12));
  });

  it('see when an older best was beaten, but not the first time', () => {
    const sets = [set(day(0), 'push-2', { reps: 10 }), set(day(1), 'push-2', { reps: 10 }), set(day(2), 'push-2', { reps: 12 }), set(day(3), 'push-2', { reps: 11 })];
    expect(earned({ sets: sets.slice(0, 2) })['records-1']).toBeUndefined();
    expect(earned({ sets })['records-1']).toBe(day(2));
    expect(find({ sets }, 'records-10').have).toBe(1);
  });

  it('count the sword only for sword and staff', () => {
    const five = (id: string) => Array.from({ length: 5 }, (_, i) => set(day(i), id));
    expect(earned({ sets: five('katana-1') })['sword-5']).toBe(day(4));
    expect(earned({ sets: five('spin-staff') })['sword-5']).toBe(day(4));
    expect(earned({ sets: five('spin-turn') })['sword-5']).toBeUndefined();
  });

  it('know when a step was proven', () => {
    const step = STANDARD.ladders.find((l) => l.id === 'push')!.steps[1];
    const good = (d: number) => Array.from({ length: step.rule.sets }, () => set(day(d), step.id, { reps: step.rule.amount }));
    const days = Array.from({ length: step.rule.days }, (_, i) => i * 2);
    expect(earned({ sets: days.flatMap(good) })['steps-1']).toBe(day(days.at(-1)!));
    expect(earned({ sets: days.slice(1).flatMap(good) })['steps-1']).toBeUndefined();
  });

  const night = (d: number, bed_time: string, wake_time = '07:30'): Night => ({ day: day(d), bed_time, wake_time, quality: 3 });
  it('count full nights and steady bedtimes, also around midnight', () => {
    const nights = ['23:40', '00:10', '23:50', '00:20', '23:45', '00:00', '00:15'].map((bed, i) => night(i, bed));
    expect(earned({ nights: [...nights].reverse() })).toMatchObject({ 'nights-7': day(6), 'steady-7': day(6) });
    expect(earned({ nights: nights.map((x, i) => (i === 3 ? night(3, '01:30') : x)) })['steady-7']).toBeUndefined();
    expect(earned({ nights: nights.map((x, i) => (i > 3 ? { ...x, day: day(i + 1) } : x)) })['steady-7']).toBeUndefined();
    expect(find({ nights: nights.slice(0, 5) }, 'steady-7').have).toBe(5);
  });

  it('never ask anyone to eat less or to weigh less', () => {
    const all = achievements(history({}));
    expect(all.map((a) => `${a.title} ${a.how}`).join(' ')).not.toMatch(/weigh(t|s)?\b|lose|less|kcal|calorie|burn|slim/i);
    const meals = Array.from({ length: 7 }, (_, i): Meal => ({ id: `m${i}`, day: day(i), meal: 'lunch', food_id: null, name: 'x', servings: 1, kcal: 3000, protein: 1, carbs: 1, fat: 1, created_at: '' }));
    expect(earned({ meals })['food-7']).toBe(day(6));
  });

  it('reward finished challenges by their length', () => {
    const challenge = (id: string, days: number, from: number) => ({ id, title: id, days, rule: 'restart' as const, tasks: [{ id: 'a', kind: 'hand' as const, amount: 1 }], started_on: day(from), ended_on: null });
    const ticks = (id: string, from: number, count: number) => Array.from({ length: count }, (_, i) => ({ challenge_id: id, day: day(from + i), task_id: 'a' }));
    const log = { list: [challenge('week', 7, 0), challenge('month', 30, 10)], ticks: [...ticks('week', 0, 7), ...ticks('month', 10, 30)] };
    expect(earned({ challenges: log })).toEqual({ 'challenge-1': day(6), 'challenge-30': day(39) });
    expect(earned({ challenges: { ...log, ticks: log.ticks.slice(0, -1) } })).toEqual({ 'challenge-1': day(6) });
  });

  it('name what is closest, one of each kind', () => {
    const sets = Array.from({ length: 9 }, (_, i) => set(day(i), 'push-2'));
    const next = nextUp(achievements(history({ sets })));
    expect(next[0]!.id).toBe('days-10');
    expect(new Set(next.map((a) => a.id.split('-')[0])).size).toBe(next.length);
  });
});

describe('what Mo wears', () => {
  it('is always earned by something that exists', () => {
    const ids = new Map(achievements(history({})).map((a): [string, Achievement] => [a.id, a]));
    for (const w of WARDROBE) expect(ids.get(w.needs)?.wear?.id).toBe(w.id);
    expect(new Set(WARDROBE.map((w) => w.needs)).size).toBe(WARDROBE.length);
  });

  it('has one thing in each place', () => {
    expect(dress([], 'cap')).toEqual(['cap']);
    expect(dress(['cap', 'shades'], 'crown')).toEqual(['shades', 'crown']);
    expect(dress(['cap', 'shades'], 'cap')).toEqual(['shades']);
    // Something from a newer version of the app stays where it is.
    expect(dress(['wings', 'cap'], 'medal')).toEqual(['wings', 'cap', 'medal']);
  });
});
