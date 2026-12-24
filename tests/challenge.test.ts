/** @jest-environment ./tests/support/zones.js */
import { STANDARD } from '@/content/library';
import type { Meal, Session, TrainingSet } from '@/db/repo';
import { challengeState, currentChallenge, finishedChallenges, tasksOn, taskTitle, type DayChallenge, type Task, type Tick } from '@/domain/challenge';
import { addDays, toDay, type Day } from '@/domain/dates';
import type { History } from '@/domain/today';

import { EMPTY_HISTORY, EMPTY_SET } from './support/db';

declare const travel: (zone: string) => void;
beforeEach(() => travel('Asia/Kolkata'));

const START = '2026-03-02';
const READ: Task = { id: 'read', kind: 'hand', amount: 1, title: 'Read 10 pages' };
const WATER: Task = { id: 'water', kind: 'water', amount: 2000 };
const make = (more: Partial<DayChallenge> = {}): DayChallenge => ({ id: 'c', title: 'Test', days: 5, rule: 'restart', tasks: [READ], started_on: START, ended_on: null, ...more });
const history = (today: Day, more: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, today, ...more });
/** Ticks on days counted from the start: 0 is the first day. */
const ticks = (...days: number[]): Tick[] => days.map((n) => ({ challenge_id: 'c', day: addDays(START, n), task_id: 'read' }));
const on = (n: number) => history(addDays(START, n));
const marks = (s: ReturnType<typeof challengeState>) => s.days.map((d) => d.mark[0]).join('');

describe('a challenge', () => {
  it('starts on day 1 with everything open', () => {
    const s = challengeState(make(), on(0), []);
    expect(s).toMatchObject({ status: 'active', number: 1, count: 0, todayDone: false, rescue: null, restarts: 0, from: START });
    expect(marks(s)).toBe('oaaaa');
  });

  it('stays on the same day when it is complete, and moves on after midnight', () => {
    expect(challengeState(make(), on(0), ticks(0))).toMatchObject({ number: 1, count: 1, todayDone: true });
    expect(challengeState(make(), on(1), ticks(0))).toMatchObject({ number: 2, count: 1, todayDone: false });
  });

  it('is done on the day the last day is complete, and stays done', () => {
    const all = ticks(0, 1, 2, 3, 4);
    expect(challengeState(make(), on(4), all)).toMatchObject({ status: 'done', doneOn: '2026-03-06', number: 5, count: 5 });
    expect(challengeState(make(), on(40), all)).toMatchObject({ status: 'done', doneOn: '2026-03-06' });
    expect(marks(challengeState(make(), on(40), all))).toBe('ddddd');
  });

  it('can start tomorrow', () => {
    const s = challengeState(make({ started_on: addDays(START, 1) }), on(0), []);
    expect(s).toMatchObject({ status: 'soon', number: 1, todayDone: false, rescue: null });
    expect(marks(s)).toBe('aaaaa');
  });

  it('needs every task of a day', () => {
    const c = make({ tasks: [READ, WATER] });
    expect(challengeState(c, on(0), ticks(0)).todayDone).toBe(false);
    expect(challengeState(c, { ...on(0), water: [{ day: START, ml: 2000 }] }, ticks(0)).todayDone).toBe(true);
  });
});

describe('a missed day', () => {
  it('begins again at day 1 under the strict rule', () => {
    const s = challengeState(make(), on(3), ticks(0, 1));
    expect(s).toMatchObject({ status: 'active', number: 1, count: 0, restarts: 1, from: addDays(START, 3) });
    expect(marks(s)).toBe('oaaaa');
  });

  it('is added at the end under the gentle rule', () => {
    const s = challengeState(make({ rule: 'carry' }), on(3), ticks(0, 1));
    expect(s).toMatchObject({ number: 3, count: 2, restarts: 0, from: START });
    expect(marks(s)).toBe('ddmoaa');
    expect(challengeState(make({ rule: 'carry' }), on(6), ticks(0, 1, 3, 5, 6))).toMatchObject({ status: 'done', doneOn: addDays(START, 6) });
  });

  it('can still be filled in for yesterday, but the day before is gone', () => {
    const s = challengeState(make(), on(3), ticks(0, 1));
    expect(s.rescue).toEqual({ day: addDays(START, 2), number: 4 });
    expect(challengeState(make(), on(3), ticks(0, 1, 2))).toMatchObject({ number: 4, count: 3, restarts: 0, rescue: null });
    expect(challengeState(make(), on(4), ticks(0, 1)).rescue).toEqual({ day: addDays(START, 3), number: 2 });
  });

  it('does not count tries that never had a complete day', () => {
    expect(challengeState(make(), on(20), []).restarts).toBe(0);
    expect(challengeState(make(), on(20), ticks(0, 5, 6, 12)).restarts).toBe(3);
  });

  it('today is never missed before midnight', () => {
    for (const rule of ['carry', 'restart'] as const) expect(challengeState(make({ rule }), on(1), ticks(0))).toMatchObject({ count: 1, number: 2, restarts: 0 });
  });
});

describe('stopping', () => {
  it('keeps what was reached and no longer asks for anything', () => {
    const s = challengeState(make({ ended_on: addDays(START, 2) }), on(9), ticks(0, 1, 2));
    expect(s).toMatchObject({ status: 'stopped', count: 3, restarts: 0, rescue: null });
    expect(marks(s)).toBe('ddd');
  });

  it('is still done when it was stopped after the last day', () => {
    expect(challengeState(make({ days: 3, ended_on: addDays(START, 2) }), on(9), ticks(0, 1, 2)).status).toBe('done');
  });
});

describe('tasks', () => {
  const session = (day: Day, minutes: number): { session: Session; set: TrainingSet } => ({
    session: { id: `s-${day}-${minutes}`, day, title: 'x', plan: [], started_at: `${day}T10:00:00.000Z`, finished_at: new Date(Date.parse(`${day}T10:00:00.000Z`) + minutes * 60_000).toISOString(), feeling: null, shoe_id: null },
    set: { ...EMPTY_SET, id: `x-${day}-${minutes}`, session_id: `s-${day}-${minutes}`, position: 0, day, step_id: 'mob-cat-cow', reps: 10 },
  });
  const meal = (slot: Meal['meal'], id: string): Meal => ({ id, day: START, meal: slot, food_id: null, name: 'x', servings: 1, kcal: 100, protein: 1, carbs: 1, fat: 1, created_at: '' });
  const check = (task: Omit<Task, 'id'>, more: Partial<History>) => tasksOn(make({ tasks: [{ id: 't', ...task }] }), START, history(START, more), [])[0]!;

  it('add up all training of the day, also easy mobility', () => {
    const a = session(START, 12), b = session(START, 8), other = session(addDays(START, 1), 50);
    const some = { sessions: [a.session, other.session], sets: [a.set, other.set] };
    expect(check({ kind: 'move', amount: 20 }, some)).toMatchObject({ now: 12, done: false });
    expect(check({ kind: 'move', amount: 20 }, { sessions: [...some.sessions, b.session], sets: [...some.sets, b.set] })).toMatchObject({ now: 20, done: true, saved: true, byHand: false });
  });

  it('count a skill only when a skill was practised', () => {
    const { session: s, set } = session(START, 10);
    expect(check({ kind: 'skill', amount: 1 }, { sessions: [s], sets: [set] }).done).toBe(false);
    const trick = STANDARD.all.find((e) => e.skill)!;
    expect(check({ kind: 'skill', amount: 1 }, { sessions: [s], sets: [{ ...set, step_id: trick.id }] }).done).toBe(true);
  });

  it('read water, sleep over midnight, and different meals', () => {
    expect(check({ kind: 'water', amount: 2500 }, { water: [{ day: START, ml: 2499 }] }).done).toBe(false);
    expect(check({ kind: 'water', amount: 2500 }, { water: [{ day: START, ml: 2500 }] }).done).toBe(true);
    expect(check({ kind: 'sleep', amount: 420 }, { nights: [{ day: START, bed_time: '23:30', wake_time: '06:30', quality: 3 }] })).toMatchObject({ now: 420, done: true });
    // Rice and dal at lunch are one meal.
    expect(check({ kind: 'food', amount: 2 }, { meals: [meal('lunch', 'a'), meal('lunch', 'b')] })).toMatchObject({ now: 1, done: false });
    expect(check({ kind: 'food', amount: 2 }, { meals: [meal('lunch', 'a'), meal('dinner', 'b')] }).done).toBe(true);
  });

  it('can be ticked by hand when something was not recorded', () => {
    const c = make({ tasks: [WATER] });
    const byHand: Tick[] = [{ challenge_id: 'c', day: START, task_id: 'water' }, { challenge_id: 'other', day: addDays(START, 1), task_id: 'water' }];
    expect(tasksOn(c, START, on(0), byHand)[0]).toMatchObject({ saved: false, byHand: true, done: true });
    expect(tasksOn(c, addDays(START, 1), on(1), byHand)[0]!.done).toBe(false);
  });

  it('have plain names', () => {
    expect([{ kind: 'move', amount: 20 }, { kind: 'water', amount: 2500 }, { kind: 'water', amount: 1000 }, { kind: 'sleep', amount: 450 }, { kind: 'food', amount: 3 }, READ].map((t) => taskTitle({ id: 'x', ...t } as Task)))
      .toEqual(['Move for 20 minutes', 'Drink 2.5 litres of water', 'Drink 1 litre of water', 'Sleep 7 h 30 min or more', 'Log 3 meals', 'Read 10 pages']);
  });
});

describe('several challenges', () => {
  it('shows the newest one that is running', () => {
    const old = make({ id: 'old' }), fresh = make({ id: 'new', started_on: addDays(START, 1) }), stopped = make({ id: 'gone', started_on: addDays(START, 2), ended_on: addDays(START, 2) });
    expect(currentChallenge({ list: [old, fresh, stopped], ticks: [] }, on(3))?.challenge.id).toBe('new');
    expect(currentChallenge({ list: [stopped], ticks: [] }, on(3))).toBeNull();
    expect(currentChallenge({ list: [make({ days: 3 })], ticks: ticks(0, 1, 2) }, on(3))).toBeNull();
  });

  it('lists the finished ones with their day', () => {
    expect(finishedChallenges({ list: [make({ days: 3 }), make({ id: 'x' })], ticks: ticks(0, 1, 2) }, on(9)).map((f) => [f.challenge.id, f.day])).toEqual([['c', addDays(START, 2)]]);
  });
});

describe('the clock', () => {
  /** What the phone shows at a moment, wherever it is. */
  const at = (iso: string) => toDay(new Date(iso));

  it('changes the day at midnight on the phone, not in Greenwich', () => {
    travel('Asia/Kolkata');
    expect([at('2026-03-02T18:29:00Z'), at('2026-03-02T18:31:00Z')]).toEqual(['2026-03-02', '2026-03-03']);
    const c = make();
    expect(challengeState(c, history(at('2026-03-02T18:29:00Z')), ticks(0))).toMatchObject({ number: 1, todayDone: true });
    expect(challengeState(c, history(at('2026-03-02T18:31:00Z')), ticks(0))).toMatchObject({ number: 2, todayDone: false, rescue: null });
  });

  it.each([['America/New_York', '2026-03-06'], ['America/New_York', '2026-10-30'], ['Europe/London', '2026-03-27'], ['Pacific/Auckland', '2026-04-03']])('counts no day twice and skips none when the clocks change in %s after %s', (zone, start) => {
    travel(zone);
    const c = make({ started_on: start, days: 7 });
    const mine = Array.from({ length: 7 }, (_, i): Tick => ({ challenge_id: 'c', day: addDays(start, i), task_id: 'read' }));
    for (let i = 0; i < 7; i++) expect(challengeState(c, history(addDays(start, i)), mine.slice(0, i))).toMatchObject({ number: i + 1, count: i, restarts: 0 });
    expect(challengeState(c, history(addDays(start, 6)), mine)).toMatchObject({ status: 'done', doneOn: addDays(start, 6) });
  });

  it('forgives a day that never existed: flying west to east over the date line', () => {
    // Leaves Honolulu on the 3rd in the evening and lands in Auckland on the 5th. The 4th can be filled in on arrival.
    travel('Pacific/Honolulu'); expect(at('2026-03-04T08:00:00Z')).toBe('2026-03-03');
    travel('Pacific/Auckland'); const today = at('2026-03-04T18:00:00Z'); expect(today).toBe('2026-03-05');
    expect(challengeState(make(), history(today), ticks(0, 1)).rescue).toEqual({ day: '2026-03-04', number: 4 });
  });

  it('copes with a day that comes twice, and with a start that lies in the future after flying back', () => {
    travel('Pacific/Auckland'); const start = at('2026-03-01T12:00:00Z'); expect(start).toBe('2026-03-02');
    travel('Pacific/Honolulu'); const today = at('2026-03-01T20:00:00Z'); expect(today).toBe('2026-03-01');
    expect(challengeState(make({ started_on: start }), history(today), ticks(0))).toMatchObject({ status: 'soon', number: 1, count: 0 });
    expect(challengeState(make({ started_on: start }), history('2026-03-02'), ticks(0))).toMatchObject({ status: 'active', number: 1, count: 1, todayDone: true });
  });

  it('works over the new year and the 29th of February', () => {
    const c = make({ started_on: '2027-12-30', days: 65 });
    const mine = Array.from({ length: 65 }, (_, i): Tick => ({ challenge_id: 'c', day: addDays('2027-12-30', i), task_id: 'read' }));
    expect(challengeState(c, history('2028-06-01'), mine)).toMatchObject({ status: 'done', doneOn: '2028-03-03' });
  });
});
