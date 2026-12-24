import { addDays, fromDay, toDay, weekdayIndex, weekOf, type Day } from './dates';
import { currentChallenge, lastDay } from './challenge';
import { bedtimeFor, sayLength, sayTime, toMinutes, toTime } from './sleep';
import { attemptSoon } from './officialRecords';
import { runToday } from './runPlan';
import { decide, trainedDays, type History } from './today';

export type ReminderKind = 'train' | 'challenge' | 'water' | 'bed';
/** What the user turned on, on this phone. Days are 0 for Monday to 6 for Sunday. */
export type ReminderSettings = { train: { on: boolean; at: string; days: number[] }; challenge: { on: boolean; at: string }; water: { on: boolean }; bed: { on: boolean } };
export type Reminder = { id: string; kind: ReminderKind; at: Date; title: string; body: string; /** The screen it opens. */ url: string };

const SPREAD: Record<number, number[]> = { 1: [5], 2: [1, 5], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
export const startSettings = (daysPerWeek: number): ReminderSettings => ({
  train: { on: false, at: '18:00', days: SPREAD[Math.min(7, Math.max(1, daysPerWeek))]! }, challenge: { on: false, at: '20:30' }, water: { on: false }, bed: { on: false },
});
export const anyOn = (s: ReminderSettings | null) => !!s && (['train', 'challenge', 'water', 'bed'] as const).some((k) => s[k].on);

/** Reminders are planned for a week. Whoever doesn't open the app for that long is left in peace. */
export const AHEAD = 7;
export const WATER_TIMES = ['11:00', '14:00', '17:00', '20:00'] as const;
/** Minutes between the reminder and the bedtime. */
export const WIND_DOWN = 30;

const TRAIN = [
  ['Ready when you are', 'Ten minutes count too.'],
  ['Shall we move?', 'Tell me how you slept, and I’ll pick what fits.'],
  ['It’s your training time', 'Do the first two minutes, and stop after that if you want.'],
] as const;
const WATER = [['Water break', 'Have a glass, then tap here to log it.'], ['Thirsty?', 'A glass now helps you train and think.']] as const;

/** A time on a day, on the clock of this phone. */
function moment(day: Day, time: string): Date {
  const at = fromDay(day);
  at.setHours(0, toMinutes(time), 0, 0);
  return at;
}

/** Whether Today would say to rest on that day, as far as it is known now. A planned run is still a reason to remind, but not right before a record attempt. */
function restsOn(day: Day, h: History): boolean {
  const then = { ...h, today: day };
  return decide(then).kind === 'rest' && (!!attemptSoon(then) || !runToday(then)?.due);
}

/**
 * All reminders from now on. It is worked out again whenever something is saved or the app opens,
 * so nobody is reminded of what they already did. `busy` is while a session or a recording is open.
 */
export function planReminders(s: ReminderSettings, h: History, now: Date, busy = false): Reminder[] {
  const { profile, today } = h;
  const out: Reminder[] = [];
  const add = (id: string, kind: ReminderKind, day: Day, time: string, title: string, body: string, url: string) => {
    const at = moment(day, time);
    if (at > now) out.push({ id: `${kind}-${id}`, kind, at, title, body, url });
  };
  const trained = trainedDays(h.sets, h.library);
  const running = currentChallenge(h.challenges, h);
  const drunk = h.water.find((w) => w.day === today)?.ml ?? 0;
  const bed = bedtimeFor(profile.wake_time, profile.sleep_goal_min);

  for (let i = 0; i < AHEAD; i++) {
    const day = addDays(today, i);
    if (s.train.on && s.train.days.includes(weekdayIndex(day))) {
      const reached = weekOf(day).filter((d) => trained.includes(d)).length >= profile.days_per_week;
      const [title, body] = TRAIN[Math.abs(fromDay(day).getDate()) % TRAIN.length]!;
      if (!trained.includes(day) && !reached && !(busy && i === 0) && !restsOn(day, h)) add(day, 'train', day, s.train.at, title, body, '/');
    }
    if (s.challenge.on && running && day >= running.challenge.started_on && day <= lastDay(running.state, today)) {
      const { challenge, state } = running;
      const left = state.tasks.filter((t) => !t.done).length;
      const url = `/challenges/${challenge.id}`;
      // Only numbers: a lock screen is no place for tasks someone wrote for themselves.
      if (i === 0 && !state.todayDone) add(day, 'challenge', day, s.challenge.at, `Day ${state.number} of ${challenge.days}`, `${left} ${left === 1 ? 'thing' : 'things'} left for today. There’s still time.`, url);
      if (i > 0) add(day, 'challenge', day, s.challenge.at, 'Your challenge', 'Tick off today’s tasks before midnight.', url);
    }
    if (s.water.on && (i > 0 || drunk < profile.water_target_ml)) {
      WATER_TIMES.forEach((time, n) => { const [title, body] = WATER[n % WATER.length]!; add(`${day}-${n}`, 'water', day, time, title, body, '/'); });
    }
    // Late in the night, today's reminder is the one for the evening that began yesterday.
    if (s.bed.on) add(day, 'bed', day, toTime(toMinutes(bed) - WIND_DOWN), 'Time to wind down', `In bed by ${sayTime(bed)} gives you ${sayLength(profile.sleep_goal_min)} until ${sayTime(profile.wake_time)}.`, '/sleep');
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** When the next reminder comes, in words. */
export function nextReminder(list: readonly Reminder[], now: Date): string | null {
  const next = list[0];
  if (!next) return null;
  const today = toDay(now), day = toDay(next.at);
  const when = day === today ? 'today' : day === addDays(today, 1) ? 'tomorrow' : `on ${next.at.toLocaleDateString('en-IN', { weekday: 'long' })}`;
  return `${when} at ${sayTime(toTime(next.at.getHours() * 60 + next.at.getMinutes()))}`;
}
