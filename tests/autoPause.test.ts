/** Auto-pause, walks and rides, and a whole 5 km run the way a phone would measure it. */
import { countedSeconds, distance, extend, isAway, isResting, linesOf, newTrace, speedNow, splitsOf, summarise, type Fix, type Kind, type Leg, type LegFix } from '@/domain/track';
import { sayKilometre } from '@/domain/voice';

import { gps, leg, SPEED, stay } from './support/positions';

const START = Date.parse('2026-03-04T06:00:00Z');
const on = (fixes: Fix[], at = 0): LegFix[] => fixes.map((f) => ({ ...f, leg: at }));
const legs = (...parts: [from: number, to: number | null][]): Leg[] => parts.map(([started_at, ended_at]) => ({ started_at, ended_at }));
const end = (fixes: Fix[]) => fixes.at(-1)!.at;
/** The parts of an outing, one after the other. */
function way(...parts: ((start: number) => Fix[])[]): Fix[] {
  return parts.reduce<Fix[]>((all, part) => [...all, ...part(all.length ? end(all) : START)], []);
}
const run = (from: number, to: number, speed = SPEED, measure?: ReturnType<typeof gps>) => (start: number) => leg({ start, from, to, speed, ...(measure && { measure }) });
const stand = (at: number, seconds: number, measure?: ReturnType<typeof gps>) => (start: number) => stay({ start, at, seconds, ...(measure && { measure }) });

describe('auto-pause', () => {
  const light = way(run(0, 600), stand(600, 60), run(600, 1200));

  it('stops the clock at a red light and starts it again by itself', () => {
    const open = legs([START, null]);
    const waiting = light.filter((f) => f.at <= START + (600 / SPEED + 40) * 1000);
    const paused = extend(newTrace('run', true), on(waiting));
    expect(isResting(paused, open)).toBe(true);
    expect(isAway(paused)).toBe(false);
    expect(speedNow(paused, open, end(waiting))).toBe(0);
    // The ten seconds it takes to notice are given back.
    expect(Math.abs(countedSeconds(paused, open, end(waiting)) - 600 / SPEED)).toBeLessThan(4);

    const trace = extend(newTrace('run', true), on(light));
    expect(isResting(trace, open)).toBe(false);
    expect(Math.abs(countedSeconds(trace, open, end(light)) - 1200 / SPEED)).toBeLessThan(5);
    expect(trace.metres).toBeGreaterThan(1180);
    expect(trace.metres).toBeLessThan(1210);
    expect(speedNow(trace, open, end(light))).toBeCloseTo(SPEED, 0);
  });

  it('counts the waiting time when it is switched off', () => {
    const trace = extend(newTrace('run'), on(light));
    expect(countedSeconds(trace, legs([START, null]), end(light))).toBeCloseTo((end(light) - START) / 1000, 0);
  });

  it('gives the same result in pieces as all at once', () => {
    const fixes = on(way(run(0, 700, SPEED, gps(3)), stand(700, 45, gps(4)), run(700, 1500, SPEED, gps(5))));
    let trace = newTrace('run', true);
    for (let i = 0; i < fixes.length; i += 7) trace = extend(trace, fixes.slice(i, i + 7));
    expect(trace).toEqual(extend(newTrace('run', true), fixes));
  });

  it.each<[Kind, number]>([['run', 1.9], ['walk', 1.1], ['ride', 2.5], ['skate', 2]])('does not stop a slow %s', (kind, speed) => {
    const fixes = on(way(run(0, 500, speed, gps(9))));
    const trace = extend(newTrace(kind, true), fixes);
    expect(Math.abs(countedSeconds(trace, legs([START, null]), end(fixes)) - 500 / speed)).toBeLessThan(2);
  });

  it.each<[Kind, number]>([['run', 0.9], ['ride', 0.9], ['walk', 0.7]])('does not take a very slow %s for standing still', (kind, speed) => {
    for (let seed = 1; seed <= 10; seed++) {
      const fixes = way(run(0, 600, speed, gps(seed)));
      const trace = extend(newTrace(kind, true), on(fixes));
      expect(countedSeconds(trace, legs([START, null]), end(fixes)) / (600 / speed)).toBeGreaterThan(0.75);
      expect(Math.abs(trace.metres / 600 - 1)).toBeLessThan(0.06);
    }
  });

  it.each<[Kind, number, number, number]>([['walk', 1.4, 360, 150], ['run', SPEED, 600, 200]])('goes on after a %s through a building with another way out', (kind, speed, silent, further) => {
    const fixes = way(run(0, 600, speed), stand(600, 15), (start) => leg({ start: start + silent * 1000, from: 600 + further, to: 1600, speed }));
    const trace = extend(newTrace(kind, true), on(fixes));
    const outside = 1600 - further;
    expect(isAway(trace)).toBe(false);
    expect(Math.abs(trace.metres / outside - 1)).toBeLessThan(0.03);
    expect(Math.abs(countedSeconds(trace, legs([START, null]), end(fixes)) - outside / speed)).toBeLessThan(10);
    // Nobody knows the way inside, so the map doesn't draw one.
    expect(linesOf(trace)).toHaveLength(2);
  });

  it('is not woken up by GPS shaking, and the shaking adds no distance', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const fixes = way(run(0, 300, SPEED, gps(seed)), stand(300, 120, gps(seed + 100)), run(300, 600, SPEED, gps(seed + 200)));
      const trace = extend(newTrace('run', true), on(fixes));
      expect(Math.abs(trace.metres / 600 - 1)).toBeLessThan(0.08);
      expect(Math.abs(countedSeconds(trace, legs([START, null]), end(fixes)) - 600 / SPEED)).toBeLessThan(45);
    }
  });

  it('counts neither the stop nor the drive when someone gets into a car', () => {
    const fixes = way(run(0, 800), stand(800, 60), run(800, 4400, 15), stand(4400, 60));
    const trace = extend(newTrace('run', true), on(fixes));
    expect(trace.metres).toBeLessThan(900);
    expect(countedSeconds(trace, legs([START, null]), end(fixes))).toBeLessThan(800 / SPEED + 40);
    expect(countedSeconds(trace, legs([START, null]), end(fixes))).toBeGreaterThan(800 / SPEED - 5);
  });

  it('does not call a stop in a shop a lost signal', () => {
    // Waits at the door, five minutes inside without GPS, and out again through the same door.
    const fixes = way(run(0, 600), stand(600, 15), (start) => stay({ start: start + 300_000, at: 600, seconds: 5 }), run(600, 1200));
    const summary = summarise(extend(newTrace('run', true), on(fixes)), legs([START, end(fixes)]), end(fixes));
    expect(summary.lost_seconds).toBe(0);
    expect(Math.abs(summary.seconds - 1200 / SPEED)).toBeLessThan(6);
  });

  it('keeps counting when the signal goes while you are moving', () => {
    // A loop through a tunnel that comes out where it went in. Nobody saw a stop.
    const fixes = way(run(0, 600), (start) => leg({ start: start + 300_000, from: 600, to: 1200 }));
    const summary = summarise(extend(newTrace('run', true), on(fixes)), legs([START, end(fixes)]), end(fixes));
    expect(summary.lost_seconds).toBeGreaterThanOrEqual(300);
    expect(Math.abs(summary.seconds - 1200 / SPEED - 300)).toBeLessThan(4);
  });

  it.each([true, false])('ignores a wild jump after a long wait, auto-pause %s', (autoPause) => {
    const wait = stand(300, 120)(end(run(0, 300)(START)));
    wait[90] = { ...wait[90]!, latitude: wait[90]!.latitude + 500 / 111_195 };
    const fixes = [...run(0, 300)(START), ...wait, ...run(300, 600)(end(wait))];
    const trace = extend(newTrace('run', autoPause), on(fixes));
    expect(trace.metres).toBeLessThan(610);
    expect(trace.signal[0]!.breaks).toEqual([]);
  });
});

describe('walks and rides', () => {
  it('measures both, and leaves out what is too fast for them', () => {
    const walk = on(way(run(0, 900, 1.4)));
    expect(extend(newTrace('walk', true), walk).metres).toBeGreaterThan(880);
    const ride = on(way(run(0, 5000, 9)));
    expect(extend(newTrace('ride', true), ride).metres).toBeGreaterThan(4800);
    // The bus home is not part of the walk. A fast descent is part of the ride.
    expect(extend(newTrace('walk', true), on(way(run(0, 600, 1.4), run(600, 3600, 8)))).metres).toBeLessThan(750);
    expect(extend(newTrace('ride', true), on(way(run(0, 1000, 7), run(1000, 3000, 16)))).metres).toBeGreaterThan(2850);
    expect(isAway(extend(newTrace('ride', true), on(way(run(0, 1000, 7), run(1000, 4000, 25)))))).toBe(true);
  });
});

describe('the voice', () => {
  it('says the time and the pace of the last kilometre', () => {
    expect(sayKilometre('run', [345])).toBe('1 kilometre. Time, 5 minutes 45 seconds. Last kilometre, 5 minutes 45 seconds.');
    expect(sayKilometre('walk', [660, 721])).toBe('2 kilometres. Time, 23 minutes 1 second. Last kilometre, 12 minutes 1 second.');
    expect(sayKilometre('ride', [180, 144])).toBe('2 kilometres. Time, 5 minutes 24 seconds. Last kilometre, 25 kilometres an hour.');
    expect(sayKilometre('run', Array.from({ length: 11 }, () => 360))).toContain('Time, 1 hour 6 minutes.');
  });
});

it('saves a 5 km run with a red light, a pause and a restart as 5 km', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const measure = gps(seed);
    const first = way(run(0, 1200, SPEED, measure), stand(1200, 40, measure), run(1200, 2000, SPEED, measure));
    const again = end(first) + 90_000;
    // The app is closed after 3.5 km and opened again 40 seconds later, 116 metres further on.
    const second = leg({ start: again, from: 2000, to: 3500, measure });
    const third = leg({ start: end(second) + 40_000, from: 3500 + 40 * SPEED, to: 5000, measure });
    const done = legs([START, end(first)], [again, end(third)]);
    const { metres, seconds, splits } = summarise(extend(newTrace('run', true), [...on(first), ...on([...second, ...third], 1)]), done, end(third));
    expect(metres).toBeGreaterThanOrEqual(4950);
    expect(metres).toBeLessThanOrEqual(5050);
    expect(Math.abs(seconds - 5000 / SPEED)).toBeLessThan(15);
    expect([4, 5]).toContain(splits.length);
  }
});

it('knows its own sample', () => {
  const path = leg({ start: START });
  expect(path.slice(1).reduce((n, p, i) => n + distance(path[i]!, p), 0)).toBeCloseTo(5000, -1);
  expect(splitsOf(extend(newTrace('run', true), on(path)), legs([START, null]))[0]).toBeGreaterThan(330);
});
