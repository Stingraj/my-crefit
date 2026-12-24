import { buildLibrary, STANDARD, type OwnExercise } from '@/content/library';
import type { BodyCheck, Outing, Session, TrainingSet } from '@/db/repo';
import { qualifyingDays } from '@/domain/evidence';
import { proof, runFacts, runRecords } from '@/domain/runs';
import { allProgress } from '@/domain/today';

import { EMPTY_SET } from './support/db';

const TODAY = '2026-03-06'; // a Friday
let n = 0;
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `x${++n}`, session_id: `s${n}`, position: 0, step_id, day, ...values });
const run = (day: string, metres: number, seconds: number | null = null, step = 'run-easy') => set(step, day, { metres, seconds });
const oneKm = (day: string, value: number | null, pain = false): BodyCheck => ({ id: `check-${day}`, day, finished_at: `${day}T09:00:00.000Z`, results: [{ test: 'run_1km', value, pain }] });
const history = (sets: TrainingSet[], more: { checks?: BodyCheck[]; outings?: Outing[] } = {}) => ({ sessions: [] as Session[], sets, checks: [], outings: [], library: STANDARD, today: TODAY, ...more });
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

describe('running records', () => {
  it('finds the longest run and says where it came from', () => {
    const long = run('2026-03-02', 8200);
    expect(runRecords(history([run('2026-03-01', 6000), long, run('2026-03-03', 8200)])).longest).toEqual({ value: 8200, day: '2026-03-02', open: `/session/${long.session_id}` });
    expect(runRecords(history([])).longest).toBeNull();
  });

  it('takes a typed run for a best time only when its distance matches', () => {
    const best = (metres: number, seconds: number | null) => runRecords(history([run('2026-03-01', metres, seconds)])).best['5000'];
    expect(best(5000, 1600)).toMatchObject({ value: 1600, day: '2026-03-01' });
    expect(best(5250, 1700)).toMatchObject({ value: 1700 });
    expect(best(5251, 1700)).toBeNull();
    expect(best(4999, 1500)).toBeNull();
    expect(best(5000, null)).toBeNull();
    expect(best(5000, 0)).toBeNull();
  });

  it('uses the fastest stretch of a recorded run', () => {
    const gps = run('2026-03-02', 10100, 3700);
    const typed = run('2026-03-01', 5000, 1800);
    const outing: Outing = { id: gps.id, session_id: gps.session_id, kind: 'run', metres: 10104, seconds: 3700, climb: null, top_speed: null, splits: [], efforts: { '1000': 300, '5000': 1750, '10000': 3650 }, lost_seconds: 0 };
    const { best } = runRecords(history([typed, gps], { outings: [outing] }));
    expect(best['1000']).toMatchObject({ value: 300, open: `/session/${gps.session_id}` });
    expect(best['5000']).toMatchObject({ value: 1750, day: '2026-03-02' });
    expect(best['10000']).toMatchObject({ value: 3650 });
    // After a correction by hand, only the typed numbers are left.
    expect(runRecords(history([typed, { ...gps, metres: 9000 }], { outings: [outing] })).best).toEqual({ '1000': null, '5000': { value: 1800, day: '2026-03-01', open: `/session/${typed.session_id}` }, '10000': null });
  });

  it('counts the kilometre of the Body Check, unless it hurt or was left out', () => {
    const checks = [oneKm('2026-03-04', 280, true), oneKm('2026-03-03', null), oneKm('2026-03-02', 320), oneKm('2026-02-01', 340)];
    expect(runRecords(history([run('2026-03-01', 1000, 330)], { checks })).best['1000']).toEqual({ value: 320, day: '2026-03-02', open: '/body-check/check-2026-03-02' });
  });

  it('keeps the first of two equal results', () => {
    expect(runRecords(history([run('2026-03-05', 5000, 1600), run('2026-03-01', 5000, 1600)])).best['5000']!.day).toBe('2026-03-01');
    expect(runRecords(history([run('2026-03-01', 1000, 320)], { checks: [oneKm('2026-02-01', 320)] })).best['1000']!.day).toBe('2026-02-01');
  });
});

describe('what the coach knows about runs', () => {
  it('names this week’s distance and the longest run', () => {
    const sets = [run('2026-02-20', 9000), run('2026-03-02', 5200), run('2026-03-05', 3000)];
    expect(runFacts(history(sets))).toEqual([{ text: '8.2 km in 2 runs this week', from: 'Your runs' }, { text: 'Longest run: 9 km', from: 'Your runs, 20 February' }]);
    expect(runFacts(history([run('2026-02-20', 9000)]))).toEqual([{ text: 'No run this week yet', from: 'Your runs' }, { text: 'Longest run: 9 km', from: 'Your runs, 20 February' }]);
    expect(runFacts(history([]))).toEqual([]);
  });
});
