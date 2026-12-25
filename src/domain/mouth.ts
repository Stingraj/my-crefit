/** What Mo's mouth does while he speaks. `open` is from 0, closed, to 1. `wide` is 1 for a normal mouth, less for "oo" and more for "ee". */
export type MouthShape = { open: number; wide: number };
/** When a sound begins, in milliseconds, and which one it is, in the phonetic alphabet. An empty one is silence. */
export type Sound = readonly [at: number, sound: string];

export const CLOSED: MouthShape = { open: 0, wide: 1 };
const shape = (open: number, wide = 1): MouthShape => ({ open, wide });
/** Letters of the phonetic alphabet that look the same from outside. */
const SHAPES: readonly [string, MouthShape][] = [
  ['ɑaæʌɐW', shape(0.95, 1.02)], ['ɔɒ', shape(0.8, 0.82)], ['oOQ', shape(0.66, 0.7)], ['uʊwU', shape(0.36, 0.58)], ['ɛeAəɜᵊɚ', shape(0.58, 1.06)], ['Iɪiᵻj', shape(0.38, 1.18)], ['Y', shape(0.62, 0.86)],
  ['mbp', shape(0, 1)], ['fv', shape(0.14, 1.04)], ['θð', shape(0.24, 1.04)], ['ʃʒʧʤ', shape(0.26, 0.78)], ['ɹr', shape(0.3, 0.82)], ['szT', shape(0.16, 1.1)], ['tdnlɾ', shape(0.24, 1.02)], ['kɡgŋhx', shape(0.32, 1)],
];
const BY_SOUND = new Map(SHAPES.flatMap(([sounds, s]) => [...sounds].map((c): [string, MouthShape] => [c, s])));
/** Marks for stress and length, which the mouth doesn't show. */
const MARKS = /[ˈˌːˑ̩̯ʔ]/;

/** The sounds with a shape. Marks are left out, and everything that isn't a sound closes the mouth. */
export function readSounds(sounds: readonly Sound[]): { at: number; shape: MouthShape }[] {
  return sounds.flatMap(([at, sound]) => (sound && MARKS.test(sound) ? [] : [{ at, shape: BY_SOUND.get(sound) ?? CLOSED }]));
}

/** A little ahead of the sound, as with people: the lips are there before you hear it. */
const EARLY = 45, BLEND = 70;

/** The mouth at one moment, moving softly from sound to sound. */
export function mouthAt(read: readonly { at: number; shape: MouthShape }[], ms: number): MouthShape {
  const now = ms + EARLY;
  if (!read.length || now < read[0]!.at) return CLOSED;
  let low = 0, high = read.length - 1;
  while (low < high) { const mid = (low + high + 1) >> 1; if (read[mid]!.at <= now) low = mid; else high = mid - 1; }
  const to = read[low]!.shape, from = read[low - 1]?.shape ?? CLOSED;
  // A closed "m" or "b" has to be seen, so the lips meet quickly.
  const t = Math.min(1, (now - read[low]!.at) / (to.open === 0 ? BLEND / 2 : BLEND)), k = t * t * (3 - 2 * t);
  return { open: from.open + (to.open - from.open) * k, wide: from.wide + (to.wide - from.wide) * k };
}

/** Letters that sound like the shapes above. Only for when a voice doesn't say when each sound begins. */
const LETTERS: Record<string, string> = { a: 'ɑ', e: 'ɛ', i: 'ɪ', o: 'O', u: 'ʊ', y: 'i', w: 'w', m: 'm', b: 'b', p: 'p', f: 'f', v: 'v', r: 'ɹ', s: 's', z: 'z', t: 't', d: 'd', n: 'n', l: 'l', k: 'k', g: 'ɡ', c: 'k', h: 'h', j: 'ʤ', q: 'k', x: 's' };
/** About how long a person needs for a letter, a gap between words, and a stop. */
const PER_LETTER = 62, PER_GAP = 40, PER_STOP = 260;

/** A good guess at the sounds of a text from its letters, for the phone's own voice. `rate` is how fast it speaks. */
export function guessSounds(text: string, rate = 1): Sound[] {
  const sounds: Sound[] = [];
  let at = 60;
  for (const c of text.toLowerCase()) {
    const sound = LETTERS[c];
    if (sound) { sounds.push([Math.round(at), sound]); at += PER_LETTER / rate; continue; }
    if (sounds.at(-1)?.[1] !== '') sounds.push([Math.round(at), '']);
    at += (/[.!?,;:]/.test(c) ? PER_STOP : /\s/.test(c) ? PER_GAP : 0) / rate;
  }
  return [...sounds, [Math.round(at), '']];
}
