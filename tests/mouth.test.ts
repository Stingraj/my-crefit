import { CLOSED, guessSounds, mouthAt, readSounds, type Sound } from '@/domain/mouth';

/** "Mo" from the real voice server: m, stress, oh, silence. */
const MO: Sound[] = [[40, 'm'], [130, 'ˈ'], [135, 'O'], [420, '']];

describe('the mouth', () => {
  it('is closed before, on an "m", and after', () => {
    const read = readSounds(MO);
    expect(mouthAt(read, -100)).toEqual(CLOSED);
    expect(mouthAt(read, 60).open).toBe(0);
    expect(mouthAt(read, 250).open).toBeGreaterThan(0.6);
    expect(mouthAt(read, 250).wide).toBeLessThan(0.8);
    expect(mouthAt(read, 600)).toEqual(CLOSED);
  });
  it('is wide for "ee", round for "oo" and most open for "ah"', () => {
    const at = (sound: string) => mouthAt(readSounds([[0, sound]]), 500);
    expect(at('i').wide).toBeGreaterThan(1.1); expect(at('u').wide).toBeLessThan(0.65);
    expect(at('ɑ').open).toBeGreaterThan(at('ɛ').open); expect(at('ɛ').open).toBeGreaterThan(at('s').open);
  });
  it('never jumps between two pictures', () => {
    const read = readSounds([[0, 'h'], [60, 'ɛ'], [140, 'l'], [200, 'O'], [380, 'm'], [460, 'i'], [600, '']]);
    let before = mouthAt(read, -60);
    for (let ms = -60; ms < 800; ms += 16) { const now = mouthAt(read, ms); expect(Math.abs(now.open - before.open)).toBeLessThan(0.5); before = now; }
  });
  it('guesses from the letters when the voice doesn’t say', () => {
    const sounds = guessSounds('Mama, papa.');
    expect(sounds.map(([, s]) => s).join('')).toBe('mɑmɑpɑpɑ');
    expect(sounds.map(([at]) => at)).toEqual([...sounds.map(([at]) => at)].sort((a, b) => a - b));
    expect(guessSounds('Mama', 2).at(-1)![0]).toBeLessThan(guessSounds('Mama', 1).at(-1)![0]);
    expect(guessSounds('')).toEqual([[60, '']]);
  });
});
