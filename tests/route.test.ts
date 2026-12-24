import { fitTitle } from '@/domain/fitTitle';
import { axis, heightSeries, HIDDEN_METRES, lengthOf, paceLimit, paceSeries, shareable, trimEnds } from '@/domain/route';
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

describe('hiding both ends of a shared route', () => {
  it('cuts 200 m along the route from each end', () => {
    expect(HIDDEN_METRES).toBe(200);
    expect(span(trimEnds([north(0, 3000)], HIDDEN_METRES))).toEqual([[200, 2800]]);
  });
  it('keeps no point of the hidden parts', () => {
    const [run] = SAMPLE_RUN as [RouteLeg];
    const kept = trimEnds(SAMPLE_RUN, HIDDEN_METRES).flat();
    const total = lengthOf(SAMPLE_RUN);
    const hidden = run.filter((_, i) => { const at = lengthOf([run.slice(0, i + 1)]); return at < 200 || at > total - 200; });
    expect(hidden.length).toBeGreaterThan(30);
    expect(kept.filter((p) => hidden.some((h) => h[0] === p[0] && h[1] === p[1]))).toEqual([]);
    const place = (p: RouteLeg[number]) => ({ latitude: p[0], longitude: p[1] });
    for (const end of [run[0]!, run.at(-1)!]) expect(Math.min(...kept.map((p) => distance(place(end), place(p))))).toBeGreaterThan(80);
  });
  it('cuts between two points that are far apart', () => {
    const [first, last] = [north(0, 1000)[0]!, north(0, 1000).at(-1)!];
    expect(span(trimEnds([[first, last]], 200))).toEqual([[200, 800]]);
  });
  it('drops a whole stretch when the hidden part is longer, and cuts the rest from the next one', () => {
    // 120 m, a pause, 1,000 m, a pause, 50 m.
    expect(span(trimEnds([north(0, 120), north(300, 1300), north(1500, 1550)], 200))).toEqual([[380, 1150]]);
  });
  it('leaves the gap of a pause as a gap', () => {
    expect(span(trimEnds([north(0, 1000), north(1500, 2500)], 200))).toEqual([[200, 1000], [1500, 2300]]);
  });
  it('leaves nothing of a run that is too short', () => {
    expect(trimEnds([north(0, 400)], 200)).toEqual([]);
    expect(trimEnds([north(0, 200), north(500, 700)], 200)).toEqual([]);
    expect(trimEnds([], 200)).toEqual([]);
    expect(lengthOf(trimEnds([north(0, 410)], 200))).toBeCloseTo(10, 0);
  });
  it('hides both ends of every recording, because each one can start or stop at home', () => {
    expect(span(shareable([[north(0, 1000)], [north(2000, 3500), north(3600, 4000)], [north(0, 300)]]))).toEqual([[200, 800], [2200, 3500], [3600, 3800]]);
    expect(shareable([])).toEqual([]);
  });
  it('never leaves a stretch without a line, such as a single point', () => {
    for (const legs of [[north(0, 200), north(300, 1300)], [north(0, 1000), north(1500, 1700)]]) for (const leg of trimEnds(legs, 200)) expect(lengthOf([leg])).toBeGreaterThan(1);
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
