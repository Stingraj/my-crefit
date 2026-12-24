import type { Exercise } from '@/content/library';
import type { TrainingSet } from '@/db/repo';

import { addDays, fromDay, weekOf, type Day } from './dates';
import { amountOf, formatAmount } from './evidence';
import { distanceText, wayOf } from './outings';
import { trainedDays, type History } from './today';

/** What someone asks to have counted, and over which days. */
export type CountQuestion = { what: string; from: Day; to: Day; when: string };

const flat = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const KINDS: [RegExp, 'run' | 'walk' | 'ride' | 'skate'][] = [[/\b(run|ran|running|jog|jogged)\b/, 'run'], [/\b(walk|walked|walking)\b/, 'walk'], [/\b(ride|rode|cycle|cycled|cycling|bike|biked)\b/, 'ride'], [/\b(skate|skated|skating)\b/, 'skate']];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** Other times someone can mean. They are not guessed: the question goes on to the other rules. */
const OTHER_TIME = /\b(last|past|since|before|after|ago|between|until|other|tomorrow|january|february|march|april|may|june|july|august|september|october|november|december|\d{4})\b/;

/** The days a question is about. Without any, it is about today. Null for a time this can't work out. */
function daysIn(t: string, today: Day): Omit<CountQuestion, 'what'> | null {
  const week = weekOf(today);
  const back = /\b(?:last|past) (\d{1,3}|[a-z]+) (days|weeks)\b/.exec(t);
  if (back) {
    const n = Number(back[1]) || NUMBERS.indexOf(back[1]!) + 1;
    return n ? { from: addDays(today, 1 - n * (back[2] === 'weeks' ? 7 : 1)), to: today, when: `In the last ${n} ${back[2]}` } : null;
  }
  if (/\bday before yesterday\b/.test(t)) { const day = addDays(today, -2); return { from: day, to: day, when: 'The day before yesterday' }; }
  if (/\blast month\b/.test(t)) { const to = addDays(`${today.slice(0, 7)}-01`, -1); return { from: `${to.slice(0, 7)}-01`, to, when: 'Last month' }; }
  if (/\b(since|before|after|until|between)\b/.test(t)) return null;
  if (/\byesterday\b/.test(t)) { const day = addDays(today, -1); return { from: day, to: day, when: 'Yesterday' }; }
  if (/\b(last|past) week\b/.test(t)) return { from: addDays(week[0]!, -7), to: addDays(week[0]!, -1), when: 'Last week' };
  if (/\b(this|the) week\b/.test(t)) return { from: week[0]!, to: today, when: 'This week' };
  if (/\bthis month\b/.test(t)) return { from: `${today.slice(0, 7)}-01`, to: today, when: 'This month' };
  if (/\bthis year\b/.test(t)) return { from: `${today.slice(0, 4)}-01-01`, to: today, when: 'This year' };
  if (/\b(so far|in total|altogether|overall|ever|all time)\b/.test(t)) return { from: '0000-01-01', to: today, when: 'In total' };
  const named = DAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t));
  if (named >= 0) {
    let day = addDays(today, -1);
    while (fromDay(day).getDay() !== named) day = addDays(day, -1);
    return { from: day, to: day, when: `On ${DAYS[named]![0]!.toUpperCase()}${DAYS[named]!.slice(1)}` };
  }
  return OTHER_TIME.test(t) ? null : { from: today, to: today, when: 'Today' };
}

/** "How many push-ups did I do yesterday?" Null for every other question. */
export function countIn(text: string, today: Day): CountQuestion | null {
  const t = text.toLowerCase().replace(/[’']/g, '');
  // Only what was done. "How many push-ups should I do?" is a question for the coach.
  if (!/\bhow (many|much|far|long)\b/.test(t) || !/\b(did|have|ive|ran|done|walked|skated|cycled|rode|trained)\b/.test(t) || /\b(should|can|could|do i need|must|to do|left)\b/.test(t)) return null;
  // Bests and averages are other questions.
  if (/\b(longest|farthest|furthest|fastest|best|most|biggest|heaviest|max|maximum|records?|average|usually|normally|typically)\b/.test(t)) return null;
  const what = /\b(?:how (?:many|much|far|long))\b(.*)/.exec(t)![1]!;
  const over = daysIn(t, today);
  if (!over) return null;
  // "How many days did I train?" is about all of them.
  if (over.when === 'Today' && !/\btoday\b/.test(t) && (IN_DAYS.test(what) || OCCASIONS.test(what))) return { what, from: '0000-01-01', to: today, when: 'In total' };
  return { what, ...over };
}

/** "How many days" or "how many training days", and not "in the last three days". */
const IN_DAYS = /^\W*(\w+\W+)?days?\b/;
const OCCASIONS = /\b(workouts?|sessions?|times)\b/;
/** Words that can stand in a question about training as a whole. */
const PLAIN = /\b(days?|times|workouts?|sessions?|did|have|ive|i|do|done|been|a|an|the|my|on|in|of|at|per|train|trained|training|work|worked|out|exercised?|exercising|active|saved?|finish|finished|completed?|total|so|far|altogether|overall|ever|all|today|yesterday|before|this|last|past|\d+|one|two|three|four|five|six|seven|eight|nine|ten|weeks?|month|year|now|already|and|mo|please|just|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g;
const shortest = (exercises: Exercise[]) => exercises.reduce((a, b) => (b.title.length < a.title.length ? b : a)).title.toLowerCase();
const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** Names of exercises in the question: "push-ups" also means diamond and incline push-ups. */
function asked(what: string, h: Pick<History, 'library'>): Exercise[] {
  const words = what.replace(/[^a-z0-9 -]/g, '').split(' ').filter(Boolean);
  let best: { found: Exercise[]; length: number } = { found: [], length: 0 };
  for (let from = 0; from < words.length; from++) for (let to = Math.min(words.length, from + 4); to > from; to--) {
    const name = flat(words.slice(from, to).join('')).replace(/s$/, '');
    // "Skate" alone means every skate session, not the one exercise that is called “Free skate”.
    if (name.length < 4 || name.length <= best.length || KINDS.some(([r]) => r.test(name))) continue;
    const found = h.library.all.filter((e) => flat(e.title).replace(/s$/, '').endsWith(name));
    if (found.length) best = { found, length: name.length };
  }
  return best.found;
}

/** The answer from saved sets, or null when the question isn't about anything the app counts. */
export function countAnswer(question: CountQuestion, h: Pick<History, 'library' | 'sets' | 'sessions'>): { body: string; exercise: string | null } | null {
  const { what, when, from, to } = question;
  const sets = h.sets.filter((s) => s.day >= from && s.day <= to);
  const start = when === 'In total' ? 'So far' : when;
  const exact = asked(what, h);
  const kind = exact.length ? null : KINDS.find(([r]) => r.test(what))?.[1];
  const wanted = kind ? h.library.all.filter((e) => wayOf(e) === kind) : exact;
  const verb = kind ? { run: 'ran', walk: 'walked', ride: 'cycled', skate: 'skated' }[kind] : 'trained', none = `is saved${when === 'Today' ? ' yet' : ''}.`;
  const inDays = IN_DAYS.test(what);
  if (inDays || (OCCASIONS.test(what) && !exact.length)) {
    // Something is named that isn't known here, such as yoga. Counting all training instead would be a wrong answer.
    if (!wanted.length && /[a-z0-9]/.test(what.replace(PLAIN, ' '))) return null;
    const these = wanted.length ? sets.filter((s) => wanted.some((e) => e.id === s.step_id)) : sets;
    const n = inDays ? (wanted.length ? new Set(these.map((s) => s.day)).size : trainedDays(these, h.library).length) : new Set(these.map((s) => s.session_id)).size;
    const did = exact.length ? `did ${plural(shortest(exact), 2)}` : verb;
    if (inDays) return { body: n ? `${start} you ${did} on ${n} ${n === 1 ? 'day' : 'days'}.` : `${start} no ${exact.length ? shortest(exact) : kind ?? 'training'} ${none}`, exercise: exact[0]?.id ?? null };
    return { body: n ? (kind ? `${start} you ${verb} ${n} ${n === 1 ? 'time' : 'times'}.` : `${start} you saved ${n} ${n === 1 ? 'session' : 'sessions'}.`) : `${start} no ${kind ?? 'session'} ${none}`, exercise: null };
  }
  if (!wanted.length) return null;
  const mine = (e: Exercise): TrainingSet[] => sets.filter((s) => s.step_id === e.id && (amountOf(e, s) > 0 || !!s.attempts || (!!kind && !!s.metres)));
  const done = wanted.filter((e) => mine(e).length);
  const noun = kind ?? shortest(wanted);
  if (!done.length) return { body: `${start} there’s no ${noun} saved${when === 'Today' ? ' yet' : ''}.`, exercise: exact[0]?.id ?? null };
  if (kind) {
    const metres = done.flatMap(mine).reduce((sum, s) => sum + (s.metres ?? 0), 0);
    return { body: metres ? `${start} you ${verb} ${distanceText(metres)}.` : `${start} you ${verb}, but no distance is saved.`, exercise: null };
  }
  const count = (e: Exercise) => mine(e).reduce((sum, s) => sum + amountOf(e, s), 0);
  const total = done.every((e) => e.measure === 'reps') ? done.reduce((sum, e) => sum + count(e), 0) : null;
  const all = done.flatMap(mine).length;
  const inSets = `in ${all} ${all === 1 ? 'set' : 'sets'}`;
  if (total !== null) {
    const parts = done.length > 1 ? ` ${list(done.map((e) => `${count(e)} ${plural(e.title.toLowerCase(), count(e))}`))}.` : '';
    return { body: `${start} you did ${total} ${plural(noun, total)} ${inSets}.${parts && ` That’s${parts}`}`, exercise: done[0]!.id };
  }
  return { body: `${start}: ${list(done.map((e) => `${e.title}, ${formatAmount(e, count(e))} ${`in ${mine(e).length} ${mine(e).length === 1 ? 'set' : 'sets'}`}`))}.`, exercise: done[0]!.id };
}
const plural = (noun: string, n: number) => (n === 1 || noun.endsWith('s') ? noun : `${noun}s`);

/** What was done on each of the last seven days, one line for a day, for the AI. */
export function lastDays(h: Pick<History, 'library' | 'sets' | 'today'>): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(h.today, -i)).flatMap((day, i) => {
    const sets = h.sets.filter((s) => s.day === day);
    const steps = [...new Set(sets.map((s) => s.step_id))].flatMap((id) => { const e = h.library.find(id); return e ? [e] : []; });
    const parts = steps.flatMap((e) => {
      const mine = sets.filter((s) => s.step_id === e.id), amount = mine.reduce((sum, s) => sum + amountOf(e, s), 0), tries = mine.reduce((sum, s) => sum + (s.attempts ?? 0), 0);
      return amount || tries ? [`${e.title} ${e.measure === 'attempts' ? `${amount} clean of ${tries} tries` : formatAmount(e, amount)} in ${mine.length} ${mine.length === 1 ? 'set' : 'sets'}`] : [];
    });
    const name = i === 0 ? 'Done today' : i === 1 ? 'Done yesterday' : `Done on ${fromDay(day).toLocaleDateString('en-IN', { weekday: 'long' })}`;
    // The server takes at most 600 letters a line. A line cut off in the middle of a number would be a wrong number.
    const fit = parts.filter((_, n) => parts.slice(0, n + 1).join('; ').length <= 520), more = parts.length - fit.length;
    return parts.length ? [`${name}: ${fit.join('; ')}${more ? `; and ${more} more ${more === 1 ? 'exercise' : 'exercises'}` : ''}.`] : [];
  });
}
