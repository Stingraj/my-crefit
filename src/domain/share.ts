import type { Library } from '@/content/library';
import type { Session, TrainingSet } from '@/db/repo';

import type { Day } from './dates';
import { beats, bestOf, formatBest, setText } from './evidence';
import { sessionMinutes } from './today';

/** One line of a shared activity. */
export type SharedResult = { title: string; detail: string; best: boolean };
/** Everything followers get to see. The server refuses any other field, so nothing private can slip in later. */
export type SharedCopy = { day: Day; title: string; minutes: number; results: SharedResult[] };

const MOST_RESULTS = 40;
const MOST_MINUTES = 10_080; // A week.

/** The copy of a finished session that followers see. No clock time, place, notes, pain or feeling. */
export function shareOf(session: Session, sets: readonly TrainingSet[], library: Library): SharedCopy {
  const mine = sets.filter((s) => s.session_id === session.id);
  const before = sets.filter((s) => s.session_id !== session.id && s.day <= session.day);
  const results = [...new Set(mine.map((s) => s.step_id))].slice(0, MOST_RESULTS).map((id): SharedResult => {
    const step = library.find(id);
    const done = mine.filter((s) => s.step_id === id);
    const count = `${done.length} ${done.length === 1 ? 'set' : 'sets'}`;
    if (!step) return { title: 'Exercise', detail: count, best: false };
    const now = bestOf(step, done);
    const old = bestOf(step, before);
    const detail = step.measure === 'attempts' ? `${done.reduce((n, s) => n + (s.successes ?? 0), 0)} clean of ${done.reduce((n, s) => n + (s.attempts ?? 0), 0)}`
      : done.length === 1 ? setText(step, done[0]!) : now ? `${count}, best ${formatBest(step, now)}` : count;
    return { title: step.title.slice(0, 80), detail: detail.slice(0, 120), best: !!now && !!old && beats(now, old) };
  });
  return { day: session.day, title: session.title.slice(0, 200), minutes: Math.min(MOST_MINUTES, sessionMinutes(session, mine)), results };
}
