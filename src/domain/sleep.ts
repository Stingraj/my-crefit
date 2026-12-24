import { addDays, type Day } from './dates';

/** 1 bad, 2 okay, 3 good, 4 great. */
export type Quality = 1 | 2 | 3 | 4;
/** One night, saved under the day you woke up. */
export type Night = { day: Day; bed_time: string; wake_time: string; quality: Quality };

export const QUALITIES: { value: Quality; label: string }[] = [
  { value: 1, label: 'Bad' }, { value: 2, label: 'Okay' }, { value: 3, label: 'Good' }, { value: 4, label: 'Great' },
];

const DAY = 1440;
/** People need a while to fall asleep. */
export const FALL_ASLEEP = 15;
export const CYCLE = 90;

export const toMinutes = (time: string) => { const [h, m] = time.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };
export const toTime = (minutes: number) => { const m = ((Math.round(minutes) % DAY) + DAY) % DAY; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

/** "22:45" as people say it: "10:45 pm". */
export function sayTime(time: string): string {
  const m = toMinutes(time), h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** Time in bed. Works before and after midnight: 23:00 to 06:30 and 00:30 to 07:00. */
export const sleepMinutes = (bed: string, wake: string) => (toMinutes(wake) - toMinutes(bed) + DAY) % DAY;

export function sayLength(minutes: number): string {
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** An estimate from length only. A cycle takes about 90 minutes, but it differs from person to person. */
export const cyclesOf = (minutes: number) => Math.max(0, Math.round((minutes - FALL_ASLEEP) / CYCLE));

export type Intensity = 'light' | 'normal' | 'strong';

/** How hard today may be, from last night. Without an entry nothing changes. */
export function readiness(night: Pick<Night, 'bed_time' | 'wake_time' | 'quality'> | null | undefined): Intensity {
  if (!night) return 'normal';
  const minutes = sleepMinutes(night.bed_time, night.wake_time);
  if (minutes < 360 || night.quality === 1) return 'light';
  return minutes >= 420 && night.quality >= 3 ? 'strong' : 'normal';
}

export const bedtimeFor = (wake: string, goal: number) => toTime(toMinutes(wake) - goal - FALL_ASLEEP);

export type SleepWeek = { nights: Night[]; average: number | null; /** How many minutes bedtimes differ from their middle. */ spread: number | null; met: number };

/** The last seven mornings. Averages only count nights that were logged. */
export function sleepWeek(nights: readonly Night[], today: Day, goal: number): SleepWeek {
  const from = addDays(today, -6);
  const mine = nights.filter((n) => n.day >= from && n.day <= today);
  const lengths = mine.map((n) => sleepMinutes(n.bed_time, n.wake_time));
  if (!mine.length) return { nights: mine, average: null, spread: null, met: 0 };
  // Counted from noon, so 23:30 and 00:30 are an hour apart and not twenty-three.
  const beds = mine.map((n) => (toMinutes(n.bed_time) - 720 + DAY) % DAY);
  const middle = beds.reduce((a, b) => a + b, 0) / beds.length;
  return {
    nights: mine,
    average: Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length),
    spread: mine.length < 3 ? null : Math.round(beds.reduce((n, b) => n + Math.abs(b - middle), 0) / beds.length),
    met: lengths.filter((l) => l >= goal - 15).length,
  };
}
