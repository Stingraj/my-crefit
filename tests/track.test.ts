import { activeSeconds, countedSeconds, distance, extend, fastest, hasSignal, isAway, legAt, newTrace, routeOf, shapeOf, speedNow, splitsOf, summarise, topSpeed, type Fix, type Leg, type LegFix } from '@/domain/track';

const START = Date.parse('2026-03-04T06:00:00Z');
const HOME = { latitude: 17.385, longitude: 78.4867 }; // Hyderabad
const METRE = 1 / 111_194.93; // degrees of latitude

/** Someone moving north at a steady speed, one position a second. */
function steady(seconds: number, speed: number, more: Partial<Fix> = {}, from = 0, startAt = START): LegFix[] {
  return Array.from({ length: seconds + 1 }, (_, i) => ({
    leg: 0, at: startAt + i * 1000, latitude: HOME.latitude + (from + i * speed) * METRE, longitude: HOME.longitude, accuracy: 5, altitude: null, altitude_accuracy: null, speed, ...more,
  }));
}
const open: Leg[] = [{ started_at: START, ended_at: null }];
const closed = (seconds: number): Leg[] => [{ started_at: START, ended_at: START + seconds * 1000 }];
/** The same made-up noise every time. */
function noise(seed: number) { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 1073741824 - 1; }; }

describe('distance', () => {
  it('knows how long a known stretch is', () => {
    expect(distance(HOME, { ...HOME, latitude: HOME.latitude + 0.01 })).toBeCloseTo(1111.95, 0);
    // Charminar to Golconda Fort, about 8.9 km in a straight line.
    expect(distance({ latitude: 17.3616, longitude: 78.4747 }, { latitude: 17.3833, longitude: 78.4011 })).toBeGreaterThan(8000);
  });

  it('adds up a steady run', () => {
    const { metres } = extend(newTrace('run'), steady(1000, 3));
    expect(metres).toBeGreaterThan(2990);
    expect(metres).toBeLessThanOrEqual(3001);
  });

  it('gives the same result in pieces as all at once', () => {
    const fixes = steady(600, 2.7);
    let trace = newTrace('run');
    for (let i = 0; i < fixes.length; i += 7) trace = extend(trace, fixes.slice(i, i + 7));
    expect(trace).toEqual(extend(newTrace('run'), fixes));
    expect(extend(trace, fixes.slice(-20)).metres).toBe(trace.metres); // Delivered twice, counted once.
  });

  it('stays within three percent when positions drift like real ones', () => {
    const next = noise(7);
    let dx = 0, dy = 0;
    const fixes = steady(1800, 2.8).map((f) => {
      dx = dx * 0.97 + next() * 0.6; dy = dy * 0.97 + next() * 0.6;
      return { ...f, latitude: f.latitude + dy * METRE, longitude: f.longitude + dx * METRE, accuracy: 8 };
    });
    expect(Math.abs(extend(newTrace('run'), fixes).metres / 5040 - 1)).toBeLessThan(0.03);
  });

  it('does not grow while someone waits at a crossing', () => {
    const next = noise(3);
    const wait = Array.from({ length: 180 }, (_, i): LegFix => ({ leg: 0, at: START + i * 1000, latitude: HOME.latitude + next() * 4 * METRE, longitude: HOME.longitude + next() * 4 * METRE, accuracy: 10, altitude: null, altitude_accuracy: null, speed: 0.1 }));
    expect(extend(newTrace('run'), wait).metres).toBe(0);
  });

  it('ignores inaccurate positions and impossible jumps', () => {
    const fixes = steady(120, 3);
    fixes[40] = { ...fixes[40]!, latitude: fixes[40]!.latitude + 400 * METRE };
    fixes[60] = { ...fixes[60]!, latitude: fixes[60]!.latitude + 60 * METRE, accuracy: 80 };
    const { metres } = extend(newTrace('run'), fixes);
    expect(metres).toBeGreaterThan(350);
    expect(metres).toBeLessThanOrEqual(361);
    expect(extend(newTrace('run'), steady(60, 3, { accuracy: 90 })).points).toEqual([]);
  });

  it('allows skating speeds that would be impossible on foot', () => {
    expect(extend(newTrace('skate'), steady(60, 13)).metres).toBeGreaterThan(750);
    expect(extend(newTrace('run'), steady(60, 16)).metres).toBeLessThan(200);
  });
});

describe('a ride in between', () => {
  /** Puts stretches of [seconds, metres per second] behind each other. A null speed means that GPS is gone. */
  const journey = (parts: [seconds: number, speed: number, gone?: boolean][], more: Partial<Fix> = {}) => {
    const fixes: LegFix[] = [];
    let y = 0, t = 0;
    for (const [seconds, speed, gone] of parts) for (let i = 0; i < seconds; i++) {
      y += speed; t++;
      if (!gone) fixes.push({ ...steady(0, speed)[0]!, at: START + t * 1000, latitude: HOME.latitude + y * METRE, ...more });
    }
    return { fixes, seconds: t };
  };
  const save = (parts: [number, number, boolean?][], more: Partial<Fix> = {}, kind: 'run' | 'skate' = 'run') => {
    const { fixes, seconds } = journey(parts, more);
    const trace = extend(newTrace(kind), fixes);
    return { trace, summary: summarise(trace, closed(seconds), 0), legs: closed(seconds) };
  };

  it.each([
    ['a car on a main road', [[1000, 3], [600, 16.7], [600, 0]]],
    ['a metro, then a long time at home', [[1000, 3], [900, 22], [2400, 0]]],
    ['city traffic', [[1000, 3], [1200, 8.3], [600, 0]]],
    ['a drive without any signal', [[1000, 3], [480, 8.4, true], [300, 0]]],
  ] as [string, [number, number, boolean?][]][])('does not count %s', (_, parts) => {
    for (const speed of [undefined, null]) { // Some phones don’t tell the speed.
      const { trace, summary } = save(parts, speed === null ? { speed: null } : {});
      expect(trace.metres).toBeGreaterThan(2900);
      expect(trace.metres).toBeLessThan(3090);
      expect(summary.efforts['1000']).toBeGreaterThan(325);
      expect(summary.seconds).toBeLessThan(1000 + (parts[2]![0] as number) + 60);
      expect(summary.lost_seconds).toBeGreaterThan(400);
    }
  });

  it('goes on after the ride, in a new line, and leaves the ride out of the kilometre times', () => {
    const { trace, summary, legs } = save([[500, 3], [300, 15], [30, 0], [500, 3]]);
    expect(trace.metres).toBeGreaterThan(2900);
    expect(trace.metres).toBeLessThan(3030);
    expect(summary.splits[1]).toBeLessThan(400);
    const route = routeOf(trace, legs);
    expect(route).toHaveLength(2);
    expect(route[1]![0]![2]).toBeLessThan(560); // Seconds of running, not of riding.
  });

  it('says that you are too fast while it happens, and that GPS still works', () => {
    const { trace } = save([[300, 3], [60, 15]]);
    expect(isAway(trace)).toBe(true);
    expect(hasSignal(trace, open, START + 361_000)).toBe(true);
    expect(speedNow(trace, open, START + 361_000)).toBeNull();
    expect(countedSeconds(trace, open, START + 400_000)).toBeLessThan(305);
    expect(isAway(save([[300, 3], [60, 15], [60, 1]]).trace)).toBe(false);
  });

  it('keeps fast running, a short signal loss and a slow stretch without signal', () => {
    expect(save([[300, 3], [130, 6.4], [300, 3]]).trace.metres).toBeGreaterThan(2550);
    expect(save([[300, 3], [50, 3, true], [300, 3]]).trace.metres).toBeGreaterThan(1890);
    expect(save([[300, 3], [240, 3, true], [300, 3]]).trace.metres).toBeGreaterThan(2460);
    expect(save([[60, 6], [40, 13], [60, 6]], {}, 'skate').trace.metres).toBeGreaterThan(1150);
  });

  it('gives the same result in pieces as all at once', () => {
    const { fixes } = journey([[300, 3], [200, 9], [60, 0], [200, 3], [90, 20], [200, 2]]);
    let trace = newTrace('run');
    for (const fix of fixes) trace = extend(trace, [fix]);
    expect(trace).toEqual(extend(newTrace('run'), fixes));
  });

  it('closes a ride that was still going on at a pause', () => {
    const legs: Leg[] = [{ started_at: START, ended_at: START + 400_000 }, { started_at: START + 900_000, ended_at: START + 1_200_000 }];
    const fixes = [...journey([[300, 3], [100, 15]]).fixes, ...steady(300, 3, { leg: 1 } as Partial<LegFix>, 9000, START + 900_000)];
    const trace = extend(newTrace('run'), fixes);
    expect(isAway(trace)).toBe(false);
    expect(summarise(trace, legs, 0).seconds).toBeGreaterThan(595);
    expect(summarise(trace, legs, 0).seconds).toBeLessThan(605);
    expect(trace.metres).toBeLessThan(1810);
  });
});

describe('pauses', () => {
  const legs: Leg[] = [{ started_at: START, ended_at: START + 300_000 }, { started_at: START + 600_000, ended_at: START + 900_000 }];
  // 300 s at 3 m/s, a pause in which the runner walks 500 m, then 300 s at 3 m/s.
  const fixes = [...steady(300, 3), ...steady(300, 3, { leg: 1 } as Partial<LegFix>, 1400, START + 600_000)];
  const trace = extend(newTrace('run'), fixes);

  it('leaves out the time and the way between pausing and resuming', () => {
    expect(activeSeconds(legs, 0)).toBe(600);
    expect(trace.metres).toBeGreaterThan(1785);
    expect(trace.metres).toBeLessThanOrEqual(1800);
    expect(summarise(trace, legs, 0)).toMatchObject({ seconds: 600, lost_seconds: 0 });
    expect(routeOf(trace, legs)).toHaveLength(2);
    expect(routeOf(trace, legs)[1]![0]![2]).toBe(300);
  });

  it('counts a kilometre without the pause, but not as a record', () => {
    expect(splitsOf(trace, legs)).toHaveLength(1);
    expect(splitsOf(trace, legs)[0]).toBeGreaterThan(330);
    expect(splitsOf(trace, legs)[0]).toBeLessThan(340);
    expect(fastest(trace, 1000)).toBeGreaterThan(630); // The rest is part of it.
  });

  it('is not confused by a position that arrives after resuming', () => {
    const late = { ...steady(1, 3, {}, 900, START + 300_000)[1]!, leg: 0 };
    expect(extend(trace, [late]).metres).toBe(trace.metres);
  });

  it('knows which stretch a late position belongs to', () => {
    expect(legAt(legs, START + 10)).toBe(0);
    expect(legAt(legs, START + 400_000)).toBe(-1);
    expect(legAt(legs, START - 5000)).toBe(-1);
    expect(legAt(open, START + 9e9)).toBe(0);
  });
});

describe('pace and speed', () => {
  it('shows the pace of the last seconds, not the average', () => {
    const fixes = [...steady(120, 2), ...steady(60, 4, {}, 240, START + 120_000).slice(1)];
    const trace = extend(newTrace('run'), fixes);
    expect(speedNow(trace, open, START + 180_000)).toBeCloseTo(4, 0);
  });
  it('says nothing instead of guessing', () => {
    const trace = extend(newTrace('run'), steady(60, 3));
    expect(speedNow(extend(newTrace('run'), steady(4, 3)), open, START + 4000)).toBeNull(); // Too early.
    expect(speedNow(trace, open, START + 90_000)).toBeNull(); // Signal lost.
    expect(hasSignal(trace, open, START + 90_000)).toBe(false);
    expect(speedNow(trace, closed(60), START + 60_000)).toBeNull(); // Paused.
  });
  it('falls to zero when someone stops', () => {
    const stop = steady(40, 0, { speed: 0 }, 180, START + 60_000).slice(1);
    expect(speedNow(extend(newTrace('run'), [...steady(60, 3), ...stop]), open, START + 100_000)).toBe(0);
  });
  it('takes the top speed from a stretch, not from one reading', () => {
    const fixes = [...steady(30, 4), ...steady(10, 9, {}, 120, START + 30_000).slice(1), ...steady(30, 4, {}, 210, START + 40_000).slice(1)];
    expect(topSpeed(extend(newTrace('skate'), fixes))).toBeCloseTo(9, 0);
    expect(topSpeed(newTrace('skate'))).toBeNull();
  });
});

describe('summary', () => {
  it('finds the splits and the fastest kilometre inside a run', () => {
    // 2 km at 5:33 per km, then 1.2 km at 4:10 per km.
    const fixes = [...steady(667, 3), ...steady(300, 4, {}, 2001, START + 667_000).slice(1)];
    const summary = summarise(extend(newTrace('run'), fixes), closed(967), 0);
    expect(summary.splits).toHaveLength(3);
    expect(summary.splits[0]).toBeGreaterThanOrEqual(333);
    expect(summary.splits[0]).toBeLessThan(336);
    expect(summary.efforts['1000']).toBeGreaterThanOrEqual(250);
    expect(summary.efforts['1000']).toBeLessThan(253);
    expect(summary.efforts['5000']).toBeUndefined();
  });

  it('reports how long the signal was gone and joins the gap with a straight line', () => {
    const fixes = steady(300, 3).filter((_, i) => i < 100 || i >= 160);
    const summary = summarise(extend(newTrace('run'), fixes), closed(330), 0);
    expect(summary.lost_seconds).toBe(61 + 30);
    expect(summary.metres).toBeGreaterThan(890);
    expect(summarise(newTrace('run'), closed(60), 0)).toEqual({ metres: 0, seconds: 60, climb: null, top_speed: null, splits: [], efforts: {}, lost_seconds: 60 });
  });

  it('only gives a climb when the phone measured heights', () => {
    const hill = steady(600, 3).map((f, i) => ({ ...f, altitude: 500 + (i < 300 ? i * 0.1 : 60 - i * 0.1), altitude_accuracy: 4 }));
    const climb = summarise(extend(newTrace('run'), hill), closed(600), 0).climb!;
    expect(climb).toBeGreaterThan(24);
    expect(climb).toBeLessThan(32);
    expect(summarise(extend(newTrace('run'), steady(600, 3)), closed(600), 0).climb).toBeNull();
    expect(summarise(extend(newTrace('run'), steady(600, 3, { altitude: 500, altitude_accuracy: 40 })), closed(600), 0).climb).toBeNull();
    // Android says 0 metres, accurate to 0 metres, when it doesn’t know. That is not the sea.
    const holes = steady(600, 3).map((f, i) => (i % 200 < 12 ? { ...f, altitude: 0, altitude_accuracy: 0 } : { ...f, altitude: 542, altitude_accuracy: 4 }));
    expect(summarise(extend(newTrace('run'), holes), closed(600), 0).climb).toBe(0);
  });

  it('does not count height gained during a pause or from an invalid position', () => {
    const legs: Leg[] = [{ started_at: START, ended_at: START + 300_000 }, { started_at: START + 600_000, ended_at: START + 900_000 }];
    const flat = (altitude: number, leg: number, from: number) => steady(300, 3, { altitude, altitude_accuracy: 4, leg } as Partial<LegFix>, 0, START + from);
    expect(summarise(extend(newTrace('run'), [...flat(500, 0, 0), ...flat(560, 1, 600_000)]), legs, 0).climb).toBe(0);
    const bad = steady(300, 3);
    bad[100] = { ...bad[100]!, latitude: bad[100]!.latitude + 20 * METRE, accuracy: -1 }; // How an iPhone marks a position it doesn’t trust.
    expect(extend(newTrace('run'), bad).metres).toBeLessThanOrEqual(901);
  });

  it('draws a small shape without giving away the place', () => {
    const trace = extend(newTrace('run'), steady(600, 3));
    const shape = shapeOf(routeOf(trace, closed(600)));
    expect(shape).toBe('M50 94L50 6');
    expect(shapeOf([])).toBe('');
  });
});
