import { SAMPLE_RUN } from '@/content/sampleRun';
import { fitTitle } from '@/domain/fitTitle';
import { fitRoute, linePath } from '@/domain/mapView';
import { axis, distances, heightSeries, HIDDEN_METRES, paceLimit, paceSeries, splits, summary, trimEnds, type RoutePoint } from '@/domain/route';

const METRES_PER_DEGREE = (Math.PI / 180) * 6_371_000;

/** Due north from Bengaluru, a point every 10 m and 3 s: 5:00 per km. */
const straight = (metres: number, alt: (m: number) => number | null = () => 900): RoutePoint[] =>
  Array.from({ length: metres / 10 + 1 }, (_, i) => ({ t: i * 3, lat: 12.97 + (i * 10) / METRES_PER_DEGREE, lon: 77.59, alt: alt(i * 10) }));
const length = (points: RoutePoint[]) => distances(points).at(-1) ?? 0;

describe('distance', () => {
  it('adds up the way between the points', () => {
    expect(length(straight(3000))).toBeCloseTo(3000, 0);
    expect(distances(straight(3000))).toHaveLength(301);
  });
  it('is zero for one point and empty for none', () => {
    expect(distances(straight(0))).toEqual([0]);
    expect(distances([])).toEqual([]);
  });
});

describe('hiding both ends of a shared route', () => {
  it('cuts 200 m along the route from each end', () => {
    expect(HIDDEN_METRES).toBe(200);
    const kept = trimEnds(straight(3000), HIDDEN_METRES);
    expect(length(kept)).toBeCloseTo(2600, 0);
    expect(kept[0]!.t).toBeCloseTo(60, 1);
    expect(kept.at(-1)!.t).toBeCloseTo(840, 1);
  });
  it('keeps no point of the hidden parts', () => {
    const route = SAMPLE_RUN.points;
    const kept = trimEnds(route, HIDDEN_METRES);
    const along = distances(route);
    const total = along.at(-1)!;
    const hidden = new Set(route.filter((_, i) => along[i]! < 200 || along[i]! > total - 200).map((p) => p.t));
    expect(hidden.size).toBeGreaterThan(30);
    expect(kept.filter((p) => hidden.has(p.t))).toEqual([]);
    expect(length(kept)).toBeCloseTo(total - 400, 0);
  });
  it('cuts between two points that are far apart', () => {
    const [a, , , , , , , , , , z] = straight(1000).filter((_, i) => i % 10 === 0);
    const kept = trimEnds([a!, z!], 200);
    expect(kept).toHaveLength(2);
    expect(length(kept)).toBeCloseTo(600, 0);
    expect(kept[0]!.t).toBeCloseTo(60, 1);
  });
  it('leaves nothing of a run that is too short', () => {
    expect(trimEnds(straight(400), 200)).toEqual([]);
    expect(trimEnds(straight(150), 200)).toEqual([]);
    expect(trimEnds(straight(0), 200)).toEqual([]);
    expect(trimEnds([], 200)).toEqual([]);
    expect(length(trimEnds(straight(410), 200))).toBeCloseTo(10, 0);
  });
});

describe('splits', () => {
  it('has a row for every kilometre and one for the rest', () => {
    const rows = splits(straight(2300));
    expect(rows.map((r) => Math.round(r.metres))).toEqual([1000, 1000, 300]);
    for (const row of rows) expect(Math.abs(row.pace - 300)).toBeLessThan(1);
    expect(rows.reduce((n, r) => n + r.seconds, 0)).toBeCloseTo(690, 3);
  });
  it('leaves out a rest that is too short to say anything', () => {
    expect(splits(straight(1040))).toHaveLength(1);
    expect(splits(straight(1060))).toHaveLength(2);
    expect(splits(straight(0))).toEqual([]);
    // The page says that such a run is too short for splits, so there must be none.
    expect(splits(straight(80))).toEqual([]);
    expect(splits(straight(100))).toHaveLength(1);
    expect(splits([])).toEqual([]);
  });
  it('marks the fastest full kilometre, and only when there are two', () => {
    const quick = straight(2300).map((p, i) => ({ ...p, t: i <= 100 ? i * 3 : i <= 200 ? 300 + (i - 100) * 2.5 : 550 + (i - 200) }));
    expect(splits(quick).map((r) => r.fastest)).toEqual([false, true, false]);
    expect(splits(straight(1300)).map((r) => r.fastest)).toEqual([false, false]);
  });
  it('shows how much higher or lower each one ends', () => {
    const [up, down] = splits(straight(2000, (m) => 900 + (m <= 1000 ? m : 2000 - m) / 50));
    expect(up!.climb).toBeGreaterThan(17);
    expect(down!.climb).toBeLessThan(-17);
  });
});

describe('height', () => {
  it('is left out when the phone recorded none', () => {
    const flat = straight(2300, () => null);
    expect(heightSeries(flat)).toEqual([]);
    expect(summary(flat).climb).toBeNull();
    expect(splits(flat).map((r) => r.climb)).toEqual([null, null, null]);
    expect(paceSeries(flat).length).toBeGreaterThan(50);
  });
  it('fills gaps between recorded heights', () => {
    const some = straight(1000, (m) => (m % 100 === 0 ? 900 + m / 100 : null));
    expect(heightSeries(some).every((s) => s.value >= 899 && s.value <= 911)).toBe(true);
    expect(summary(some).climb).toBeGreaterThan(7);
  });
  it('counts a hill and ignores jumping heights', () => {
    expect(summary(straight(2000, (m) => 900 + 20 * Math.sin((m / 2000) * Math.PI))).climb).toBeGreaterThan(18);
    expect(summary(straight(2000, (m) => 900 + 20 * Math.sin((m / 2000) * Math.PI))).climb).toBeLessThan(22);
    expect(summary(straight(2000, (m) => 900 + ((m / 10) % 2 ? 2 : 0))).climb).toBe(0);
  });
});

describe('pace', () => {
  it('is steady for a steady run', () => {
    const series = paceSeries(straight(2000));
    expect(series[0]!.metres).toBe(0);
    expect(series.at(-1)!.metres).toBeCloseTo(2000, 0);
    for (const s of series) expect(Math.abs(s.value - 300)).toBeLessThan(1);
  });
  it('survives a stop and the same point twice', () => {
    const run = straight(2000);
    const stopped = [...run.slice(0, 101), ...[1, 2, 3, 4].map((n) => ({ ...run[100]!, t: 300 + n * 30 })), ...run.slice(101).map((p) => ({ ...p, t: p.t + 120 }))];
    const series = paceSeries(stopped);
    expect(series.every((s) => Number.isFinite(s.value) && s.value > 0)).toBe(true);
    expect(splits(stopped).every((r) => Number.isFinite(r.pace))).toBe(true);
    expect(summary(stopped)).toMatchObject({ seconds: 720 });
  });
  it('has nothing to say about a run without distance', () => {
    const still = [0, 60, 120].map((t) => ({ t, lat: 12.97, lon: 77.59, alt: 900 }));
    expect(paceSeries(still)).toEqual([]);
    expect(splits(still)).toEqual([]);
    expect(summary(still)).toEqual({ metres: 0, seconds: 120, pace: null, climb: 0 });
    expect(summary([])).toEqual({ metres: 0, seconds: 0, pace: null, climb: null });
  });
});

describe('the scale beside a chart', () => {
  it('has round steps around all values', () => {
    expect(axis([318, 366], [5, 10, 15, 30, 60])).toEqual([315, 330, 345, 360, 375]);
    expect(axis([898.2, 921.7], [5, 10, 20, 50])).toEqual([890, 900, 910, 920, 930]);
  });
  it('still has height when every value is the same', () => {
    expect(axis([900, 900], [5, 10])).toEqual([900, 905]);
  });
  it('never has more than six lines, however far the values are apart', () => {
    expect(axis([0, 4000], [5, 10]).length).toBeLessThanOrEqual(6);
    expect(axis([0, 4000], [5, 10]).at(-1)).toBeGreaterThanOrEqual(4000);
  });
});

describe('fitting a route on the map', () => {
  it('keeps the whole route inside the padding', () => {
    const view = fitRoute(SAMPLE_RUN.points, 340, 260, 24);
    const xs = view.line.map(([x]) => x), ys = view.line.map(([, y]) => y);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(23.9);
    expect(Math.max(...xs)).toBeLessThanOrEqual(316.1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(23.9);
    expect(Math.max(...ys)).toBeLessThanOrEqual(236.1);
    // One side fills the space.
    expect(Math.max((Math.max(...xs) - Math.min(...xs)) / 292, (Math.max(...ys) - Math.min(...ys)) / 212)).toBeCloseTo(1, 1);
  });
  it('uses the same projection as the street map', () => {
    const view = fitRoute(SAMPLE_RUN.points, 340, 260, 24);
    const { lat, lon } = SAMPLE_RUN.points[0]!;
    const world = 512 * 2 ** view.zoom;
    const y = (at: number) => (0.5 - Math.log(Math.tan(Math.PI / 4 + (at * Math.PI) / 360)) / (2 * Math.PI)) * world;
    expect(view.line[0]![0]).toBeCloseTo(170 + ((lon - view.lon) / 360) * world, 3);
    expect(view.line[0]![1]).toBeCloseTo(130 + y(lat) - y(view.lat), 3);
  });
  it('shows a single point in the middle, not infinitely close', () => {
    const view = fitRoute(straight(0), 340, 260, 24);
    expect(view.zoom).toBe(17);
    expect(view.line).toEqual([[170, 130]]);
  });
  it('has no line without points', () => {
    expect(fitRoute([], 340, 260, 24).line).toEqual([]);
    expect(linePath([])).toBe('');
  });
  it('draws a long run without thousands of invisible steps', () => {
    const path = linePath(Array.from({ length: 5000 }, (_, i): [number, number] => [i / 100, 10]));
    expect(path.startsWith('M0 10L')).toBe(true);
    expect(path.split('L').length).toBeLessThan(60);
    expect(path.endsWith('L50 10')).toBe(true);
  });
});

describe('a title in a picture', () => {
  it('is large and on one line when it is short', () => {
    expect(fitTitle('Morning run', 920)).toEqual({ size: 76, lines: ['Morning run'] });
  });
  it('breaks between words, and gets smaller before it gets long', () => {
    const { size, lines } = fitTitle('Slow recovery run around the lake with everyone from work', 920);
    expect(size).toBeLessThan(76);
    expect(lines.join(' ')).toBe('Slow recovery run around the lake with everyone from work');
    expect(lines.length).toBeLessThanOrEqual(3);
  });
  it('breaks a word that is wider than the picture', () => {
    const { lines } = fitTitle('W'.repeat(60), 920);
    expect(lines.join('')).toBe('W'.repeat(60));
    expect(lines.length).toBeLessThanOrEqual(4);
  });
});

describe('the sample run', () => {
  it('is 5.2 km in 29:48', () => {
    const { metres, seconds, climb } = summary(SAMPLE_RUN.points);
    expect(Math.abs(metres - 5200)).toBeLessThan(5);
    expect(Math.abs(seconds - 1788)).toBeLessThan(5);
    expect(climb).toBeGreaterThan(10);
    expect(splits(SAMPLE_RUN.points)).toHaveLength(6);
  });
  it('passes its hidden ends only once, so a shared picture visibly leaves them out', () => {
    const { points } = SAMPLE_RUN;
    const kept = trimEnds(points, HIDDEN_METRES);
    for (const end of [points[0]!, points.at(-1)!]) {
      expect(Math.min(...kept.map((p) => distances([end, p])[1]!))).toBeGreaterThan(80);
    }
  });
  it('looks like a recording: in order and without holes', () => {
    const gaps = SAMPLE_RUN.points.slice(1).map((p, i) => p.t - SAMPLE_RUN.points[i]!.t);
    expect(Math.min(...gaps)).toBeGreaterThan(0);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(5);
  });
});

describe('the scale of the pace chart', () => {
  const slowest = (points: RoutePoint[]) => Math.max(...paceSeries(points).map((p) => p.value));
  /** The sample with a stop of so many seconds halfway, with or without points recorded while standing. */
  const withStop = (seconds: number, recorded: boolean) => {
    const { points } = SAMPLE_RUN, half = Math.floor(points.length / 2), at = points[half]!;
    const standing = recorded ? Array.from({ length: seconds }, (_, i) => ({ ...at, t: at.t + i + 1 })) : [];
    return [...points.slice(0, half + 1), ...standing, ...points.slice(half + 1).map((p) => ({ ...p, t: p.t + seconds }))];
  };
  const usual = slowest(SAMPLE_RUN.points);

  it('shows all of a run without stops', () => {
    expect(paceLimit(SAMPLE_RUN.points)).toBeCloseTo(usual, 5);
  });
  it.each([[45, true], [45, false], [300, true], [1800, true]])('stays the same with a stop of %i seconds (points while standing: %s)', (seconds, recorded) => {
    const points = withStop(seconds, recorded);
    expect(slowest(points)).toBeGreaterThan(usual * 1.4);
    expect(paceLimit(points)).toBeGreaterThan(usual * 0.95);
    expect(paceLimit(points)).toBeLessThan(usual * 1.05);
  });
  it('keeps a slow warm-up and walking on the chart', () => {
    const walking = straight(3000).map((p, i) => ({ ...p, t: i <= 60 ? i * 8 : 480 + (i - 60) * 3 }));
    expect(paceLimit(walking)).toBeCloseTo(800, 0);
  });
  it('still shows half of a run that is mostly standing', () => {
    const crawl = straight(1000).map((p) => ({ ...p, t: p.t * 10 }));
    expect(paceLimit(crawl)).toBeCloseTo(3000, 0);
  });
});
