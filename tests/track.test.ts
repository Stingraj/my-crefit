import { distanceText, metresBetween, metresOf, paceText, replay, sayKilometre, speedText, timeOf, type Position, type Press, type Sport, type TrackEvent } from '@/domain/track';

import { gps, leg, METRES, SPEED, stay } from './support/sampleRun';

const T0 = Date.parse('2026-03-04T06:30:00Z');
const press = (kind: Press['press'], at: number): Press => ({ press: kind, at });
const end = (events: TrackEvent[]) => events.at(-1)!.at;
const total = (sport: Sport, events: TrackEvent[], autoPause = true) => replay(sport, autoPause, events);
/** A position `metres` north of another one. */
const north = (from: Position, metres: number, at: number, accuracy = 4): Position => ({ ...from, at, accuracy, latitude: from.latitude + metres / 111195 });

describe('the sample run', () => {
  it('is really 5 km long', () => {
    const points = leg({ start: T0, every: 500 });
    const length = points.slice(1).reduce((sum, p, i) => sum + metresBetween(points[i]!, p), 0);
    expect(length).toBeGreaterThan(METRES - 10);
    expect(length).toBeLessThan(METRES + 1);
  });
});

describe('distance', () => {
  it.each([1, 7, 21, 99, 1234])('measures 5 km with shaky GPS to within one per cent (seed %i)', (seed) => {
    const run = leg({ start: T0, measure: gps(seed) });
    const t = total('run', [press('start', T0), ...run, press('pause', end(run)), press('finish', end(run) + 4000)]);
    expect(metresOf(t)).toBeGreaterThan(4950);
    expect(metresOf(t)).toBeLessThan(5050);
    expect(t.movingMs / 1000).toBeCloseTo(METRES / SPEED, -1);
    expect(t.lostMs).toBe(0);
    expect(t.kilometres.length).toBeGreaterThanOrEqual(4);
  });

  it('does not cut street corners', () => {
    // A right-angle corner every 80 metres.
    const first = { ...leg({ start: T0, to: 10 })[0]!, at: T0 };
    let [x, y] = [0, 0];
    const blocks = Array.from({ length: 1500 }, (_, i): Position => {
      if (Math.floor(i / 25) % 2) y += 3.2; else x += 3.2;
      return { ...first, at: T0 + (i + 1) * 1000, latitude: first.latitude + y / 111195, longitude: first.longitude + x / (111195 * Math.cos((first.latitude * Math.PI) / 180)) };
    });
    expect(metresOf(total('run', [press('start', T0), ...blocks])) / (1499 * 3.2)).toBeCloseTo(1, 2);
  });

  it('ignores weak positions and impossible jumps', () => {
    const run = leg({ start: T0, to: 300 });
    const clean = metresOf(total('run', [press('start', T0), ...run]));
    const bad = run.flatMap((p, i) => (i === 40 ? [p, north(p, 700, p.at + 300)] : i === 60 ? [p, north(p, 30, p.at + 300, 41)] : [p]));
    expect(metresOf(total('run', [press('start', T0), ...bad]))).toBeCloseTo(clean, 3);
  });

  it('goes on from a new place when GPS really moved, without counting the jump', () => {
    const run = leg({ start: T0, to: 600 });
    const wrong = run.map((p, i) => (i < 5 ? north(p, 2000, p.at) : p)); // The first positions are from an old place.
    const metres = metresOf(total('run', [press('start', T0), ...wrong]));
    expect(metres).toBeGreaterThan(560);
    expect(metres).toBeLessThan(600);
  });

  it('does not grow while GPS shakes on one spot', () => {
    const wait = stay({ start: T0, at: 100, seconds: 600, measure: gps(3) });
    expect(metresOf(total('skate', [press('start', T0), ...wait], false))).toBeLessThan(60);
    expect(metresOf(total('run', [press('start', T0), ...wait]))).toBeLessThan(25);
  });

  it('counts a fast ride, but not a car during a run', () => {
    const ride = leg({ start: T0, speed: 14 });
    expect(metresOf(total('ride', [press('start', T0), ...ride]))).toBeGreaterThan(4900);
    expect(metresOf(total('run', [press('start', T0), ...ride]))).toBe(0);
  });

  it('ignores repeated positions and ones from before the start', () => {
    const run = leg({ start: T0, to: 500 });
    const clean = total('run', [press('start', T0), ...run]);
    const old = north(run[0]!, 900, T0 - 60_000);
    expect(total('run', [old, press('start', T0), ...run, ...run])).toEqual(clean);
  });
});

describe('pauses', () => {
  it('counts nothing between pause and resume', () => {
    const first = leg({ start: T0, to: 1000 });
    const pausedAt = end(first);
    const walk = stay({ start: pausedAt, at: 1000, seconds: 120, radius: 40 });
    const again = pausedAt + 120_000;
    const second = leg({ start: again, from: 1000, to: 2000 });
    const t = total('run', [press('start', T0), ...first, press('pause', pausedAt), ...walk, press('resume', again), ...second, press('pause', end(second))]);
    expect(metresOf(t)).toBeGreaterThan(1980);
    expect(metresOf(t)).toBeLessThan(2005);
    expect(t.movingMs / 1000).toBeCloseTo(2000 / SPEED, 0);
    expect(t.state).toBe('paused');
  });

  it('pauses by itself at a red light and takes the waiting time back', () => {
    const first = leg({ start: T0, to: 500 });
    const wait = stay({ start: end(first), at: 500, seconds: 60 });
    const second = leg({ start: end(wait), from: 500, to: 1000 });
    const waiting = total('run', [press('start', T0), ...first, ...wait]);
    expect(waiting.state).toBe('still');
    expect(timeOf(waiting, end(wait) + 30_000)).toBe(waiting.movingMs);
    const t = total('run', [press('start', T0), ...first, ...wait, ...second]);
    expect(t.state).toBe('recording');
    expect(Math.abs(t.movingMs / 1000 - 1000 / SPEED)).toBeLessThan(6);
    expect(metresOf(t)).toBeGreaterThan(980);
    expect(metresOf(t)).toBeLessThan(1005);
    // Without auto-pause the minute counts.
    expect(total('run', [press('start', T0), ...first, ...wait, ...second], false).movingMs / 1000).toBeCloseTo(1000 / SPEED + 60, 0);
  });

  it.each([['walk', 1], ['run', 1.8], ['ride', 2.5]] as const)('does not pause a slow %s', (sport, speed) => {
    const slow = leg({ start: T0, to: 400, speed });
    expect(total(sport, [press('start', T0), ...slow]).movingMs).toBe(end(slow) - T0);
  });

  it('does not pause when you turn around', () => {
    const out = leg({ start: T0, to: 100 });
    const back = [...out].reverse().map((p, i) => ({ ...p, at: end(out) + (i + 1) * 1000 }));
    expect(total('run', [press('start', T0), ...out, ...back]).movingMs).toBe(end(back) - T0);
  });

  it('gives the same totals when positions arrive after a later button press', () => {
    const run = leg({ start: T0, to: 800, measure: gps() });
    const events = [press('start', T0), ...run, press('pause', end(run) + 500)];
    const late = [events[0]!, press('pause', end(run) + 500), ...run.slice(100), ...run.slice(0, 100)];
    expect(total('run', late)).toEqual(total('run', events));
  });
});

describe('gaps', () => {
  const missing = (seconds: number) => {
    const run = leg({ start: T0, to: 2000 });
    return total('run', [press('start', T0), ...run.filter((p) => p.at <= T0 + 300_000 || p.at >= T0 + (300 + seconds) * 1000)]);
  };

  it('joins a short gap with a straight line', () => {
    const t = missing(40);
    expect(t.lostMs).toBe(0);
    expect(metresOf(t)).toBeGreaterThan(1970);
    expect(metresOf(t)).toBeLessThan(2000);
  });

  it('leaves out a long gap and says how long it was', () => {
    const t = missing(180);
    expect(t.lostMs).toBe(180_000);
    expect(metresOf(t)).toBeGreaterThan(2000 - 180 * SPEED - 25);
    expect(metresOf(t)).toBeLessThan(2000 - 180 * SPEED + 5);
    expect(t.movingMs / 1000).toBeCloseTo(2000 / SPEED - 180, 0);
  });

  it('loses nothing when GPS was silent during a stop', () => {
    const first = leg({ start: T0, to: 300 });
    const wait = stay({ start: end(first), at: 300, seconds: 400 }).filter((_, i) => i < 30 || i > 380);
    const t = total('run', [press('start', T0), ...first, ...wait]);
    expect([t.state, t.lostMs]).toEqual(['still', 0]);
  });

  it('holds the clock when no position comes in', () => {
    const run = leg({ start: T0, to: 200 });
    const t = total('run', [press('start', T0), ...run]);
    expect(timeOf(t, end(run) + 4000)).toBe(t.movingMs + 4000);
    expect(timeOf(t, end(run) + 45_000)).toBe(t.movingMs + 10_000);
  });
});

describe('words and numbers', () => {
  it('says the kilometre, the time and the pace', () => {
    const run = leg({ start: T0, to: 2050 });
    const t = total('run', [press('start', T0), ...run]);
    expect(t.kilometres).toHaveLength(2);
    expect(Math.abs(t.kilometres[1]! / 1000 - 2000 / SPEED)).toBeLessThan(5);
    expect(sayKilometre({ ...t, kilometres: [348_000, 696_000] })).toBe('2 kilometres. Time, 11 minutes 36 seconds. Last kilometre, 5 minutes 48 seconds.');
    expect(sayKilometre({ ...t, kilometres: [60_000] })).toBe('1 kilometre. Time, 1 minute. Last kilometre, 1 minute.');
    expect(sayKilometre({ ...t, sport: 'ride', kilometres: [3_570_000, 3_720_000] })).toBe('2 kilometres. Time, 1 hour 2 minutes. Last kilometre, 24 kilometres an hour.');
  });

  it('never rounds a distance up, and shows no pace before there is one', () => {
    expect([distanceText(0), distanceText(3419), distanceText(4999.9)]).toEqual(['0.00', '3.41', '4.99']);
    expect([paceText(0, 0), paceText(10, 5000), paceText(3420, 1_191_000), paceText(1000, 359_600)]).toEqual(['–', '–', '5:48', '6:00']);
    expect([speedText(0, 0), speedText(10_000, 1_800_000)]).toEqual(['–', '20.0']);
  });
});
