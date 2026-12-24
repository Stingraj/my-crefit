/** Training days use the phone's own calendar, so a late session counts for that evening. */
export type Day = string; // YYYY-MM-DD

const pad = (n: number) => String(n).padStart(2, '0');

export function toDay(date: Date): Day {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Noon avoids daylight-saving jumps when adding days. */
export function fromDay(day: Day): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12);
}

export function addDays(day: Day, count: number): Day {
  const date = fromDay(day);
  date.setDate(date.getDate() + count);
  return toDay(date);
}

export function daysBetween(from: Day, to: Day): number {
  return Math.round((fromDay(to).getTime() - fromDay(from).getTime()) / 86_400_000);
}

/** 0 is Monday, 6 is Sunday. */
export function weekdayIndex(day: Day): number {
  return (fromDay(day).getDay() + 6) % 7;
}

export function weekOf(day: Day): Day[] {
  const monday = addDays(day, -weekdayIndex(day));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Weeks in a row, up to this one, with at least `goal` training days. This week only counts once it is reached. */
export function weekStreak(trainedDays: Iterable<Day>, today: Day, goal: number): number {
  const trained = new Set(trainedDays);
  const hits = (day: Day) => weekOf(day).filter((d) => trained.has(d)).length >= Math.max(1, goal);
  let streak = hits(today) ? 1 : 0;
  for (let day = addDays(today, -7); hits(day); day = addDays(day, -7)) streak++;
  return streak;
}

/** What this week's training days mean for the goal, in one line. */
export function weekLine(done: number, goal: number, streak: number): string {
  if (done >= goal) return streak > 1 ? `Goal reached, ${streak} weeks in a row` : 'Goal reached for this week';
  const left = goal - done;
  const more = `${left} more ${left === 1 ? 'day' : 'days'} to your goal`;
  return streak ? `${more}, to keep ${streak} ${streak === 1 ? 'week' : 'weeks'} in a row` : more;
}

export function describeDay(day: Day, today: Day): string {
  const gap = daysBetween(day, today);
  if (gap === 0) return 'today';
  if (gap === 1) return 'yesterday';
  if (gap > 1 && gap < 7) return `${gap} days ago`;
  return fromDay(day).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });
}

/** The same, for use on its own instead of inside a sentence. */
export function dayLabel(day: Day, today: Day): string {
  const text = describeDay(day, today);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}
