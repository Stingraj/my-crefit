import { usesSpeed, type Kind } from './track';

const some = (n: number, name: string) => (n ? [`${n} ${name}${n === 1 ? '' : 's'}`] : []);
const sayTime = (seconds: number) => [...some(Math.floor(seconds / 3600), 'hour'), ...some(Math.floor((seconds % 3600) / 60), 'minute'), ...some(seconds % 60, 'second')].join(' ');

/** What the voice says after a full kilometre, from the seconds each one took. */
export function sayKilometre(kind: Kind, splits: readonly number[]): string {
  const last = splits.at(-1)!;
  const time = splits.reduce((a, b) => a + b, 0);
  return `${some(splits.length, 'kilometre')[0]}. Time, ${sayTime(time)}. Last kilometre, ${usesSpeed(kind) ? `${Math.round(3600 / last)} kilometres an hour` : sayTime(last)}.`;
}
