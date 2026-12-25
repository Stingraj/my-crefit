import { buildLibrary, STANDARD, type OwnExercise } from '@/content/library';
import type { BodyCheck, Outing, Session, TrainingSet } from '@/db/repo';
import { qualifyingDays } from '@/domain/evidence';
import { longestRun, newRecords, outdoorRecords, proof, tripsOf } from '@/domain/outings';
import { achievements } from '@/domain/achievements';
import { reply, topicOf } from '@/domain/chat';
import { allProgress, type History } from '@/domain/today';

import { EMPTY_HISTORY, EMPTY_SET } from './support/db';

const TODAY = '2026-03-06'; // a Friday
let n = 0;
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `x${++n}`, session_id: `s${n}`, position: 0, step_id, day, ...values });
const run = (day: string, metres: number, seconds: number | null = null, step = 'run-easy') => set(step, day, { metres, seconds });
const oneKm = (day: string, value: number | null, pain = false): BodyCheck => ({ id: `check-${day}`, day, finished_at: `${day}T09:00:00.000Z`, results: [{ test: 'run_1km', value, pain }] });
const sessionsOf = (sets: TrainingSet[]): Session[] => [...new Map(sets.map((x) => [x.session_id, x])).values()].sort((a, b) => (a.day < b.day ? 1 : -1))
  .map((x) => ({ id: x.session_id, day: x.day, title: 'Run', plan: [], started_at: `${x.day}T06:00:00.000Z`, finished_at: `${x.day}T07:00:00.000Z`, feeling: null, shoe_id: null }));
const history = (sets: TrainingSet[], more: { checks?: BodyCheck[]; outings?: Outing[] } = {}): History => ({ ...EMPTY_HISTORY, sessions: sessionsOf(sets), sets, today: TODAY, ...more });
const records = (h: History) => Object.fromEntries(outdoorRecords('run', tripsOf('run', h), h.checks).map(({ title, ...r }) => [title, r]));
const days = (step: string, sets: TrainingSet[]) => qualifyingDays(STANDARD.find(step)!, proof(STANDARD.find(step)!, sets, STANDARD));

describe('runs as proof for the level', () => {
  it('counts any run that reaches the distance, whatever it was logged as', () => {
    const sets = [run('2026-03-01', 6000), run('2026-03-02', 10000, 3600, 'run-tempo'), run('2026-03-03', 4990)];
    expect(days('engine-2', sets)).toEqual(['2026-03-01', '2026-03-02']);
    expect(days('engine-3', sets)).toEqual(['2026-03-02']);
    expect(days('engine-5', sets)).toEqual([]);
  });

  it('never adds two short runs together', () => {
    const first = run('2026-03-01', 2500);
    expect(days('engine-2', [first, { ...first, id: 'other', position: 1 }])).toEqual([]);
  });

  it('counts walk-and-run, sprints and intervals only for their own step', () => {
    const sets = [set('engine-1', '2026-03-01', { seconds: 3600, metres: 8000 }), run('2026-03-02', 5000, null, 'run-sprint'), run('2026-03-03', 5000, null, 'engine-4')];
    expect(days('engine-2', sets)).toEqual([]);
    expect(days('engine-1', sets)).toEqual(['2026-03-01']);
    expect(days('engine-1', [run('2026-03-01', 6000, 2400)])).toEqual([]);
    expect(days('engine-4', [run('2026-03-01', 6000)])).toEqual([]);
  });

  it('leaves other exercises alone', () => {
    const sets = [set('push-1', '2026-03-01', { reps: 10 }), run('2026-03-01', 6000)];
    expect(proof(STANDARD.find('push-1')!, sets, STANDARD)).toEqual([sets[0]]);
    expect(proof(STANDARD.find('run-tempo')!, sets, STANDARD)).toEqual([]);
  });

  it('raises the running level, and lowers it again without the run', () => {
    const sets = [run('2026-03-01', 6000), run('2026-03-03', 5000)];
    expect(allProgress(history(sets)).engine.current).toBe(2);
    expect(allProgress(history(sets.slice(1))).engine.current).toBe(0);
    expect(allProgress(history(sets)).push.current).toBe(0);
  });

  it('counts the user’s own runs too', () => {
    const own: OwnExercise = { id: 'own-run', title: 'Lake loop', category: 'running', measure: 'distance', level: 0, rule: { sets: 1, amount: 4000, days: 3 }, is_skill: false, per_side: false, weighted: false, loads: [], how: '', deleted_at: null };
    const library = buildLibrary([own]);
    const sets = [run('2026-03-01', 6000, null, 'own-run'), run('2026-03-03', 5000)];
    expect(allProgress({ ...history(sets), library }).engine.current).toBe(2);
  });
});

describe('achievements', () => {
  it('count the same runs as the running level', () => {
    const earned = (h: History) => achievements(h).find((x) => x.id === 'steps-1')!.earnedOn;
    expect(earned(history([run('2026-03-01', 6000), run('2026-03-03', 5000)]))).toBe('2026-03-03');
    expect(earned(history([run('2026-03-01', 6000)]))).toBeNull();
  });
});

describe('running records', () => {
  it('finds the longest run and says where it came from', () => {
    const long = run('2026-03-02', 8200);
    expect(records(history([run('2026-03-01', 6000), long, run('2026-03-03', 8200)]))['Longest run']).toEqual({ value: '8.2 km', day: '2026-03-02', open: `/session/${long.session_id}` });
    expect(records(history([]))).toEqual({});
  });

  it('takes a typed run for a best time only when its distance matches', () => {
    const best = (metres: number, seconds: number | null) => records(history([run('2026-03-01', metres, seconds)]))['Fastest 5 km'];
    expect(best(5000, 1600)).toMatchObject({ value: '26:40', day: '2026-03-01' });
    expect(best(5250, 1700)).toMatchObject({ value: '28:20' });
    for (const [metres, seconds] of [[5251, 1700], [4999, 1500], [5000, null], [5000, 0]] as const) expect(best(metres, seconds)).toBeUndefined();
  });

  it('never makes a record out of a time nobody can run', () => {
    expect(records(history([run('2026-03-01', 5000, 300)]))['Fastest 5 km']).toBeUndefined();
    expect(records(history([run('2026-03-01', 5000, 300), run('2026-03-02', 5000, 1500)]))['Fastest 5 km']).toMatchObject({ value: '25:00' });
  });

  it('uses the fastest stretch of a recorded run', () => {
    const gps = run('2026-03-02', 10100, 3700), typed = run('2026-03-01', 5000, 1800);
    const outing: Outing = { id: gps.id, session_id: gps.session_id, kind: 'run', metres: 10104, seconds: 3700, climb: null, top_speed: null, splits: [], efforts: { '1000': 300, '5000': 1750, '10000': 3650 }, lost_seconds: 0 };
    const all = records(history([typed, gps], { outings: [outing] }));
    expect(all['Fastest 1 km']).toMatchObject({ value: '5:00', open: `/session/${gps.session_id}` });
    expect(all['Fastest 5 km']).toMatchObject({ value: '29:10', day: '2026-03-02' });
    expect(all['Fastest 10 km']).toMatchObject({ value: '1:00:50' });
    // After a correction by hand, only the typed numbers are left.
    const after = records(history([typed, { ...gps, metres: 9000 }], { outings: [outing] }));
    expect(after['Fastest 5 km']).toEqual({ value: '30:00', day: '2026-03-01', open: `/session/${typed.session_id}` });
    expect(Object.keys(after)).toEqual(['Longest run', 'Fastest 5 km']);
  });

  it('counts the kilometre of the Body Check, unless it hurt or was left out', () => {
    const checks = [oneKm('2026-03-04', 280, true), oneKm('2026-03-03', null), oneKm('2026-03-02', 320), oneKm('2026-02-01', 340)];
    expect(records(history([run('2026-03-01', 1000, 330)], { checks }))['Fastest 1 km']).toEqual({ value: '5:20', day: '2026-03-02', open: '/body-check/check-2026-03-02' });
  });

  it('keeps the first of two equal results', () => {
    expect(records(history([run('2026-03-05', 5000, 1600), run('2026-03-01', 5000, 1600)]))['Fastest 5 km']!.day).toBe('2026-03-01');
    expect(records(history([run('2026-03-01', 1000, 320)], { checks: [oneKm('2026-02-01', 320)] }))['Fastest 1 km']!.day).toBe('2026-02-01');
  });

  it('cheers only for what beats everything before, the Body Check too', () => {
    const slow = run('2026-03-01', 1000, 400), fast = run('2026-03-03', 1000, 330);
    const cheer = (checks: BodyCheck[]) => { const h = history([slow, fast], { checks }), trips = tripsOf('run', h); return newRecords('run', trips[0]!, trips, checks).map((r) => r.title); };
    expect(cheer([])).toEqual(['Fastest 1 km']);
    expect(cheer([oneKm('2026-03-02', 320)])).toEqual([]);
    expect(cheer([oneKm('2026-03-05', 320)])).toEqual(['Fastest 1 km']); // That one came later.
  });

  it('knows the longest run, not the longest ride', () => {
    expect(longestRun([run('2026-03-01', 6000), run('2026-03-02', 8000, null, 'run-long'), set('ride-easy', '2026-03-03', { metres: 40000 })], STANDARD)).toBe(8000);
    expect(longestRun([], STANDARD)).toBe(0);
  });
});

describe('Mo on your best runs', () => {
  const h = history([run('2026-02-20', 9000, 3300), run('2026-03-02', 5000, 1500)]);
  const ask = (text: string, of = h) => reply(text, of, new Date(`${TODAY}T10:00:00`));

  it('answers with saved records only', () => {
    for (const text of ['What is my fastest 5 km?', 'my best 5k', 'what’s my 5k record?', '5 km pb']) { expect(topicOf(text)).toBe('record'); expect(ask(text).body).toBe('Fastest 5 km: 25:00, 4 days ago.'); }
    expect(ask('How far was my longest run?').body).toMatch(/^Longest run: 9 km, /);
    expect(ask('my best 10 km').body).toMatch(/^You have no time for 10 km yet\. Your running records:\n• Longest run: 9 km/);
    expect(ask('running records').body).toMatch(/• Longest run: 9 km.*\n• Fastest 5 km: 25:00/);
    expect(ask('fastest 5 km', history([])).body).toBe('No run saved yet. Your first one sets your first records.');
  });

  it('leaves other questions alone', () => {
    for (const text of ['best running shoes', 'what is the best way to run faster', 'my best push-up', 'my knee hurts after my longest run']) expect(ask(text).body).not.toMatch(/^(Longest|Fastest|Your running records)/);
  });
});
