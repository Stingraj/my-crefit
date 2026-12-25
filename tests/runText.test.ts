import type { Profile, TrainingSet } from '@/db/repo';
import { addDays, type Day } from '@/domain/dates';
import type { OfficialRecord } from '@/domain/officialRecords';
import { usualDays, type RunPlan } from '@/domain/runPlan';
import { amountText, challengeLine, challengeTitle, comingDay, daysProblem, planChange, runStatus, todayCard } from '@/domain/runText';
import { formatKm } from '@/domain/running';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const START = '2026-03-02'; // a Monday
let n = 0;
const km = (day: Day, distance: number): TrainingSet => ({ ...EMPTY_SET, id: `x${++n}`, session_id: `s${n}`, position: 0, step_id: 'run-easy', day, metres: distance * 1000 });
const plan = (change: Partial<RunPlan> = {}): RunPlan => ({ id: 'plan', race: '10k', started_on: START, schedule: [{ from: START, days: [1, 3, 6], long: 6 }], ended_on: null, ...change });
/** Far enough to begin at week 1. */
const BEFORE = km('2026-02-26', 6);
const card = (today: Day, sets: TrainingSet[] = [], change: Partial<Profile> = {}, plans = [plan()]) =>
  todayCard({ ...EMPTY_HISTORY, profile: { ...SAVED_PROFILE, ...change }, sets: [BEFORE, ...sets], today, running: { ...EMPTY_HISTORY.running, plans } });

describe('the run on the Today screen', () => {
  it('names today’s run and the week', () => {
    expect(card('2026-03-03')).toMatchObject({ label: 'Today’s run', week: 'Week 1 of 9', title: 'Easy run, 3 km', action: { title: 'Start run', main: true } });
    expect(card('2026-03-03')!.text).toContain('Slow enough to talk');
  });

  it('says how far you got when the run is not complete', () => {
    expect(card('2026-03-03', [km('2026-03-03', 1.2)])).toMatchObject({ title: 'Easy run, 3 km', text: expect.stringContaining('1.2 km so far today') });
  });

  it('is done after the run and points to the next one', () => {
    expect(card('2026-03-03', [km('2026-03-03', 3)])).toMatchObject({ label: 'Today’s run', title: 'Done, 3 km', text: 'Next: easy run, 3 km, on Thursday.', action: null });
  });

  it('waits when a record attempt is close, like the advice above it', () => {
    const goal = (day: Day): OfficialRecord => ({ id: 'r', title: 'Most push-ups in one go', scope: 'national', organisation: 'Example Book', status: 'goal', step_id: 'push-2', unit: 'count', value: 60, lower_wins: false, beat: null, day, note: '', ready: [] });
    const at = (today: Day, attempt: Day) => todayCard({ ...EMPTY_HISTORY, profile: SAVED_PROFILE, sets: [BEFORE], today, running: { ...EMPTY_HISTORY.running, plans: [plan()] }, official: [goal(attempt)] });
    expect(at('2026-03-03', '2026-03-04')).toMatchObject({ title: 'Easy run, 3 km', text: 'Your record attempt is tomorrow, so save your strength. This run can wait until after it.', action: { title: 'Run it anyway', main: false } });
    expect(at('2026-03-03', '2026-03-20')).toMatchObject({ action: { title: 'Start run', main: true } });
    // A missed run isn't offered again either.
    expect(at('2026-03-04', '2026-03-05')!.action).toBeNull();
  });

  it('offers a missed run on a free day, without pushing', () => {
    expect(card('2026-03-04')).toMatchObject({ label: 'Still open from Tuesday', title: 'Easy run, 3 km', action: { title: 'Run it today', main: false } });
  });

  it('shows the next run on a free day', () => {
    expect(card('2026-03-04', [km('2026-03-03', 3)])).toMatchObject({ label: 'No run today', title: 'Next: easy run, 3 km', text: 'Tomorrow.', action: null });
    expect(card('2026-03-06', [km('2026-03-03', 3), km('2026-03-05', 3)])).toMatchObject({ title: 'Next: long run, 5 km', text: 'On Sunday.' });
  });

  it('says why a week repeats or the plan went back', () => {
    expect(card('2026-03-10')!.note).toBe('Most of last week’s runs were missed, so week 1 repeats. The finish is now 10 May.');
    const three = [3, 3, 5].map((d, i) => km(addDays(START, [1, 3, 6][i]!), d)).concat([3, 3, 6].map((d, i) => km(addDays(START, 7 + [1, 3, 6][i]!), d)));
    // 6 km was the longest. After two weeks off, the 5 km of week 1 are a little too far.
    expect(card('2026-03-31', three)).toMatchObject({ week: 'Build-up week', note: 'This week builds up to week 1, so that no long run is a big jump.' });
    expect(planChange({ changed: 'back', week: 2, finish: '2026-06-07' })).toBe('Welcome back. After the break the plan starts again at week 2.');
    expect(planChange({ changed: 'reach', week: 2, finish: '2026-06-07' })).toBe('The next long run would be a big jump from your latest runs, so the plan goes back to week 2. The finish is now 7 June.');
    expect(card('2026-03-10', [km('2026-03-03', 3), km('2026-03-05', 3)])!.note).toBe('Last week’s long run was missed or too short, so week 1 repeats. The finish is now 10 May.');
    expect(card('2026-03-03')!.note).toBeNull();
  });

  it('gives a reason instead of a run while the plan is paused', () => {
    expect(card('2026-03-03', [], { pain_areas: ['knee'] })).toMatchObject({ title: 'Your running plan is paused', text: 'You marked your knee as painful.', action: { title: 'It’s better now', to: '/profile/safety', main: false } });
  });

  it('waits for the first week, and celebrates the finish for a week', () => {
    const late = plan({ started_on: '2026-03-06', schedule: [{ from: '2026-03-06', days: [0, 2], long: 2 }] });
    expect(card('2026-03-06', [], {}, [late])).toMatchObject({ label: 'Your plan starts on Monday', title: 'Easy run, 3 km', action: null });
    const five = plan({ race: '5k' });
    const sets = Array.from({ length: 7 }, (_, w) => [1, 3, 6].map((d) => km(addDays(START, w * 7 + d), 4))).flat().concat(km('2026-04-26', 5));
    expect(card('2026-04-26', sets, {}, [five])).toMatchObject({ title: 'You ran your first 5 km', action: { title: 'Choose your next plan', to: '/running', main: false } });
    expect(card('2026-05-02', sets, {}, [five])).not.toBeNull();
    expect(card('2026-05-03', sets, {}, [five])).toBeNull();
  });

  it('is not there without a plan', () => {
    expect(card('2026-03-03', [], {}, [])).toBeNull();
  });
});

describe('words', () => {
  it('never shows a distance as longer than it was', () => {
    expect([4960, 4999, 5000, 12_300, 21_100].map(formatKm)).toEqual(['4.96 km', '4.99 km', '5 km', '12.3 km', '21.1 km']);
  });


  it('names amounts and days', () => {
    expect([amountText({ unit: 'metres', amount: 7500 }), amountText({ unit: 'metres', amount: 21100 }), amountText({ unit: 'seconds', amount: 1080 })]).toEqual(['7.5 km', '21.1 km', '18 minutes']);
    expect(['2026-03-04', '2026-03-05', '2026-03-10', '2026-03-11'].map((d) => comingDay(d, '2026-03-04'))).toEqual(['today', 'tomorrow', 'on Tuesday', 'on 11 March']);
    expect(planChange({ changed: 'race', week: 9, finish: '2026-05-10' })).toContain('race');
  });
});

describe('choosing running days', () => {
  it('leaves a training day for strength, with the long run on Sunday', () => {
    expect([2, 3, 4, 6].map((n) => usualDays('10k', n))).toEqual([{ days: [2, 6], long: 6 }, { days: [2, 6], long: 6 }, { days: [1, 3, 6], long: 6 }, { days: [1, 3, 6], long: 6 }]);
    expect(usualDays('half', 2).days).toHaveLength(3);
    expect(usualDays('5k', 1).days).toHaveLength(2);
  });

  it('says what is wrong with a choice', () => {
    expect(daysProblem('half', [1, 6])).toBe('The half marathon needs at least 3 running days.');
    expect(daysProblem('10k', [6])).toBe('Choose at least 2 running days.');
    expect(daysProblem('10k', [0, 1, 2, 3, 6])).toBe('Choose 4 running days at most. Your legs need the others.');
    expect(daysProblem('half', [1, 3, 6])).toBeNull();
  });
});

describe('a planned run in the week', () => {
  const run = (day: Day, doneOn: Day | null = null) => ({ day, doneOn, workout: { step_id: 'run-easy', sets: 1 as const, amount: 3000, rest: 0 as const, unit: 'metres' as const, kind: 'easy' as const, title: 'Easy run', how: '' } });
  it('is done, done on another day, due today, still open or ahead', () => {
    expect([run('2026-03-03', '2026-03-03'), run('2026-03-03', '2026-03-04'), run('2026-03-05'), run('2026-03-03'), run('2026-03-08')].map((r) => runStatus(r, '2026-03-05')))
      .toEqual(['Done', 'Done on Wednesday', 'Today', 'Still open', '']);
  });
});

describe('monthly challenges in words', () => {
  const c = (kind: 'distance' | 'runs' | 'longest', target: number) => ({ id: 'c', month: '2026-03-01', kind, target });
  it('has a title and says how far along it is', () => {
    expect([c('distance', 40_000), c('runs', 12), c('longest', 8000)].map(challengeTitle)).toEqual(['Run 40 km', '12 runs', 'One run of 8 km']);
    const state = { status: 'active' as const, daysLeft: 9, doneOn: null };
    expect(challengeLine(c('distance', 40_000), { ...state, done: 12_300 }, '2026-03-23')).toBe('12.3 of 40 km, 9 days left');
    expect(challengeLine(c('runs', 12), { ...state, done: 4, daysLeft: 1 }, '2026-03-31')).toBe('4 of 12 runs, last day');
    expect(challengeLine(c('longest', 8000), { ...state, done: 5000 }, '2026-03-23')).toBe('Longest so far 5 km, 9 days left');
    expect(challengeLine(c('runs', 12), { done: 12, status: 'done', daysLeft: 3, doneOn: '2026-03-28' }, '2026-03-29')).toBe('Done yesterday');
    expect(challengeLine(c('runs', 12), { done: 9, status: 'missed', daysLeft: 0, doneOn: null }, '2026-04-02')).toBe('9 of 12 runs');
  });
});
