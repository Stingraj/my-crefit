/**
 * A made-up 5 km run through Cubbon Park in Bengaluru, one position a second.
 * The path is built from its direction at every metre, so its true length is exact.
 * Plain JavaScript, because the browser walk-through uses it too.
 */
const START = { latitude: 12.9763, longitude: 77.5929 };
const METRES = 5000;
const SPEED = 2.9; // 5:45 per kilometre
const DEGREE = 111195; // metres in one degree of latitude

const PATH = [{ x: 0, y: 0 }];
for (let s = 0; s < METRES + 500; s++) {
  // A loop of 1.25 km with bends in it.
  const direction = (2 * Math.PI * s) / 1250 + 0.7 * Math.sin((2 * Math.PI * s) / 310);
  PATH.push({ x: PATH[s].x + Math.cos(direction), y: PATH[s].y + Math.sin(direction) });
}

const toPosition = ({ x, y }) => ({ latitude: START.latitude + y / DEGREE, longitude: START.longitude + x / (DEGREE * Math.cos((START.latitude * Math.PI) / 180)) });

/** Where you are after `metres` of the route. */
function pathAt(metres) {
  const i = Math.floor(metres);
  const [a, b, part] = [PATH[i], PATH[i + 1], metres - i];
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
}

/** The same "random" numbers every time. */
function dice(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** GPS that wanders by a few metres, and now and then is weak or jumps far away. */
function gps(seed = 7) {
  const roll = dice(seed);
  const bell = () => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());
  let [dx, dy, count] = [0, 0, 0];
  return (at, { x, y }) => {
    count++;
    dx = dx * 0.96 + bell() * 0.7;
    dy = dy * 0.96 + bell() * 0.7;
    if (count % 211 === 0) return { at, ...toPosition({ x: x + 120, y: y - 60 }), accuracy: 90, altitude: 915, altitude_accuracy: null, speed: null };
    if (count % 397 === 0) return { at, ...toPosition({ x: x + 500, y }), accuracy: 8, altitude: 915, altitude_accuracy: null, speed: null };
    return { at, ...toPosition({ x: x + dx, y: y + dy }), accuracy: 5 + Math.round(roll() * 6), altitude: 915 + Math.round(Math.sin(count / 90) * 6), altitude_accuracy: null, speed: null };
  };
}
const perfect = (at, point) => ({ at, ...toPosition(point), accuracy: 4, altitude: 915, altitude_accuracy: null, speed: null });

/** Positions while running from one point of the route to another. */
function leg({ start, from = 0, to = METRES, speed = SPEED, every = 1000, measure = perfect }) {
  const out = [];
  const seconds = (to - from) / speed;
  for (let t = every / 1000; t < seconds; t += every / 1000) out.push(measure(start + t * 1000, pathAt(from + t * speed)));
  out.push(measure(start + Math.round(seconds * 1000), pathAt(to)));
  return out;
}

/** Positions while standing around at one point of the route, or walking up to `radius` metres away from it and back. */
function stay({ start, at, seconds, radius = 0, measure = perfect }) {
  const { x, y } = pathAt(at);
  return Array.from({ length: seconds }, (_, i) => measure(start + (i + 1) * 1000, { x: x + radius * Math.sin((Math.PI * (i + 1)) / seconds), y }));
}

module.exports = { METRES, SPEED, gps, leg, stay };
