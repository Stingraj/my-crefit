import { STANDARD } from '@/content/library';
import type { Session, TrainingSet } from '@/db/repo';
import { EMPTY_SET } from '@/domain/evidence';
import { dailyPoints, datesOf, improvements, minutesPerBucket, rangeOf, sameStretchBefore, totals } from '@/domain/stats';

const TODAY = '2026-03-04'; // a Wednesday
const run = STANDARD.all.find((x) => x.category === 'running' && x.measure === 'distance')!;
const trick = STANDARD.all.find((x) => x.category === 'skating' && x.measure === 'attempts')!;
let n = 0;
const entry = (day: string, step_id: string, values: Partial<TrainingSet>, minutes = 30) => {
  const id = `s${++n}`;
  const session: Session = { id, day, title: 'x', plan: [], started_at: `${day}T10:00:00.000Z`, finished_at: new Date(Date.parse(`${day}T10:00:00.000Z`) + minutes * 60_000).toISOString(), feeling: null };
  const set: TrainingSet = { ...EMPTY_SET, id: `x${n}`, session_id: id, position: 0, step_id, day, ...values };
  return { session, set };
};
const records = (...list: ReturnType<typeof entry>[]) => ({ sessions: list.map((e) => e.session), sets: list.map((e) => e.set), library: STANDARD });

describe('periods', () => {
  it('knows the week, month and year around a day', () => {
    expect(rangeOf('week', TODAY)).toMatchObject({ from: '2026-03-02', to: '2026-03-08', name: 'This week' });
    expect(rangeOf('month', TODAY, 1)).toMatchObject({ from: '2026-02-01', to: '2026-02-28', name: 'Last month' });
    expect(rangeOf('month', TODAY).buckets).toHaveLength(31);
    expect(rangeOf('year', TODAY).buckets).toHaveLength(12);
    expect(rangeOf('year', '2028-02-29').buckets[1]).toMatchObject({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('says the dates of a period', () => {
    expect(datesOf('week', rangeOf('week', TODAY))).toBe('2 to 8 March');
    expect(datesOf('week', rangeOf('week', TODAY, 1))).toBe('23 February to 1 March');
    expect(datesOf('month', rangeOf('month', TODAY, 1))).toBe('February 2026');
    expect(datesOf('year', rangeOf('year', TODAY, 1))).toBe('2025');
  });

  it('compares an unfinished period with the same stretch before', () => {
    expect(sameStretchBefore('week', TODAY)).toEqual({ from: '2026-02-23', to: '2026-02-25' });
    expect(sameStretchBefore('month', TODAY)).toEqual({ from: '2026-02-01', to: '2026-02-04' });
    expect(sameStretchBefore('month', '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(sameStretchBefore('year', TODAY)).toEqual({ from: '2025-01-01', to: '2025-03-04' });
    expect(sameStretchBefore('year', '2028-02-29')).toEqual({ from: '2027-01-01', to: '2027-02-28' });
  });
});

describe('totals', () => {
  const all = records(
    entry('2026-03-02', run.id, { metres: 5000, seconds: 1500 }), entry('2026-03-03', run.id, { metres: 2000 }),
    entry('2026-03-03', trick.id, { attempts: 10, successes: 4 }), entry('2026-02-20', trick.id, { attempts: 10, successes: 1 }),
  );
  it('adds up only what was recorded inside the period', () => {
    expect(totals(all, '2026-03-02', '2026-03-08')).toEqual({ sessions: 3, days: 2, minutes: 90, sets: 3, runMetres: 7000, pace: 300, skates: 1, skateMetres: 0, tries: 10, clean: 4 });
    expect(totals(all, '2026-01-01', '2026-01-31')).toMatchObject({ sessions: 0, minutes: 0, pace: null, tries: 0 });
  });
  it('puts training time in the right bar', () => {
    expect(minutesPerBucket(all, rangeOf('week', TODAY))).toEqual([30, 60, 0, 0, 0, 0, 0]);
    expect(minutesPerBucket(all, rangeOf('year', TODAY)).slice(0, 4)).toEqual([0, 30, 90, 0]);
  });
  it('shows tricks as a daily success rate', () => {
    expect(dailyPoints(trick, all.sets).map((p) => [p.day, p.value])).toEqual([['2026-02-20', 10], ['2026-03-03', 40]]);
  });
});

describe('improvements', () => {
  it('names only what beat everything before the period, biggest change first', () => {
    const all = records(
      entry('2026-02-01', 'push-2', { reps: 10 }), entry('2026-03-03', 'push-2', { reps: 11 }),
      entry('2026-02-01', 'pull-2', { reps: 4 }), entry('2026-03-03', 'pull-2', { reps: 7 }),
      entry('2026-02-01', 'legs-1', { reps: 20 }), entry('2026-03-03', 'legs-1', { reps: 20 }),
      entry('2026-03-03', 'core-1', { seconds: 60 }), // first record, nothing to compare with
    );
    expect(improvements(all, '2026-03-02').map((i) => [i.exercise.id, i.before.amount, i.now.amount])).toEqual([['pull-2', 4, 7], ['push-2', 10, 11]]);
  });
});
