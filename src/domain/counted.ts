import type { Exercise } from '@/content/library';
import type { TrainingSet } from '@/db/repo';

import { addDays, fromDay, weekOf, type Day } from './dates';
import { amountOf, formatAmount } from './evidence';
import { outdoorKind } from './outings';
import { trainedDays, type History } from './today';

/** What someone asks to have counted, and over which days. */
export type CountQuestion = { what: string; from: Day; to: Day; when: string };

const flat = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const KINDS: [RegExp, 'run' | 'walk' | 'ride' | 'skate'][] = [[/\b(run|ran|running|jog|jogged)\b/, 'run'], [/\b(walk|walked|walking)\b/, 'walk'], [/\b(ride|rode|cycle|cycled|cycling|bike|biked)\b/, 'ride'], [/\b(skate|skated|skating)\b/, 'skate']];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** The days a question is about. Without any, it is about today. */
function daysIn(t: string, today: Day): Omit<CountQuestion, 'what'> {
  const week = weekOf(today);
  if (/\byesterday\b/.test(t)) { const day = addDays(today, -1); return { from: day, to: day, when: 'Yesterday' }; }
  if (/\blast week\b/.test(t)) return { from: addDays(week[0]!, -7), to: addDays(week[0]!, -1), when: 'Last week' };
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
  return { from: today, to: today, when: 'Today' };
}

/** "How many push-ups did I do yesterday?" Null for every other question. */
export function countIn(text: string, today: Day): CountQuestion | null {
  const t = text.toLowerCase().replace(/[’']/g, '');
  // Only what was done. "How many push-ups should I do?" is a question for the coach.
  if (!/\bhow (many|much|far|long)\b/.test(t) || !/\b(did|have|ran|run|done|walked|skated|cycled|rode|trained)\b/.test(t) || /\b(should|can|could|do i need|must|to do|left)\b/.test(t)) return null;
  const what = /\b(?:how (?:many|much|far|long))\b(.*)/.exec(t)![1]!;
  return { what, ...daysIn(t, today) };
}

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** Names of exercises in the question: "push-ups" also means diamond and incline push-ups. */
function asked(what: string, h: Pick<History, 'library'>): Exercise[] {
  const words = what.replace(/[^a-z0-9 -]/g, '').split(' ').filter(Boolean);
  let best: { found: Exercise[]; length: number } = { found: [], length: 0 };
  for (let from = 0; from < words.length; from++) for (let to = Math.min(words.length, from + 4); to > from; to--) {
    const name = flat(words.slice(from, to).join('')).replace(/s$/, '');
    if (name.length < 4 || name.length <= best.length) continue;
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
  if (/\b(workouts?|sessions?|times)\b/.test(what) && !asked(what, h).length) {
    const n = h.sessions.filter((s) => s.day >= from && s.day <= to && sets.some((x) => x.session_id === s.id)).length;
    return { body: n ? `${start} you saved ${n} ${n === 1 ? 'session' : 'sessions'}.` : `${start} no session is saved${when === 'Today' ? ' yet' : ''}.`, exercise: null };
  }
  if (/\bdays?\b/.test(what)) {
    const n = trainedDays(sets, h.library).length;
    return { body: n ? `${start} you trained on ${n} ${n === 1 ? 'day' : 'days'}.` : `${start} no training is saved${when === 'Today' ? ' yet' : ''}.`, exercise: null };
  }
  const exact = asked(what, h);
  const kind = exact.length ? null : KINDS.find(([r]) => r.test(what))?.[1];
  const wanted = kind ? h.library.all.filter((e) => outdoorKind(e) === kind) : exact;
  if (!wanted.length) return null;
  const mine = (e: Exercise): TrainingSet[] => sets.filter((s) => s.step_id === e.id && (amountOf(e, s) > 0 || !!s.attempts));
  const done = wanted.filter((e) => mine(e).length);
  const noun = kind ?? wanted.reduce((a, b) => (b.title.length < a.title.length ? b : a)).title.toLowerCase();
  if (!done.length) return { body: `${start} there’s no ${noun} saved${when === 'Today' ? ' yet' : ''}.`, exercise: exact[0]?.id ?? null };
  if (kind) {
    const metres = done.flatMap(mine).reduce((sum, s) => sum + (s.metres ?? 0), 0);
    const verb = { run: 'ran', walk: 'walked', ride: 'cycled', skate: 'skated' }[kind];
    return { body: metres ? `${start} you ${verb} ${formatAmount({ measure: 'distance' }, metres)}.` : `${start} you ${verb}, but no distance is saved.`, exercise: null };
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
    return parts.length ? [`${name}: ${parts.join('; ')}.`] : [];
  });
}
