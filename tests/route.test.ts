import { fitTitle } from '@/domain/fitTitle';
import { axis, heightSeries, HIDDEN_METRES, lengthOf, paceLimit, paceSeries, shareable } from '@/domain/route';
import { distance, type RouteLeg } from '@/domain/track';

import { SAMPLE_RUN } from './support/sampleRun';

const DEGREE = (Math.PI / 180) * 6_371_000;
type Heights = (metres: number) => number | null;

/** Due north from Bengaluru, a point every 10 m and 3 s: 5:00 per km. */
const north = (from: number, to: number, seconds = from * 0.3, height: Heights = () => 900): RouteLeg =>
  Array.from({ length: (to - from) / 10 + 1 }, (_, i) => [12.97 + (from + i * 10) / DEGREE, 77.59, seconds + i * 3, height(from + i * 10)]);
/** How far north of the start a point is. */
const metresOf = (point: RouteLeg[number]) => (point[0] - 12.97) * DEGREE;
const span = (legs: RouteLeg[]) => legs.map((leg) => [metresOf(leg[0]!), metresOf(leg.at(-1)!)].map(Math.round));

describe('length of a saved route', () => {
  it('adds up the way between the points', () => {
    expect(lengthOf([north(0, 3000)])).toBeCloseTo(3000, 0);
    expect(lengthOf([])).toBe(0);
  });
  it('doesn’t count the jump over a pause', () => {
    expect(lengthOf([north(0, 1000), north(1500, 2500)])).toBeCloseTo(2000, 0);
  });
});

describe('hiding where someone started and stopped', () => {
  type Spot = readonly [x: number, y: number];
  const across = DEGREE * Math.cos((12.97 * Math.PI) / 180);
  /** A place so many metres east and north of a front door. */
  const spot = ([x, y]: Spot, seconds = 0, door: Spot = [0, 0]): RouteLeg[number] => [12.97 + (y + door[1]) / DEGREE, 77.59 + (x + door[0]) / across, seconds, 900];
  /** A point every 10 m along these corners. */
  const walk = (corners: readonly Spot[], door?: Spot): RouteLeg => {
    const places = corners.slice(1).flatMap(([x, y], i): Spot[] => {
      const [a, b] = corners[i]!;
      const n = Math.max(1, Math.round(Math.hypot(x - a, y - b) / 10));
      return Array.from({ length: n }, (_, k) => [a + ((x - a) * k) / n, b + ((y - b) * k) / n]);
    });
    return [...places, corners.at(-1)!].map((p, i) => spot(p, i * 3, door));
  };
  const place = (p: RouteLeg[number]) => ({ latitude: p[0], longitude: p[1] });
  /** How close the drawn line comes to a place, also between its points. */
  const closest = (legs: RouteLeg[], to: RouteLeg[number]) => Math.min(Infinity, ...legs.flatMap((leg) => leg.slice(1).flatMap((b, i) => {
    const a = leg[i]!;
    return Array.from({ length: 11 }, (_, k) => distance(place(to), { latitude: a[0] + ((b[0] - a[0]) * k) / 10, longitude: a[1] + ((b[1] - a[1]) * k) / 10 }));
  })));
  const laps = (corners: Spot[], times: number) => walk([...Array.from({ length: times }, () => corners).flat(), corners[0]!]);

  it.each<[string, RouteLeg[][], boolean]>([
    ['one long road', [[walk([[0, 0], [3000, 0]])]], true],
    ['the same road out and back, twice', [[walk([[0, 0], [1500, 0], [0, 0], [0, 1500], [0, 0]])]], true],
    ['a big loop from home, three times', [[laps([[0, 0], [900, 0], [900, 700], [0, 700]], 3)]], true],
    ['laps around the block', [[laps([[0, 0], [200, 0], [200, 150], [0, 150]], 5)]], false],
    ['a second recording that passes where the first one began', [[walk([[0, 0], [2000, 0]])], [walk([[2000, 50], [-1500, 50]])]], true],
    ['a gap in the signal while passing home', [[[...walk([[0, 0], [0, 1500], [-1500, 1500], [-1500, 0], [-400, 0]]), ...walk([[400, 0], [2000, 0]])]]], true],
    ['a pause at home', [[walk([[0, 0], [1500, 0], [0, 0]]), walk([[0, 0], [0, 1500]])]], true],
    ['someone who waits at the door while GPS wanders', [[[...Array.from({ length: 100 }, (_, i) => spot([[0, 12, 24, 30, 18, 6, -6, -18, -30, -18, -6][i % 11]!, (i % 3) * 4], i * 3)), ...walk([[0, 0], [3000, 0]])]]], true],
  ])('keeps 200 m away from every start and finish: %s', (_, recordings, drawn) => {
    const seen = shareable(recordings);
    expect(seen.length > 0).toBe(drawn);
    for (const legs of recordings) for (const end of [legs[0]![0]!, legs.at(-1)!.at(-1)!]) expect(closest(seen, end)).toBeGreaterThanOrEqual(HIDDEN_METRES);
  });
  it('does so wherever home is and whichever way someone goes', () => {
    let seed = 7;
    const random = (size: number) => { seed = (seed * 48271) % 2147483647; return (seed / 2147483647 - 0.5) * size; };
    let drawn = 0;
    for (let i = 0; i < 300; i++) {
      // From Kanyakumari to beyond the polar circle, on both sides of the equator and of Greenwich.
      const home: Spot = [random(300), random(130)];
      const scale = Math.cos((home[1] * Math.PI) / 180);
      const leg = walk([[0, 0], ...Array.from({ length: 6 }, (): Spot => [random(3000), random(3000)]), [0, 0]]).map(([a, b, t, h]): RouteLeg[number] => [home[1] + (a - 12.97), home[0] + ((b - 77.59) * across) / DEGREE / scale, t, h]);
      const seen = shareable([[leg]]);
      if (seen.length) drawn++;
      expect(closest(seen, leg[0]!)).toBeGreaterThanOrEqual(HIDDEN_METRES);
    }
    expect(drawn).toBeGreaterThan(290);
  });
  it('is cut the same way for neighbours, so the ends of the line don’t give away one door', () => {
    // The same road, joined at different doors. All of them lie in one map square.
    const road = walk([[0, 0], [3000, 0]]);
    const cut = (metres: number) => shareable([[road.slice(metres / 10)]])[0]![0];
    const cuts = Array.from({ length: 30 }, (_, i) => cut(i * 10));
    expect(new Set(cuts).size).toBeLessThanOrEqual(4);
    expect(cuts.filter((c) => c === cuts[0]).length).toBeGreaterThan(1);
  });
  it('keeps the rest of the run, at recorded points only', () => {
    const [run] = SAMPLE_RUN as [RouteLeg];
    const seen = shareable([SAMPLE_RUN]);
    expect(lengthOf(seen)).toBeGreaterThan(lengthOf(SAMPLE_RUN) * 0.6);
    for (const p of seen.flat()) expect(run).toContain(p);
  });
  it('leaves the gap of a pause as a gap', () => {
    const seen = shareable([[walk([[0, 0], [1500, 0]]), walk([[2000, 0], [4000, 0]])]]);
    expect(seen).toHaveLength(2);
    expect(seen[0]!.at(-1)).toEqual(spot([1500, 0], 450));
    expect(seen[1]![0]).toEqual(spot([2000, 0]));
  });
  it('shows nothing of a run that is too short, and copes with empty routes', () => {
    for (const legs of [[walk([[0, 0], [700, 0]])], [walk([[0, 0], [10, 0]])], [[spot([0, 0])]], [[]], []]) expect(shareable([legs])).toEqual([]);
    expect(shareable([])).toEqual([]);
  });
});

describe('pace', () => {
  it('is steady for a steady run', () => {
    const series = paceSeries([north(0, 2000)]);
    expect(series[0]!.metres).toBe(0);
    expect(series.at(-1)!.metres).toBeCloseTo(2000, 0);
    for (const s of series) expect(Math.abs(s.value - 300)).toBeLessThan(1);
  });
  it('goes on after a pause without a peak, although time and place jump', () => {
    const series = paceSeries([north(0, 1000), north(1800, 2800, 420)]);
    expect(series.at(-1)!.metres).toBeCloseTo(2000, 0);
    for (const s of series) expect(Math.abs(s.value - 300)).toBeLessThan(1);
  });
  it('has nothing to say about a run without distance', () => {
    expect(paceSeries([[[12.97, 77.59, 0, 900], [12.97, 77.59, 60, 900]]])).toEqual([]);
    expect(paceSeries([north(0, 80)])).toEqual([]);
    expect(paceSeries([])).toEqual([]);
  });
});

describe('the scale of the pace chart', () => {
  const slowest = (legs: RouteLeg[]) => Math.max(...paceSeries(legs).map((p) => p.value));
  /** The sample with a stop of so many seconds halfway. */
  const withStop = (seconds: number) => { const [run] = SAMPLE_RUN as [RouteLeg]; const half = run.length >> 1; return [run.map(([a, b, t, h], i): RouteLeg[number] => [a, b, i > half ? t + seconds : t, h])]; };
  const usual = slowest(SAMPLE_RUN);

  it('shows all of a run without stops', () => { expect(paceLimit(SAMPLE_RUN)).toBeCloseTo(usual, 5); });
  it.each([45, 300, 1800])('stays the same with a stop of %i seconds', (seconds) => {
    expect(slowest(withStop(seconds))).toBeGreaterThan(usual * 1.4);
    expect(paceLimit(withStop(seconds))).toBeGreaterThan(usual * 0.95);
    expect(paceLimit(withStop(seconds))).toBeLessThan(usual * 1.05);
  });
  it('keeps a slow warm-up and walking on the chart', () => {
    const walking = north(0, 3000).map(([a, b, , h], i): RouteLeg[number] => [a, b, i <= 60 ? i * 8 : 480 + (i - 60) * 3, h]);
    expect(paceLimit([walking])).toBeCloseTo(800, 0);
  });
  it('still shows half of a run that is mostly standing', () => {
    expect(paceLimit([north(0, 1000).map(([a, b, t, h]): RouteLeg[number] => [a, b, t * 10, h])])).toBeCloseTo(3000, 0);
  });
});

describe('height', () => {
  it('is compared with the start, because phones don’t agree on where the sea is', () => {
    const series = heightSeries([north(0, 2000, 0, (m) => 900 + m / 100)]);
    expect(series[0]!.value).toBeCloseTo(0, 5);
    expect(series.at(-1)!.value).toBeGreaterThan(18);
    expect(series.at(-1)!.value).toBeLessThan(21);
  });
  it('is left out when the phone recorded none, or too few to trust', () => {
    expect(heightSeries([north(0, 2000, 0, () => null)])).toEqual([]);
    expect(heightSeries([north(0, 2000, 0, (m) => (m > 1000 ? 900 : null))])).toEqual([]);
    expect(heightSeries([])).toEqual([]);
  });
  it('fills short gaps between recorded heights', () => {
    const series = heightSeries([north(0, 1000, 0, (m) => (m % 100 === 50 ? null : 900 + m / 100))]);
    expect(series.length).toBeGreaterThan(30);
    expect(series.every((s) => s.value >= -1 && s.value <= 11)).toBe(true);
  });
});

describe('the scale beside a chart', () => {
  it('has round steps around all values', () => {
    expect(axis([318, 366], [5, 10, 15, 30, 60])).toEqual([315, 330, 345, 360, 375]);
    expect(axis([-1.8, 21.7], [5, 10, 20, 50])).toEqual([-10, 0, 10, 20, 30]);
  });
  it('still has height when every value is the same', () => { expect(axis([0, 0], [5, 10])).toEqual([0, 5]); });
  it('never has more than six lines, however far the values are apart', () => {
    expect(axis([0, 4000], [5, 10]).length).toBeLessThanOrEqual(6);
    expect(axis([0, 4000], [5, 10]).at(-1)).toBeGreaterThanOrEqual(4000);
  });
});

describe('a title in a picture', () => {
  it('is large and on one line when it is short', () => { expect(fitTitle('Morning run', 920)).toEqual({ size: 76, lines: ['Morning run'] }); });
  it('breaks between words, and gets smaller before it gets long', () => {
    const { size, lines } = fitTitle('Slow recovery run around the lake with everyone from work', 920);
    expect(size).toBeLessThan(76);
    expect(lines.join(' ')).toBe('Slow recovery run around the lake with everyone from work');
    expect(lines.length).toBeLessThanOrEqual(3);
  });
  // Measured in the title font, twenty in a row. A picture can't scroll, so no line may be wider than its room.
  it.each([['W', 1.033], ['m', 0.963], ['N', 0.79], ['8', 0.72], ['d', 0.649], ['s', 0.558], ['t', 0.415], ['$', 0.647], ['Ñ', 0.79], ['ß', 0.691], ['Œ', 1.002], ['æ', 0.937]])('leaves enough room for %s', (letter, wide) => {
    const { size, lines } = fitTitle(letter.repeat(60), 920);
    expect(lines.join('')).toBe(letter.repeat(60));
    for (const line of lines) expect(line.length * wide * size).toBeLessThanOrEqual(920);
  });
  it('breaks a word that is wider than the picture', () => {
    const { lines } = fitTitle('W'.repeat(60), 920);
    expect(lines.join('')).toBe('W'.repeat(60));
    expect(lines.length).toBeLessThanOrEqual(4);
  });
});
