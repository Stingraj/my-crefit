import { STANDARD } from '@/content/library';
import type { Session, TrainingSet } from '@/db/repo';
import { activities, compareText, describeActivity, partsIn, sumUp, timeText, type Filter } from '@/domain/activities';
import { stretchBefore, totals } from '@/domain/stats';

import { EMPTY_SET } from './support/db';

let n = 0;
/** A session of `minutes` with its sets, at a time of the day. */
const session = (day: string, minutes: number, sets: [string, Partial<TrainingSet>][], hour = 10) => {
  const id = `s${++n}`;
  const start = `${day}T${hour}:00:00.000Z`;
  const row: Session = { id, day, title: id, plan: [], started_at: start, finished_at: new Date(Date.parse(start) + minutes * 60_000).toISOString(), feeling: null, shoe_id: null };
  return { row, sets: sets.map(([step_id, values], position): TrainingSet => ({ ...EMPTY_SET, id: `x${++n}`, session_id: id, position, step_id, day, ...values })) };
};
const history = (...list: ReturnType<typeof session>[]) => ({ sessions: list.map((s) => s.row), sets: list.flatMap((s) => s.sets), library: STANDARD });

const easy = session('2026-03-02', 30, [['run-easy', { metres: 5000, seconds: 1810 }]]);
const untimed = session('2026-03-03', 25, [['run-easy', { metres: 4000 }]]);
const mixed = session('2026-03-04', 60, [['push-2', { reps: 12 }], ['run-easy', { metres: 3000, seconds: 1200 }], ['push-2', { reps: 10 }]]);
const skate = session('2026-03-04', 40, [['skateboard-3', { attempts: 10, successes: 4 }]], 18);
const strength = session('2026-03-05', 45, [['pull-2', { reps: 5 }]]);
const old = session('2026-02-10', 50, [['run-easy', { metres: 9000, seconds: 3000 }]]);
const all = history(old, easy, untimed, mixed, skate, strength);
const march = (filter: Filter) => activities(all, filter, '2026-03-01', '2026-03-31');

describe('activities', () => {
  it('lists every session of the period once, newest first', () => {
    expect(march('all').map((a) => a.session.id)).toEqual([strength, skate, mixed, untimed, easy].map((s) => s.row.id));
    expect(march('all').map((a) => a.kind)).toEqual(['workout', 'skate', 'mixed', 'run', 'run']);
  });

  it('filters by what was done, and splits a session with both', () => {
    expect(march('run').map((a) => [a.session.id, a.metres, a.seconds])).toEqual([[mixed.row.id, 3000, 1200], [untimed.row.id, 4000, 1500], [easy.row.id, 5000, 1810]]);
    expect(march('workout').map((a) => [a.session.id, a.sets, a.seconds])).toEqual([[strength.row.id, 1, 2700], [mixed.row.id, 2, 2400]]);
    expect(march('skate').map((a) => [a.session.id, a.seconds])).toEqual([[skate.row.id, 2400]]);
  });

  it('knows walks, rides and joggling, and offers only what someone has done', () => {
    const more = history(session('2026-03-02', 40, [['walk-easy', { metres: 3000, seconds: 2400 }]]), session('2026-03-03', 60, [['ride-easy', { metres: 20000, seconds: 3600 }]]), session('2026-03-04', 10, [['combo-jog-juggle', { metres: 1000, seconds: 500 }]]));
    expect(partsIn(more)).toEqual(['run', 'walk', 'ride']);
    expect(partsIn(all)).toEqual(['run', 'skate', 'workout']);
    const lines = activities(more, 'all', '2026-03-01', '2026-03-31').map((a) => Object.values(describeActivity(a, '2026-03-04')));
    expect(lines).toEqual([['Today, 8:20, 8:20 per km', '1 km'], ['Yesterday, 1:00:00, 20.0 km/h', '20 km'], ['2 days ago, 40:00, 13:20 per km', '3 km']]);
    // The same joggling counts as running in the totals of Progress.
    expect(totals(more, '2026-03-01', '2026-03-31')).toMatchObject({ runMetres: 1000, walkMetres: 3000, rideMetres: 20000 });
    expect(compareText('ride', { count: 1, metres: 20000, seconds: 3600 }, { count: 1, metres: 15000, seconds: 3600 }, 'week', 0)).toBe('5 km more than by this point last week');
  });

  it('describes each one by what matters most', () => {
    const lines = (filter: Filter) => march(filter).map((a) => Object.values(describeActivity(a, '2026-03-05')));
    expect(lines('all')).toEqual([['Today, 1 set', '45 min'], ['Yesterday, 4 of 10 clean', '40 min'], ['Yesterday, 3 sets, 3 km', '1 h'], ['2 days ago, 25 min', '4 km'], ['3 days ago, 30:10, 6:02 per km', '5 km']]);
    expect(lines('run')[0]).toEqual(['Yesterday, 20:00, 6:40 per km', '3 km']);
    expect(lines('workout')[1]).toEqual(['Yesterday, 2 sets', '40 min']);
  });

  it('adds up to the same numbers as Progress', () => {
    const progress = totals(all, '2026-03-01', '2026-03-31');
    expect(sumUp(march('all'))).toEqual({ count: 5, metres: progress.runMetres, seconds: progress.minutes * 60 });
    expect(sumUp(march('run'))).toEqual({ count: 3, metres: 12000, seconds: 1200 + 1500 + 1810 });
    expect(sumUp([])).toEqual({ count: 0, metres: 0, seconds: 0 });
  });

  it('never counts running time twice, even when it is longer than the session', () => {
    const short = history(session('2026-03-02', 10, [['push-2', { reps: 5 }], ['run-easy', { metres: 3000, seconds: 1200 }]]));
    expect(activities(short, 'workout', '2026-03-01', '2026-03-31')[0]!.seconds).toBe(0);
    expect(activities(short, 'all', '2026-03-01', '2026-03-31')[0]!.seconds).toBe(1200);
  });

  it('keeps a session whose exercise this phone does not know', () => {
    const unknown = history(session('2026-03-02', 20, [['made-on-another-phone', { reps: 5 }]]));
    expect(activities(unknown, 'all', '2026-03-01', '2026-03-31')).toMatchObject([{ kind: 'workout', seconds: 1200 }]);
  });
});

describe('comparison with the period before', () => {
  it('takes the same stretch for the current period and all of it for older ones', () => {
    expect(stretchBefore('month', '2026-03-04', 0)).toEqual({ from: '2026-02-01', to: '2026-02-04' });
    expect(stretchBefore('month', '2026-03-04', 1)).toMatchObject({ from: '2026-01-01', to: '2026-01-31' });
    expect(stretchBefore('week', '2026-03-04', 2)).toMatchObject({ from: '2026-02-09', to: '2026-02-15' });
    expect(stretchBefore('year', '2026-03-04', 1)).toMatchObject({ from: '2024-01-01', to: '2024-12-31' });
  });

  it('says it in plain words', () => {
    const sum = (count: number, metres: number, minutes: number) => ({ count, metres, seconds: minutes * 60 });
    expect(compareText('run', sum(8, 42600, 252), sum(6, 33500, 200), 'month', 0)).toBe('9.1 km more than by this point last month');
    expect(compareText('run', sum(1, 5000, 30), sum(6, 33500, 200), 'week', 0)).toBe('28.5 km less than by this point last week');
    expect(compareText('all', sum(3, 5000, 90), sum(2, 0, 50), 'week', 1)).toBe('40 min more than the week before');
    expect(compareText('workout', sum(2, 0, 50), sum(2, 0, 50), 'year', 2)).toBe('The same as the year before');
    expect(compareText('run', sum(1, 5000, 30), sum(0, 0, 0), 'month', 0)).toBe('Nothing by this point last month');
    expect(compareText('skate', sum(1, 0, 30), sum(0, 0, 0), 'month', 3)).toBe('Nothing the month before');
    expect([0, 59 * 60, 3600, 252 * 60].map(timeText)).toEqual(['0 min', '59 min', '1 h', '4 h 12 min']);
    // Less than the shown precision is no difference.
    expect(compareText('run', sum(1, 5010, 30), sum(1, 5000, 30), 'month', 0)).toBe('The same as by this point last month');
  });
});
