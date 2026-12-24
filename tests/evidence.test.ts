import { findStep, LADDER_BY_ID, LADDERS } from '@/content/path';
import { MOVES } from '@/mo/moves';
import { EMPTY_SET, bestOf, describeRule, ladderProgress, qualifyingDays, stageOf, type SetEntry, oddRun } from '@/domain/evidence';

const step = (id: string) => findStep(id)!.step;
const set = (step_id: string, day: string, values: Partial<SetEntry>): SetEntry => ({ ...EMPTY_SET, step_id, day, ...values });
const times = <T,>(n: number, item: T) => Array.from({ length: n }, () => item);

describe('evidence', () => {
  it('counts a day only when enough sets reach the target', () => {
    const push = step('push-2'); // 3 sets of 12
    expect(qualifyingDays(push, times(2, set('push-2', '2026-03-01', { reps: 12 })))).toEqual([]);
    expect(qualifyingDays(push, [...times(2, set('push-2', '2026-03-01', { reps: 12 })), set('push-2', '2026-03-01', { reps: 11 })])).toEqual([]);
    expect(qualifyingDays(push, times(3, set('push-2', '2026-03-01', { reps: 14 })))).toEqual(['2026-03-01']);
  });

  it('judges tries by success rate and needs the full number of tries', () => {
    const ollie = step('skateboard-3'); // 5 clean of 10
    expect(qualifyingDays(ollie, [set('skateboard-3', '2026-03-01', { attempts: 5, successes: 5 })])).toEqual([]);
    expect(qualifyingDays(ollie, [set('skateboard-3', '2026-03-01', { attempts: 20, successes: 9 })])).toEqual([]);
    expect(qualifyingDays(ollie, times(2, set('skateboard-3', '2026-03-01', { attempts: 10, successes: 5 })))).toEqual(['2026-03-01']);
  });

  it('moves up only on recorded evidence, and never calls a placed step done', () => {
    const ladder = LADDER_BY_ID.push;
    const placed = ladderProgress(ladder, [], 2);
    expect(placed.current).toBe(2);
    expect(placed.steps.map((s) => s.state)).toEqual(['placed', 'placed', 'current', 'ahead', 'ahead']);
    const proven = ['2026-03-01', '2026-03-03', '2026-03-05'].flatMap((day) => times(3, set('push-1', day, { reps: 10 })));
    expect(ladderProgress(ladder, proven).steps.map((s) => s.state)).toEqual(['done', 'current', 'ahead', 'ahead', 'ahead']);
    expect(ladderProgress(ladder, proven.slice(0, 6)).current).toBe(0);
  });

  it('names skill stages from evidence alone', () => {
    const spin = step('katana-1'); // 3 sets of 30 seconds, 3 days
    const good = (n: number) => Array.from({ length: n }, (_, i) => times(3, set('katana-1', `2026-03-0${i + 1}`, { seconds: 30 }))).flat();
    expect(stageOf(spin, [])).toBe('Not started');
    expect(stageOf(spin, [set('katana-1', '2026-03-01', { seconds: 5 })])).toBe('Learning');
    expect(stageOf(spin, good(1))).toBe('Practicing');
    expect(stageOf(spin, good(3))).toBe('Consistent');
    expect(stageOf(spin, good(6))).toBe('Mastered');
  });

  it('never reports a best for sets without a result', () => {
    expect(bestOf(step('skateboard-3'), [set('skateboard-3', '2026-03-01', { attempts: 10, successes: 0 })])).toBeNull();
    expect(bestOf(step('push-2'), [set('push-2', '2026-03-01', { reps: 8 }), set('push-2', '2026-03-02', { reps: 8 })])).toEqual({ amount: 8, day: '2026-03-01' });
  });

  it('has five complete steps on every ladder', () => {
    const ids = LADDERS.flatMap((l) => l.steps.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const ladder of LADDERS) {
      expect(ladder.steps).toHaveLength(5);
      for (const s of ladder.steps) {
        expect(MOVES[s.move]).toBeDefined();
        expect(s.cues).toHaveLength(3);
        expect([s.setup, s.mistake, s.easier, s.harder].every((t) => t.length > 0)).toBe(true);
        expect(s.measure === 'attempts').toBe(s.rule.tries !== undefined);
        expect(describeRule(s)).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it('asks back when a typed run is far beyond every run before it', () => {
    const run = (metres: number, longest?: number) => oddRun({ category: 'running' }, { metres, seconds: null }, longest);
    expect(run(21_100, 5000)).toBe('21.1 km is more than twice your longest run, 5 km.');
    expect(run(42_200, 0)).toBe('42.2 km is far for the first run you save here.');
    expect([run(21_100, 12_000), run(9_900, 0), run(9_900, 2000), run(21_100)]).toEqual([null, null, null, null]);
    expect(oddRun({ category: 'cycling' }, { metres: 60_000, seconds: null }, 0)).toBeNull();
  });

  it('asks back when a typed run can’t be true', () => {
    const run = (metres: number, seconds: number | null) => oddRun({ category: 'running' }, { metres, seconds });
    expect(run(52_000, 1800)).toContain('world record');
    expect(run(52_000, null)).toContain('marathon');
    expect([run(5200, 1800), run(1000, 200), run(42_195, 4 * 3600), run(400, 45)]).toEqual([null, null, null, null]);
  });
});
