/** @jest-environment ./tests/support/zones.js */
import type { TrainingSet } from '@/db/repo';
import type { DayChallenge } from '@/domain/challenge';
import { addDays, toDay, type Day } from '@/domain/dates';
import { anyOn, nextReminder, planReminders, startSettings, type ReminderKind, type ReminderSettings } from '@/domain/reminders';
import { runToday, type RunPlan } from '@/domain/runPlan';
import type { History } from '@/domain/today';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

declare const travel: (zone: string) => void;
beforeEach(() => travel('Asia/Kolkata'));

const MONDAY = '2026-03-02';
const off = startSettings(3);
const only = (kind: ReminderKind, more: object = {}): ReminderSettings => ({ ...off, [kind]: { ...off[kind], on: true, ...more } });
const all: ReminderSettings = { train: { on: true, at: '18:00', days: [0, 1, 2, 3, 4, 5, 6] }, challenge: { on: true, at: '20:30' }, water: { on: true }, bed: { on: true } };
const history = (today: Day, more: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, today, ...more });
const set = (day: Day): TrainingSet => ({ ...EMPTY_SET, id: day, session_id: day, position: 0, step_id: 'push-2', day, reps: 10 });
const local = (d: Date) => `${toDay(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const plan = (s: ReminderSettings, now: string, more: Partial<History> = {}) => planReminders(s, history(now.slice(0, 10), more), new Date(now)).map((r) => local(r.at));
const challenge: DayChallenge = { id: 'c1', title: 'Mine', days: 5, rule: 'carry', tasks: [{ id: 'a', kind: 'hand', amount: 1, title: 'No alcohol' }, { id: 'b', kind: 'hand', amount: 1, title: 'Call my sister' }], started_on: MONDAY, ended_on: null };

describe('reminders', () => {
  it('are off until someone turns them on', () => {
    expect(planReminders(off, history(MONDAY, { challenges: { list: [challenge], ticks: [] } }), new Date(`${MONDAY}T08:00:00`))).toEqual([]);
    expect([anyOn(null), anyOn(off), anyOn(only('bed'))]).toEqual([false, false, true]);
  });

  it('come on the chosen training days, for one week', () => {
    expect(plan(only('train'), `${MONDAY}T08:00:00`)).toEqual(['2026-03-02 18:00', '2026-03-04 18:00', '2026-03-06 18:00']);
    expect(plan(only('train', { days: [6], at: '07:15' }), `${MONDAY}T08:00:00`)).toEqual(['2026-03-08 07:15']);
  });

  it('leave out what is over, what is done, and a week whose goal is reached', () => {
    expect(plan(only('train'), `${MONDAY}T18:00:00`)[0]).toBe('2026-03-04 18:00');
    expect(plan(only('train'), `${MONDAY}T08:00:00`, { sets: [set(MONDAY)] })[0]).toBe('2026-03-04 18:00');
    const three = [MONDAY, '2026-03-03', '2026-03-05'].map(set);
    // Friday is free, and Monday belongs to the next week.
    expect(plan(only('train'), '2026-03-06T08:00:00', { sets: three })).toEqual(['2026-03-09 18:00', '2026-03-11 18:00']);
  });

  it('stay away on days when Mo says to rest, and while someone is training', () => {
    const checks = [{ id: 'k', day: '2026-02-01', results: [] }] as unknown as History['checks'];
    const every = only('train', { days: [0, 1, 2, 3, 4, 5, 6] });
    const profile = { ...SAVED_PROFILE, days_per_week: 6 };
    const three = ['2026-03-03', '2026-03-04', '2026-03-05'].map(set);
    // Trained Tuesday to Thursday: Friday is a light day, Saturday is for training again.
    expect(plan(every, '2026-03-05T20:00:00', { checks, sets: three, profile })[0]).toBe('2026-03-07 18:00');
    const now = new Date(`${MONDAY}T08:00:00`);
    expect(planReminders(every, history(MONDAY), now, true).map((r) => local(r.at))[0]).toBe('2026-03-03 18:00');
    // The words never claim to know something about that day.
    expect(planReminders(every, history(MONDAY), now).map((r) => r.body).join(' ')).not.toMatch(/plan is waiting|I’ve picked/);
  });

  it('still come for a planned run, but not while the runs ahead already fill the week', () => {
    const checks = [{ id: 'k', day: '2026-02-01', results: [] }] as unknown as History['checks'];
    const run: RunPlan = { id: 'p', race: '5k', started_on: MONDAY, schedule: [{ from: MONDAY, days: [1, 3, 5], long: 5 }], ended_on: null };
    const h = history(MONDAY, { checks, profile: { ...SAVED_PROFILE, days_per_week: 3 }, running: { ...EMPTY_HISTORY.running, plans: [run] } });
    const due = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(MONDAY, n)).filter((day) => runToday({ ...h, today: day })?.due);
    expect(due.length).toBeGreaterThan(0);
    const list = planReminders(only('train', { days: [0, 1, 2, 3, 4, 5, 6] }), h, new Date(`${MONDAY}T08:00:00`)).map((r) => toDay(r.at));
    expect(list).toEqual(expect.arrayContaining(due));
    expect(due).not.toContain(MONDAY);
    expect(list).not.toContain(MONDAY);
  });

  it('stay away on the days of rest before a record attempt, also when a run is planned', () => {
    const run: RunPlan = { id: 'p', race: '5k', started_on: MONDAY, schedule: [{ from: MONDAY, days: [1, 3, 5], long: 5 }], ended_on: null };
    const checks = [{ id: 'k', day: '2026-02-01', results: [] }] as unknown as History['checks'];
    const attempt = addDays(MONDAY, 4);
    const official = [{ id: 'r', title: 'Most push-ups in one go', scope: 'national', organisation: 'Example Book', status: 'goal', step_id: 'push-2', unit: 'count', value: 60, lower_wins: false, beat: null, day: attempt, note: '', ready: [] }] as History['official'];
    const h = history(MONDAY, { checks, official, profile: { ...SAVED_PROFILE, days_per_week: 6 }, running: { ...EMPTY_HISTORY.running, plans: [run] } });
    const list = planReminders(only('train', { days: [0, 1, 2, 3, 4, 5, 6] }), h, new Date(`${MONDAY}T08:00:00`)).map((r) => toDay(r.at));
    expect(list).toContain(addDays(MONDAY, 1));
    for (const n of [2, 3, 4]) expect(list).not.toContain(addDays(MONDAY, n));
  });

  it('about water stop for the day at the target', () => {
    const profile = { ...SAVED_PROFILE, water_target_ml: 2000 };
    expect(plan(only('water'), `${MONDAY}T12:00:00`, { profile }).slice(0, 4)).toEqual(['2026-03-02 14:00', '2026-03-02 17:00', '2026-03-02 20:00', '2026-03-03 11:00']);
    expect(plan(only('water'), `${MONDAY}T12:00:00`, { profile, water: [{ day: MONDAY, ml: 2000 }] })[0]).toBe('2026-03-03 11:00');
  });

  it('for bed come half an hour early, also around midnight', () => {
    const wake = (wake_time: string, now = `${MONDAY}T08:00:00`) => plan(only('bed'), now, { profile: { ...SAVED_PROFILE, wake_time, sleep_goal_min: 480 } });
    expect(wake('07:00')[0]).toBe('2026-03-02 22:15'); // In bed at 22:45.
    expect(wake('08:30')[0]).toBe('2026-03-02 23:45'); // In bed at 00:15, reminded on the evening before.
    expect(wake('09:30')[0]).toBe('2026-03-03 00:45'); // In bed at 01:15.
    // Opening the app after midnight doesn't cancel the one that is about to come.
    expect(wake('09:30', '2026-03-03T00:20:00')[0]).toBe('2026-03-03 00:45');
    expect(wake('09:30', '2026-03-03T00:50:00')[0]).toBe('2026-03-04 00:45');
  });

  it('about a challenge say what is left, but never which task', () => {
    const log = { list: [challenge], ticks: [{ challenge_id: 'c1', day: MONDAY, task_id: 'a' }] };
    const list = planReminders(only('challenge'), history(MONDAY, { challenges: log }), new Date(`${MONDAY}T08:00:00`));
    expect(list[0]).toMatchObject({ title: 'Day 1 of 5', body: '1 thing left for today. There’s still time.', url: '/challenges/c1' });
    expect(list.map((r) => local(r.at))).toEqual([0, 1, 2, 3, 4].map((n) => `${addDays(MONDAY, n)} 20:30`)); // None after the last day.
    expect(JSON.stringify(list)).not.toMatch(/alcohol|sister|Mine/);
    const done = { ...log, ticks: [...log.ticks, { challenge_id: 'c1', day: MONDAY, task_id: 'b' }] };
    expect(plan(only('challenge'), `${MONDAY}T08:00:00`, { challenges: done })[0]).toBe('2026-03-03 20:30');
    expect(plan(only('challenge'), `${MONDAY}T08:00:00`)).toEqual([]);
  });

  it('fit into what a phone allows, have different ids, and come in order', () => {
    const list = planReminders(all, history(MONDAY, { challenges: { list: [{ ...challenge, days: 75 }], ticks: [] } }), new Date(`${MONDAY}T00:01:00`));
    expect(list.length).toBeLessThanOrEqual(60); // An iPhone keeps 64.
    expect(new Set(list.map((r) => r.id)).size).toBe(list.length);
    expect(list.every((r, i) => !i || r.at >= list[i - 1]!.at)).toBe(true);
  });

  it.each(['America/New_York', 'Europe/London', 'Pacific/Auckland', 'Asia/Kolkata'])('keep the time on the clock when it changes in %s', (zone) => {
    travel(zone);
    for (const start of ['2026-03-05', '2026-03-26', '2026-04-02', '2026-10-22', '2026-10-29', '2026-09-24']) {
      expect(plan(only('train', { days: [0, 1, 2, 3, 4, 5, 6] }), `${start}T08:00:00`)).toEqual([0, 1, 2, 3, 4, 5, 6].map((n) => `${addDays(start, n)} 18:00`));
    }
  });

  it('say when the next one comes', () => {
    const now = new Date(`${MONDAY}T19:00:00`);
    const words = (s: ReminderSettings) => nextReminder(planReminders(s, history(MONDAY), now), now);
    expect(words(only('bed'))).toBe('today at 10:15 pm');
    expect(words(only('train', { days: [1] }))).toBe('tomorrow at 6:00 pm');
    expect(words(only('train', { days: [3] }))).toBe('on Thursday at 6:00 pm');
    expect(words(off)).toBeNull();
  });

  it('never make anyone feel guilty', () => {
    const list = planReminders(all, history(MONDAY, { challenges: { list: [challenge], ticks: [] } }), new Date(`${MONDAY}T00:01:00`));
    expect(list.map((r) => `${r.title} ${r.body}`).join(' ')).not.toMatch(/lazy|fail|disappoint|sad|miss(ed|ing)|lose|behind/i);
  });
});
