import type { Exercise } from '@/content/library';

import { daysBetween, fromDay, toDay, type Day } from './dates';
import { amountOf } from './evidence';
import { harmsHealth } from './serious';
import { sorePlaces } from './sore';
import type { History } from './today';

/**
 * National and world records the user holds or wants to break.
 * Everything here was typed in by the user. The app never says what a current record is, because it can't know.
 */
export type Scope = 'national' | 'world' | 'other';
export type Unit = 'count' | 'seconds' | 'metres' | 'kg' | 'kmh';
export type OfficialRecord = {
  id: string; title: string; scope: Scope; organisation: string;
  /** A mark to beat, a record you hold, or one that someone else has beaten since. */
  status: 'goal' | 'held' | 'past';
  /** The exercise or combo that trains it. */
  step_id: string | null;
  unit: Unit;
  /** The mark to beat, or your own mark once you hold it. */
  value: number;
  /** For the fastest time, less is better. */
  lower_wins: boolean;
  /** The mark you beat. */
  beat: number | null;
  /** The day of the attempt, or the day you set it. */
  day: Day | null;
  note: string;
  /** What is ticked off on the checklist. */
  ready: string[];
};

export const SCOPES: { value: Scope; label: string }[] = [{ value: 'national', label: 'National' }, { value: 'world', label: 'World' }, { value: 'other', label: 'Other' }];
export const UNITS: { value: Unit; label: string; hint: string }[] = [
  { value: 'count', label: 'Times', hint: 'How many' }, { value: 'seconds', label: 'Time', hint: 'Such as 1:30 or 45.2' }, { value: 'metres', label: 'Distance', hint: 'In metres' },
  { value: 'kg', label: 'Weight', hint: 'In kilos' }, { value: 'kmh', label: 'Speed', hint: 'In km/h' },
];

const plain = (n: number, digits = 4) => String(Number(n.toFixed(digits)));
const commas = (n: number) => { const [whole, rest] = plain(n).split('.'); return whole!.replace(/\B(?=(\d{3})+$)/g, ',') + (rest ? `.${rest}` : ''); };

/** A mark in full. Records are about the last tenth, so nothing is rounded away. */
export function formatMark(unit: Unit, value: number): string {
  if (unit === 'count') return commas(value);
  if (unit === 'kg') return `${commas(value)} kg`;
  if (unit === 'kmh') return `${commas(value)} km/h`;
  if (unit === 'metres') return value < 1000 ? `${plain(value)} m` : `${plain(value / 1000, 7)} km`;
  if (value < 60) return `${plain(value, 3)} s`;
  const total = Math.round(value * 1000), h = Math.floor(total / 3_600_000), m = Math.floor((total % 3_600_000) / 60_000);
  const [s, part] = plain((total % 60_000) / 1000, 3).split('.');
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${s!.padStart(2, '0')}${part ? `.${part}` : ''}`;
}

const LARGEST = 1_000_000_000;
/** What someone typed, or null when it isn't clear. "82,5" could be two things, so it is asked again. */
export function parseMark(unit: Unit, text: string): number | null {
  const typed = text.trim();
  let value: number;
  if (unit === 'seconds' && typed.includes(':')) {
    if (!/^\d+(:[0-5]\d){1,2}(\.\d{1,3})?$/.test(typed)) return null;
    value = typed.split(':').reduce((n, part) => n * 60 + Number(part), 0);
    value = Number(value.toFixed(3));
  } else {
    // Commas only as they are written in large numbers: 1,204 or 1,00,000.
    if (!/^(\d+|\d{1,3}(,\d{2,3})*,\d{3})(\.\d+)?$/.test(typed)) return null;
    value = Number(typed.replaceAll(',', ''));
  }
  if (!(value > 0) || value > LARGEST || (unit === 'count' && !Number.isInteger(value))) return null;
  return value;
}

export const isBetter = (record: Pick<OfficialRecord, 'lower_wins'>, value: number, than: number) => (record.lower_wins ? value < than : value > than);

/** The unit in which an exercise is recorded, if a record can be counted in it. */
export const unitOf = (e: Pick<Exercise, 'measure'>): Unit | null => ({ reps: 'count', hold: 'seconds', distance: 'metres', attempts: null } as const)[e.measure];

type Known = Pick<History, 'sets' | 'library'>;
/** Your best in training, when the record and the exercise are counted the same way. */
export function markOf(record: Pick<OfficialRecord, 'step_id' | 'unit' | 'lower_wins'>, h: Known): { value: number; day: Day } | null {
  const step = record.step_id ? h.library.find(record.step_id) : null;
  if (!step || record.lower_wins) return null;
  const kilos = record.unit === 'kg' && step.weighted;
  if (!kilos && unitOf(step) !== record.unit) return null;
  let best: { value: number; day: Day } | null = null;
  for (const set of h.sets) {
    if (set.step_id !== step.id) continue;
    const amount = amountOf(step, set), value = kilos ? (amount > 0 ? set.weight_kg ?? 0 : 0) : amount;
    if (value > 0 && (!best || value > best.value)) best = { value, day: set.day };
  }
  return best;
}

const STEP: Record<Unit, number> = { count: 1, seconds: 1, metres: 10, kg: 0.5, kmh: 0.1 };
/** About five percent more, or two for a weight, but never far beyond the mark. */
function nextMark(record: Pick<OfficialRecord, 'unit' | 'value'>, best: number): number | null {
  if (best > record.value) return null;
  const step = STEP[record.unit];
  return Number(Math.min(Math.max(best + step, Math.ceil((best * (record.unit === 'kg' ? 1.02 : 1.05)) / step) * step), record.value + step).toFixed(3));
}

/** The last days before an attempt, when training only makes you tired. */
const REST_DAYS = 2;
export type Phase = 'open' | 'build' | 'sharpen' | 'rest' | 'today' | 'after';
const ADVICE: Record<Phase, string> = {
  open: 'Choose a day for the attempt, and I’ll plan the weeks before it.',
  build: 'Build up now. Practise the full thing on two or three days a week, and once a week under the rules of the record.',
  sharpen: 'The last two weeks: do about half of your usual amount, just as hard and just as often. You get fresh without losing anything.',
  rest: 'Rest now. Easy movement only, good sleep, and a look at the list below.',
  today: 'Today is the day. Warm up well, start the camera, then go.',
  after: 'The day has passed. How did it go?',
};

/** Going all out has a price for these, so the weeks before look different. General rules of training, not from one study. */
const BUILD = {
  heavy: 'Build up now. Train it two or three days a week with a weight that’s clearly lighter than the mark, and stop while you could still do two more. Try a very heavy one only every few weeks, with someone beside you.',
  long: 'Build up slowly now. Do shorter parts of it on two to four days a week, and make one of them a little longer each week. Keep the full length for rare days.',
  fast: 'Build up now. Practise slower than the mark and with full protection. Go all out once a week at most.',
};
const LONG = { metres: 5000, seconds: 1800 };
const buildAdvice = ({ unit, value }: Pick<OfficialRecord, 'unit' | 'value'>) => (unit === 'kg' ? BUILD.heavy : unit === 'kmh' ? BUILD.fast : (unit === 'metres' || unit === 'seconds') && value >= LONG[unit] ? BUILD.long : ADVICE.build);

/** Whether your best in training says anything about the mark. */
export const comparable = (record: Pick<OfficialRecord, 'unit' | 'lower_wins'>, step: Exercise | null) => !!step && !record.lower_wins && (unitOf(step) === record.unit || (record.unit === 'kg' && !!step.weighted));

export type Attempt = {
  best: { value: number; day: Day } | null;
  /** What to aim for in training. Null without a best, or once you are past the mark. */
  next: number | null;
  /** Where you stand, in one or two sentences. Null when nothing can be compared. */
  standing: string | null;
  phase: Phase; days: number | null; advice: string;
  /** A reason not to go for it now. */
  stop: string | null;
};

const NOT_THIS = 'I don’t coach this one, because training for it can harm you. It stays in your book, but pick another record to train for.';

/** The next attempt when it is so close that only rest helps, today included. */
export function attemptSoon(h: Pick<History, 'official' | 'today'>): { title: string; when: string; days: number } | null {
  const soon = h.official.flatMap((r) => { const days = r.status === 'goal' && r.day && !harmsHealth(r.title) ? daysBetween(h.today, r.day) : -1; return days >= 0 && days <= REST_DAYS ? [{ title: r.title, days }] : []; }).sort((a, b) => a.days - b.days)[0];
  return soon ? { ...soon, when: soon.days === 0 ? 'today' : soon.days === 1 ? 'tomorrow' : `in ${soon.days} days` } : null;
}

export function attempt(record: OfficialRecord, h: Pick<History, 'sets' | 'library' | 'profile' | 'checks' | 'today'>): Attempt {
  const days = record.day ? daysBetween(h.today, record.day) : null;
  if (harmsHealth(record.title)) return { best: null, next: null, standing: null, phase: 'open', days, advice: ADVICE.open, stop: NOT_THIS };
  const phase: Phase = days === null ? 'open' : days < 0 ? 'after' : days === 0 ? 'today' : days <= REST_DAYS ? 'rest' : days <= 14 ? 'sharpen' : 'build';
  const best = markOf(record, h);
  const next = best && nextMark(record, best.value);
  const say = (value: number) => formatMark(record.unit, value);
  const step = record.step_id ? h.library.find(record.step_id) : null;
  const standing = !comparable(record, step) ? null
    : !best ? `You haven’t recorded this yet. Do it once, and I can show you the way to ${say(record.value)}.`
      : best.value > record.value ? `Your best in training is ${say(best.value)}. That’s past the mark of ${say(record.value)}, so plan an official attempt.`
        : best.value === record.value ? `Your best is ${say(best.value)}, the same as the mark. A little more, and it’s yours.`
          : `Your best is ${say(best.value)}. You need ${say(Number((record.value - best.value).toFixed(3)))} more to reach the mark. Next, aim for ${say(next!)}.`;
  const sore = step && sorePlaces(h).why(step);
  const stop = sore ? `This ${sore}. Let that settle first.` : h.profile.medical_flag ? 'You told me about a health condition. Ask your doctor before you go all out.' : null;
  return { best, next, standing, phase, days, advice: phase === 'build' ? buildAdvice(record) : ADVICE[phase], stop };
}

/** What changes when a mark is beaten, or null when the result isn't better. */
export function broke(record: OfficialRecord, value: number, day: Day): Pick<OfficialRecord, 'status' | 'value' | 'beat' | 'day'> | null {
  return isBetter(record, value, record.value) ? { status: 'held', value, beat: record.value, day } : null;
}

/** What most organisations ask for. From the evidence guide of Guinness World Records, in our words. */
export const CHECKLIST: { id: string; title: string; detail: string }[] = [
  { id: 'rules', title: 'I have the rules', detail: 'Ask the organisation for the rules of this record. They count more than this list.' },
  { id: 'current', title: 'The mark is still current', detail: 'Someone may have beaten it since you typed it in.' },
  { id: 'witnesses', title: 'Two independent witnesses', detail: 'Not family or friends. They sign a statement and leave their contact details.' },
  { id: 'video', title: 'Video of the whole attempt', detail: 'From before the start until after the end, without a cut and with clear sound.' },
  { id: 'measure', title: 'A way to measure it', detail: 'A clock, tape or scale that can be seen on the video, or an expert who measures.' },
  { id: 'place', title: 'The place is safe and booked', detail: 'Flat, dry and empty, with someone there who can help.' },
  { id: 'photos', title: 'Someone takes photos', detail: 'Good pictures help your application.' },
  { id: 'letter', title: 'A short letter', detail: 'Who, what, when, where and how, in your own words.' },
];

const plural = (n: number, word: string) => `${n} ${word} ${n === 1 ? 'record' : 'records'}`;
/** The records you hold, counted from what you saved. */
export function heldText(records: readonly Pick<OfficialRecord, 'scope' | 'status'>[]): string | null {
  const count = (scope: Scope) => records.filter((r) => r.status === 'held' && r.scope === scope).length;
  const parts = (['world', 'national', 'other'] as const).flatMap((scope) => (count(scope) ? [plural(count(scope), scope)] : []));
  return parts.length ? `You hold ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}.` : null;
}

/** A day typed as three numbers. Null when nothing was typed, "wrong" when no such day exists. */
export function readDay(day: string, month: string, year: string): Day | null | 'wrong' {
  const parts = [day, month, year].map((t) => t.trim());
  if (parts.every((t) => !t)) return null;
  const [d, m, y] = parts;
  if (!/^\d{1,2}$/.test(d!) || !/^\d{1,2}$/.test(m!) || !/^(19|20)\d\d$/.test(y!)) return 'wrong';
  const typed = `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`;
  return Number(m) >= 1 && Number(m) <= 12 && toDay(fromDay(typed)) === typed ? typed : 'wrong';
}

/** Why a record can't be saved yet, in words for the user. */
export function recordProblem(draft: Pick<OfficialRecord, 'status' | 'title' | 'lower_wins'> & { value: number | null; beat: number | null | 'wrong'; day: Day | null | 'wrong' }, today: Day): string | null {
  if (!draft.title.trim()) return 'Give the record a name.';
  if (draft.value === null) return 'Type the mark as a number, such as 82.5 or 1:30.';
  if (draft.day === 'wrong') return 'That day doesn’t exist. Type day, month and year, or leave all three empty.';
  if (draft.status === 'goal') return null;
  if (draft.day && draft.day > today) return 'That day is in the future. Choose “I want to break it” if it’s still to come.';
  if (draft.beat === 'wrong') return 'Type the mark you beat as a number, or leave it empty.';
  if (draft.beat !== null && !isBetter(draft, draft.value, draft.beat)) return 'The mark you beat is as good as yours or better. Check both numbers.';
  return null;
}

/** A saved mark as text for its field. Reading it again gives the same mark. */
export const typedMark = (unit: Unit, value: number | null) => (value === null ? '' : unit === 'seconds' && value >= 60 ? formatMark(unit, value) : String(value));
