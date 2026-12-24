import type { OfficialRecord } from '@/domain/officialRecords';
import { attempt, broke, CHECKLIST, formatMark, heldText, isBetter, markOf, parseMark, readDay, recordProblem, typedMark } from '@/domain/officialRecords';
import { EMPTY_SET, type SetEntry } from '@/domain/evidence';
import type { History } from '@/domain/today';
import type { TrainingSet } from '@/db/repo';

import { EMPTY_HISTORY, SAVED_PROFILE } from './support/db';

const goal: OfficialRecord = {
  id: 'r1', title: 'Longest skate while juggling', scope: 'national', organisation: 'Example Book of Records', status: 'goal', step_id: 'combo-skate-juggle', unit: 'seconds', value: 120, lower_wins: false,
  beat: null, day: null, note: '', ready: [],
};
let n = 0;
const set = (step_id: string, day: string, values: Partial<SetEntry>): TrainingSet => ({ ...EMPTY_SET, id: `s${++n}`, session_id: day, position: 0, step_id, day, ...values });
const history = (sets: TrainingSet[] = [], profile: Partial<History['profile']> = {}): History => ({ ...EMPTY_HISTORY, today: '2026-03-10', sets, profile: { ...SAVED_PROFILE, ...profile } });

describe('marks', () => {
  it('are written the way people say them, without rounding anything away', () => {
    expect(formatMark('count', 1204)).toBe('1,204');
    expect(formatMark('seconds', 9.58)).toBe('9.58 s');
    expect(formatMark('seconds', 90)).toBe('1:30');
    expect(formatMark('seconds', 3725.5)).toBe('1:02:05.5');
    expect(formatMark('seconds', 60.25)).toBe('1:00.25');
    expect(formatMark('metres', 850)).toBe('850 m');
    expect(formatMark('metres', 21097.5)).toBe('21.0975 km');
    expect(formatMark('kg', 82.5)).toBe('82.5 kg');
    expect(formatMark('kmh', 35.2)).toBe('35.2 km/h');
  });
  it('are read back from what people type', () => {
    expect(parseMark('seconds', '90')).toBe(90);
    expect(parseMark('seconds', '1:30')).toBe(90);
    expect(parseMark('seconds', '1:02:05.5')).toBe(3725.5);
    expect(parseMark('count', '1,204')).toBe(1204);
    expect(parseMark('metres', '1,00,000')).toBe(100_000);
    expect(parseMark('kg', ' 82.5 ')).toBe(82.5);
  });
  it('are refused when they could mean two things', () => {
    for (const [unit, text] of [['kg', '82,5'], ['count', '12.5'], ['seconds', '1:75'], ['seconds', '1:2:3:4'], ['metres', '0'], ['metres', '-4'], ['count', 'many'], ['count', ''], ['count', '99999999999']] as const) expect([text, parseMark(unit, text)]).toEqual([text, null]);
  });
  it('survive writing and reading', () => {
    for (const value of [9.58, 59.99, 60, 61.07, 3600, 3725.5]) expect(parseMark('seconds', formatMark('seconds', value).replace(' s', ''))).toBe(value);
  });
});

describe('your best against the mark', () => {
  it('comes from your sets, when both are counted the same way', () => {
    const h = history([set('combo-skate-juggle', '2026-03-01', { seconds: 60 }), set('combo-skate-juggle', '2026-03-05', { seconds: 84 })]);
    expect(markOf(goal, h)).toEqual({ value: 84, day: '2026-03-05' });
    expect(markOf({ ...goal, unit: 'count' }, h)).toBeNull();
    expect(markOf({ ...goal, step_id: null }, h)).toBeNull();
    expect(markOf({ ...goal, step_id: 'gone' }, h)).toBeNull();
    // The longest hold says nothing about the fastest time.
    expect(markOf({ ...goal, lower_wins: true }, h)).toBeNull();
  });
  it('uses the heaviest weight for a record in kilos', () => {
    const h = history([set('str-press', '2026-03-01', { reps: 5, weight_kg: 20 }), set('str-press', '2026-03-02', { reps: 1, weight_kg: 26 })]);
    expect(markOf({ ...goal, step_id: 'str-press', unit: 'kg' }, h)).toEqual({ value: 26, day: '2026-03-02' });
    expect(markOf({ ...goal, step_id: 'str-press', unit: 'count' }, h)).toEqual({ value: 5, day: '2026-03-01' });
  });
  it('sets a next step of about five percent, and never far beyond the mark', () => {
    const next = (seconds: number) => attempt(goal, history([set('combo-skate-juggle', '2026-03-05', { seconds })])).next;
    expect(next(84)).toBe(89);
    expect(next(5)).toBe(6);
    expect(next(119)).toBe(121);
    expect(next(140)).toBeNull();
  });
  it('says where you stand', () => {
    const text = (sets: TrainingSet[]) => attempt(goal, history(sets)).standing;
    expect(text([])).toBe('You haven’t recorded this yet. Do it once, and I can show you the way to 2:00.');
    expect(text([set('combo-skate-juggle', '2026-03-05', { seconds: 84 })])).toBe('Your best is 1:24. You need 36 s more to reach the mark. Next, aim for 1:29.');
    expect(text([set('combo-skate-juggle', '2026-03-05', { seconds: 120 })])).toBe('Your best is 2:00, the same as the mark. A little more, and it’s yours.');
    expect(text([set('combo-skate-juggle', '2026-03-05', { seconds: 150 })])).toBe('Your best in training is 2:30. That’s past the mark of 2:00, so plan an official attempt.');
    expect(attempt({ ...goal, step_id: null }, history()).standing).toBeNull();
  });
});

describe('the way to an attempt', () => {
  const phase = (day: string | null) => { const a = attempt({ ...goal, day }, history()); return [a.phase, a.days]; };
  it('builds up, gets lighter for two weeks, rests, and then asks', () => {
    expect(phase(null)).toEqual(['open', null]);
    expect(phase('2026-04-20')).toEqual(['build', 41]);
    expect(phase('2026-03-25')).toEqual(['build', 15]);
    expect(phase('2026-03-24')).toEqual(['sharpen', 14]);
    expect(phase('2026-03-13')).toEqual(['sharpen', 3]);
    expect(phase('2026-03-12')).toEqual(['rest', 2]);
    expect(phase('2026-03-10')).toEqual(['today', 0]);
    expect(phase('2026-03-09')).toEqual(['after', -1]);
  });
  it('asks for half the amount at the same effort, not for easier work', () => {
    expect(attempt({ ...goal, day: '2026-03-20' }, history()).advice).toMatch(/half.*just as hard/i);
  });
  it('never sends anyone to lift the maximum or run the whole distance several times a week', () => {
    const advice = (change: Partial<OfficialRecord>) => attempt({ ...goal, step_id: null, day: '2026-06-20', ...change }, history()).advice;
    for (const change of [{ unit: 'kg' as const, value: 200 }, { unit: 'metres' as const, value: 42_195 }, { unit: 'seconds' as const, value: 3 * 3600, lower_wins: true }, { unit: 'kmh' as const, value: 90 }]) expect([change, advice(change)]).toEqual([change, expect.not.stringMatching(/the full thing on two or three days/)]);
    expect(advice({ unit: 'kg', value: 200 })).toMatch(/lighter/);
    expect(advice({ unit: 'metres', value: 42_195 })).toMatch(/shorter/);
    expect(advice({ unit: 'kmh', value: 90 })).toMatch(/slower/);
    expect(advice({ unit: 'count', value: 100 })).toMatch(/two or three days a week/);
  });
  it('raises a weight in small steps', () => {
    const lift: OfficialRecord = { ...goal, step_id: 'str-deadlift', unit: 'kg', value: 200 };
    const next = (kg: number) => attempt(lift, history([set('str-deadlift', '2026-03-05', { reps: 1, weight_kg: kg })])).next!;
    expect(next(180)).toBeGreaterThan(180);
    expect(next(180)).toBeLessThanOrEqual(184);
    expect(next(40)).toBeLessThanOrEqual(41);
  });
  it('puts health first', () => {
    expect(attempt({ ...goal, day: '2026-03-20' }, history([], { pain_areas: ['ankle'] })).stop).toBe('This loads your foot or ankle. Let that settle first.');
    expect(attempt(goal, history([], { medical_flag: true })).stop).toMatch(/doctor/);
    expect(attempt(goal, history()).stop).toBeNull();
  });
  it('has a checklist with stable names', () => {
    expect(new Set(CHECKLIST.map((c) => c.id)).size).toBe(CHECKLIST.length);
    expect(CHECKLIST.map((c) => c.id)).toEqual(expect.arrayContaining(['rules', 'current', 'witnesses', 'video']));
  });
});

describe('breaking it', () => {
  it('needs a better result, also when less is better', () => {
    expect(isBetter(goal, 121, 120)).toBe(true);
    expect(isBetter(goal, 120, 120)).toBe(false);
    expect(isBetter({ lower_wins: true }, 9.57, 9.58)).toBe(true);
    expect(broke(goal, 120, '2026-03-10')).toBeNull();
    expect(broke({ ...goal, lower_wins: true }, 121, '2026-03-10')).toBeNull();
  });
  it('turns the goal into a record you hold, and keeps the old mark', () => {
    expect(broke({ ...goal, day: '2026-03-20' }, 131, '2026-03-10')).toEqual({ status: 'held', value: 131, beat: 120, day: '2026-03-10' });
  });
  it('is counted from what is saved', () => {
    const held = (scope: OfficialRecord['scope'], status: OfficialRecord['status'] = 'held') => ({ ...goal, scope, status });
    expect(heldText([])).toBeNull();
    expect(heldText([goal])).toBeNull();
    expect(heldText([held('world')])).toBe('You hold 1 world record.');
    expect(heldText([held('national'), held('national'), held('world'), held('other', 'past')])).toBe('You hold 1 world record and 2 national records.');
    expect(heldText([held('other')])).toBe('You hold 1 other record.');
  });
});

describe('a mark back in its field', () => {
  it('comes back exactly as it was saved', () => {
    const cases = [['count', 1204], ['seconds', 45.12], ['seconds', 60], ['seconds', 90.5], ['seconds', 5025.125], ['metres', 1005], ['metres', 42195], ['metres', 7.4], ['kg', 82.5], ['kmh', 42.51]] as const;
    for (const [unit, value] of cases) expect([unit, typedMark(unit, value), parseMark(unit, typedMark(unit, value))]).toEqual([unit, expect.any(String), value]);
  });
  it('is empty without a mark', () => expect(typedMark('count', null)).toBe(''));
});

describe('a typed day', () => {
  it('reads day, month and year', () => {
    expect(readDay('7', '3', '2019')).toBe('2019-03-07');
    expect(readDay(' 29 ', '02', '2024')).toBe('2024-02-29');
  });
  it('is empty when nothing was typed', () => expect(readDay('', ' ', '')).toBeNull());
  it('says when it can’t be a day, instead of guessing', () => {
    for (const [d, m, y] of [['31', '2', '2024'], ['29', '2', '2023'], ['0', '1', '2024'], ['1', '13', '2024'], ['1', '1', '24'], ['1', '', '2024'], ['', '', '2024'], ['x', '1', '2024'], ['1', '1', '1850']] as const) expect([d, m, y, readDay(d, m, y)]).toEqual([d, m, y, 'wrong']);
  });
});

describe('what is missing before a record can be saved', () => {
  const draft = { status: 'held' as const, title: 'Juggling on a board', value: 120, beat: null, day: '2019-03-07', lower_wins: false };
  const today = '2026-03-10';
  it('needs a name, a mark and a real day', () => {
    expect(recordProblem(draft, today)).toBeNull();
    expect(recordProblem({ ...draft, title: '  ' }, today)).toMatch(/name/);
    expect(recordProblem({ ...draft, value: null }, today)).toMatch(/mark/);
    expect(recordProblem({ ...draft, day: 'wrong' }, today)).toMatch(/day/);
  });
  it('does not let a record be set in the future, but a goal may have a day to come', () => {
    expect(recordProblem({ ...draft, day: '2026-03-11' }, today)).toMatch(/future/);
    expect(recordProblem({ ...draft, status: 'goal', day: '2026-06-01' }, today)).toBeNull();
    expect(recordProblem({ ...draft, day: null }, today)).toBeNull();
  });
  it('notices when the mark you beat was better than yours', () => {
    expect(recordProblem({ ...draft, beat: 130 }, today)).toMatch(/better/);
    expect(recordProblem({ ...draft, beat: 110 }, today)).toBeNull();
    expect(recordProblem({ ...draft, lower_wins: true, beat: 110 }, today)).toMatch(/better/);
    expect(recordProblem({ ...draft, beat: 'wrong' }, today)).toMatch(/mark you beat/);
  });
});
