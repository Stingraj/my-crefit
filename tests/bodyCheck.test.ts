import { AREAS, balanceGap, currentLevels, ladderStarts, placements, TESTS, weakLinks, type Result, type TestId } from '@/domain/bodyCheck';

const results = (values: Partial<Record<TestId, number | null>>, pain: TestId[] = []): Result[] =>
  TESTS.map((t) => ({ test: t.id, value: values[t.id] ?? null, pain: pain.includes(t.id) }));
const level = (r: Result[], area: string) => placements(r).find((p) => p.area === area)!.level;

describe('body check', () => {
  it('places every area on its boundaries', () => {
    for (const [reps, expected] of [[0, 0], [4, 0], [5, 1], [19, 1], [20, 2], [40, 3], [200, 3]] as const) expect(level(results({ push_ups: reps }), 'push')).toBe(expected);
    for (const [seconds, expected] of [[29, 0], [30, 1], [60, 2], [120, 3]] as const) expect(level(results({ plank: seconds }), 'core')).toBe(expected);
    expect(level(results({ dead_hang: 60 }), 'pull')).toBe(1);
    expect(level(results({ dead_hang: 60, pull_ups: 6 }), 'pull')).toBe(2);
  });

  it('never places anyone at Elite', () => {
    const best = results({ overhead_squat: 3, overhead_reach: 2, forward_fold: 2, balance_left: 60, balance_right: 60, plank: 300, push_ups: 300, dead_hang: 180, pull_ups: 50, run_1km: 150, skills: 1023 });
    expect(Math.max(...placements(best).map((p) => p.level!))).toBe(3);
  });

  it('leaves skipped tests unknown and never calls them weak', () => {
    const some = results({ push_ups: 25, plank: 20, balance_left: 40, balance_right: 45 });
    expect(level(some, 'pull')).toBeNull();
    expect(level(some, 'engine')).toBeNull();
    expect(weakLinks(placements(some))).toEqual(['core', 'balance']);
    expect(weakLinks(placements(results({ push_ups: 25 })))).toEqual([]);
  });

  it('pauses an area that hurts', () => {
    const push = placements(results({ push_ups: 30 }, ['push_ups'])).find((p) => p.area === 'push')!;
    expect(push).toMatchObject({ level: null, pain: true });
  });

  it('uses the weaker leg and reports a clear difference', () => {
    const uneven = results({ balance_left: 20, balance_right: 60 });
    expect(level(uneven, 'balance')).toBe(0);
    expect(balanceGap(uneven)).toEqual({ weaker: 'left', left: 20, right: 60 });
    expect(balanceGap(results({ balance_left: 55, balance_right: 60 }))).toBeNull();
  });

  it('starts ladders at the level found, and raises levels only through training', () => {
    const r = results({ push_ups: 6, plank: 10 });
    expect(ladderStarts(r)).toMatchObject({ push: 1, core: 0 });
    const flat = Object.fromEntries([...AREAS, 'handstand', 'skateboard', 'katana'].map((id) => [id, { current: 0 }])) as Parameters<typeof currentLevels>[1];
    const now = currentLevels(r, { ...flat, push: { current: 3 } });
    expect(now.find((p) => p.area === 'push')).toMatchObject({ level: 3, earned: true });
    expect(now.find((p) => p.area === 'pull')!.level).toBeNull();
  });
});
