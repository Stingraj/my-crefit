import { distance, type RouteLeg } from '@/domain/track';

type Point = { lat: number; lon: number };
const metresBetween = (a: Point, b: Point) => distance({ latitude: a.lat, longitude: a.lon }, { latitude: b.lat, longitude: b.lon });

/**
 * A made-up run for the tests, saved the way the app saves a route. Nobody ran it: the corners below
 * were placed by hand on paths in Cubbon Park, Bengaluru, and the pace and heights are invented.
 * Its first and last 200 m are passed only once, so a shared picture visibly leaves them out.
 */
const CORNERS: [lat: number, lon: number][] = [
  [12.97696, 77.59873], [12.97696, 77.59815], [12.97698, 77.59740], [12.97698, 77.59665], [12.97683, 77.59579], [12.97646, 77.59510], [12.97596, 77.59459],
  [12.97535, 77.59396], [12.97491, 77.59334], [12.97522, 77.59246], [12.97554, 77.59175], [12.97600, 77.59145], [12.97621, 77.59094], [12.97604, 77.59042],
  [12.97550, 77.59021], [12.97491, 77.59044], [12.97420, 77.59029], [12.97326, 77.59012], [12.97200, 77.58997], [12.97065, 77.58965], [12.96929, 77.58918],
  [12.96814, 77.58883], [12.96845, 77.58952], [12.96968, 77.59085], [12.97098, 77.59235], [12.97186, 77.59332], [12.97232, 77.59381], [12.97368, 77.59356],
  [12.97491, 77.59334], [12.97522, 77.59246], [12.97554, 77.59175], [12.97600, 77.59145], [12.97621, 77.59094], [12.97604, 77.59042], [12.97550, 77.59021],
  [12.97491, 77.59044], [12.97474, 77.59107], [12.97357, 77.59225], [12.97278, 77.59321], [12.97232, 77.59381], [12.97368, 77.59356], [12.97491, 77.59334],
  [12.97535, 77.59396], [12.97617, 77.59454], [12.97667, 77.59407], [12.97734, 77.59377], [12.97828, 77.59411], [12.97922, 77.59471], [12.97993, 77.59547],
  [12.98026, 77.59643], [12.98018, 77.59703], [12.97964, 77.59740], [12.97849, 77.59789], [12.97734, 77.59841],
];

const METRES = 5200;
const SECONDS = 1788;
/** A position every three seconds, like a phone that records a run. */
const EVERY = 3;

/** A smooth curve through the corners (Catmull-Rom). */
function curve(): Point[] {
  const at = (i: number) => CORNERS[Math.min(CORNERS.length - 1, Math.max(0, i))]!;
  const mix = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3);
  return CORNERS.slice(1).flatMap((_, i) => Array.from({ length: 20 }, (__, n): Point => {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return { lat: mix(a[0], b[0], c[0], d[0], n / 20), lon: mix(a[1], b[1], c[1], d[1], n / 20) };
  }));
}

/** The same place always has the same height. */
const heightAt = (lat: number, lon: number) => 912 + 900 * (lat - 12.975) + 7 * Math.sin((lat - 12.97) * 900) + 4 * Math.cos((lon - 77.594) * 1100);

/** Speed compared with the average: a careful start, a slower middle and a strong end, with small changes on the way. */
const effort = (part: number) => 0.97 + 0.1 * (part - 0.45) ** 2 + 0.07 * part ** 4 + 0.035 * Math.sin(part * 23) + 0.02 * Math.sin(part * 71);

function build(): RouteLeg {
  const path = curve();
  const along = [0];
  path.forEach((p, i) => { if (i) along.push(along[i - 1]! + metresBetween(path[i - 1]!, p)); });
  const ticks = Math.round(SECONDS / EVERY);
  const speeds = Array.from({ length: ticks }, (_, i) => effort((i + 0.5) / ticks));
  const scale = METRES / speeds.reduce((sum, s) => sum + s, 0);
  let metres = 0, next = 1;
  return Array.from({ length: ticks + 1 }, (_, i) => {
    if (i) metres += speeds[i - 1]! * scale;
    while (next < path.length - 1 && along[next]! < metres) next++;
    const a = path[next - 1]!, b = path[next]!;
    const part = (metres - along[next - 1]!) / (along[next]! - along[next - 1]!);
    const lat = a.lat + part * (b.lat - a.lat), lon = a.lon + part * (b.lon - a.lon);
    return [Number(lat.toFixed(6)), Number(lon.toFixed(6)), i * EVERY, Math.round(heightAt(lat, lon))];
  });
}

/** 5.2 km in 29:48, without a pause. */
export const SAMPLE_RUN: RouteLeg[] = [build()];
