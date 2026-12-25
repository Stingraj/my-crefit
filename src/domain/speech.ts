/** Gets written text ready to be spoken, sentence by sentence. */

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 2340 is "two thousand three hundred forty". */
export function sayNumber(n: number): string {
  if (!Number.isInteger(n)) {
    const [whole, part] = String(n).split('.');
    return `${sayNumber(Number(whole))} point ${[...part!].map((d) => SMALL[Number(d)]).join(' ')}`;
  }
  if (n < 0) return `minus ${sayNumber(-n)}`;
  if (n < 20) return SMALL[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${SMALL[n % 10]}` : '');
  for (const [size, name] of [[1_000_000, 'million'], [1000, 'thousand'], [100, 'hundred']] as const) {
    if (n >= size) return `${sayNumber(Math.floor(n / size))} ${name}${n % size ? ` ${sayNumber(n % size)}` : ''}`;
  }
  return String(n);
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** Short ways to write a unit, and how they are said for one and for more. */
const UNITS: Record<string, [string, string]> = {
  km: ['kilometre', 'kilometres'], m: ['metre', 'metres'], cm: ['centimetre', 'centimetres'], kg: ['kilo', 'kilos'], g: ['gram', 'grams'], ml: ['millilitre', 'millilitres'], l: ['litre', 'litres'],
  kcal: ['calorie', 'calories'], min: ['minute', 'minutes'], mins: ['minute', 'minutes'], h: ['hour', 'hours'], s: ['second', 'seconds'], sec: ['second', 'seconds'], '%': ['percent', 'percent'], 'km/h': ['kilometre an hour', 'kilometres an hour'],
};
const UNIT = /(\d+(?:\.\d+)?) ?(km\/h|kcal|km|cm|kg|ml|mins?|sec|g|h|m|l|s|%)(?![\w])/g;

/** Written numbers, times and units as a person says them. Voices read "5.2 km" or "31:10" wrong, or leave it out. */
export function forSpeech(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '')
    .replace(/[*_#`]+/g, '')
    .replace(/^\s*(?:[•\-–]|\d[.)])\s+/gm, '')
    // Numbers to call are said digit by digit.
    .replace(/\b(?:112|108|14416)\b/g, (n) => [...n].map((d) => SMALL[Number(d)]).join(' '))
    // Each line of a list is a sentence of its own.
    .replace(/([^\s.!?:,;])[ \t]*\n+/g, '$1. ').replace(/\s*\n+\s*/g, ' ')
    .replace(/(\d),(\d{2,3})(?=\b|,)/g, '$1$2').replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/\b(\d{1,2}):(\d{2}) ?([ap])\.?m\b\.?/gi, (_, h: string, m: string, half: string) => `${h}${m === '00' ? '' : ` ${m.startsWith('0') ? `oh ${Number(m)}` : m}`} ${half.toLowerCase()} m`)
    .replace(/\b(\d{1,2}):(\d{2}):(\d{2})\b/g, (_, h: string, m: string, s: string) => [[h, 'hour'], [m, 'minute'], [s, 'second']].filter(([n]) => Number(n)).map(([n, name]) => count(Number(n), name!)).join(' '))
    .replace(/\b(\d{1,3}):(\d{2})\b(?: ?min(?:utes)?\b)?/g, (_, m: string, s: string) => [[m, 'minute'], [s, 'second']].filter(([n]) => Number(n)).map(([n, name]) => count(Number(n), name!)).join(' '))
    .replace(/₹ ?(\d+(?:\.\d+)?)/g, (_, n: string) => `${n} rupee${n === '1' ? '' : 's'}`)
    .replace(UNIT, (_, n: string, unit: string) => `${n} ${UNITS[unit]![n === '1' ? 0 : 1]}`)
    .replace(/ ?(?:\/|\bper) ?km\b/g, ' per kilometre').replace(/\bkm\b/g, 'kilometres').replace(/\bkcal\b/g, 'calories')
    .replace(/(\d) ?[–-] ?(\d)/g, '$1 to $2').replace(/(\d) ?[×x] ?(\d)/g, '$1 times $2')
    .replace(/ ?& ?/g, ' and ').replace(/ ?[–—] ?/g, ', ')
    .replace(/(?<![\w.])\d+(?:\.\d+)?(?![\w])/g, (n) => sayNumber(Number(n)))
    .replace(/\ba m\b/g, 'a.m.').replace(/\bp m\b/g, 'p.m.')
    .replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

/** Short enough to be made quickly, long enough to sound like one thought. */
const FIRST = 24, LONGEST = 280;

/**
 * Takes complete sentences from the front of a text that is still growing. The first ones are what he can already say.
 * A dot after a number or a short form isn't the end of a sentence.
 */
export function cutSentences(text: string, finished: boolean): { ready: string[]; rest: string } {
  const ready: string[] = [];
  let rest = text, held = '';
  for (;;) {
    const end = /(?<!\b(?:Mr|Mrs|Dr|vs|e\.g|i\.e|approx|a|p))(?:[.!?…]+["”’)]*|\n+)(?=\s|$)/.exec(rest);
    // A dot at the very end may still become "5.2".
    if (!end || (!finished && end.index + end[0].length === rest.length && !end[0].includes('\n'))) break;
    const at = end.index + end[0].length;
    held += rest.slice(0, at);
    rest = rest.slice(at);
    // "Yes!" alone is too short to be worth its own trip, unless nothing follows.
    if (held.trim().length >= FIRST || (finished && !rest.trim())) { ready.push(held.trim()); held = ''; }
  }
  rest = held + rest;
  if (finished) return { ready: [...ready, rest.trim()].filter(Boolean).flatMap(shorten), rest: '' };
  if (rest.length > LONGEST) { const at = rest.lastIndexOf(' ', LONGEST); return { ready: [...ready.flatMap(shorten), rest.slice(0, at).trim()], rest: rest.slice(at) }; }
  return { ready: ready.flatMap(shorten), rest };
}

/** Breaks a very long sentence at a comma, or else between two words. */
function shorten(sentence: string): string[] {
  if (sentence.length <= LONGEST) return [sentence];
  const comma = sentence.lastIndexOf(', ', LONGEST), at = comma > LONGEST / 3 ? comma + 1 : Math.max(sentence.lastIndexOf(' ', LONGEST), 1);
  return [sentence.slice(0, at).trim(), ...shorten(sentence.slice(at).trim())];
}

const VALUE = new Map([...SMALL.map((w, i): [string, number] => [w, i]), ...TENS.flatMap((w, i): [string, number][] => (w ? [[w, i * 10]] : []))]);
const NUMBER_WORDS = new RegExp(`\\b(?:(?:${[...VALUE.keys(), 'hundred', 'thousand'].join('|')})(?:[ -]+(?:and[ -]+)?(?=(?:${[...VALUE.keys(), 'hundred', 'thousand'].join('|')})\\b))?)+\\b`, 'gi');
const COUNTED = /^[ -]+(?:more |clean |good |full |whole )?(?:reps?|repetitions?|sets?|push|pull|squats?|km|kilomet\w+|days?|weeks?|months?|hours?|times|workouts?|sessions?|runs?|kilos?|grams?|glass\w*|calories|rupees|tries)\b/i;

/** "sixty-five push-ups" as "65 push-ups", so a number that is written out can be checked too. "One more thing" stays as it is. */
export function wordsToDigits(text: string): string {
  return text.replace(NUMBER_WORDS, (found, at: number) => {
    let total = 0, part = 0;
    for (const word of found.toLowerCase().split(/[ -]+/)) {
      if (word === 'and') continue;
      if (word === 'hundred') part = (part || 1) * 100;
      else if (word === 'thousand') { total += (part || 1) * 1000; part = 0; } else part += VALUE.get(word)!;
    }
    const n = total + part;
    return n > 10 || COUNTED.test(text.slice(at + found.length)) ? String(n) : found;
  });
}
