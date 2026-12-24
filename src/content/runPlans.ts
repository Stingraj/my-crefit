export type RaceId = '5k' | '10k' | 'half';

/** One planned run. The first four fields are what a session needs to start it. */
export type Workout = {
  step_id: string; sets: 1; amount: number; rest: 0;
  unit: 'seconds' | 'metres'; kind: 'easy' | 'long' | 'hard' | 'race'; title: string; how: string;
};
/** `others` is in order of importance: with fewer running days, the last ones are left out. */
export type PlanWeek = { long: Workout; others: readonly [Workout, Workout, Workout] };
export type RacePlan = { id: RaceId; title: string; metres: number; minDays: number; start: string;
  /** The single run somebody needs from the last six weeks before this plan can begin. */
  ready: number; minAge: number; weeks: readonly PlanWeek[] };

export const MAX_RUN_DAYS = 4;

const metres = (kind: Workout['kind'], step_id: string, title: string, km: number, how: string): Workout => ({ step_id, sets: 1, amount: Math.round(km * 1000), rest: 0, unit: 'metres', kind, title, how });
const easy = (km: number) => metres('easy', 'run-easy', 'Easy run', km, 'Slow enough to talk in full sentences.');
const tempo = (km: number) => metres('hard', 'run-tempo', 'Tempo run', km, 'Warm up slowly, then a pace where you can say only a few words.');
const long = (km: number) => metres('long', 'run-long', 'Long run', km, 'Slow from the start. Walk for a minute whenever you need to.');
const race = (step_id: string, title: string, km: number) => metres('race', step_id, title, km, 'Start slower than feels right. Finish in one go.');

const minutes = (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;
/** Running and walking in turns, planned in minutes because distance doesn't matter yet. */
const walkRun = (kind: 'easy' | 'long', run: number, walk: number, times: number): Workout => ({
  step_id: 'engine-1', sets: 1, amount: (run + walk) * times * 60, rest: 0, unit: 'seconds', kind,
  title: kind === 'long' ? 'Long walk and run' : 'Walk and run', how: `Run ${minutes(run)}, walk ${minutes(walk)}. Do that ${times} times.`,
});
const steady = (total: number): Workout => ({ step_id: 'engine-1', sets: 1, amount: total * 60, rest: 0, unit: 'seconds', kind: 'easy', title: 'Easy run', how: 'Run without stopping, slow enough to talk.' });
const turns = (run: number, walk: number, short: number, longer: number): PlanWeek => {
  const usual = walkRun('easy', run, walk, short);
  return { long: walkRun('long', run, walk, longer), others: [usual, usual, usual] };
};

/** Every fourth week or so is easier. Harder runs come second, so they stay when you run three days. */
export const RACES: Record<RaceId, RacePlan> = {
  '5k': {
    id: '5k', title: 'First 5 km', metres: 5000, minDays: 2, ready: 0, minAge: 0, start: 'You start with short runs and walking in between.',
    weeks: [
      turns(1, 2, 6, 8),
      turns(2, 2, 5, 7),
      turns(3, 2, 4, 6),
      turns(4, 2, 3, 4),
      turns(6, 2, 3, 4),
      turns(9, 1, 2, 3),
      { long: walkRun('long', 15, 1, 2), others: [steady(20), steady(20), steady(20)] },
      { long: race('engine-2', '5 km', 5), others: [steady(20), steady(15), steady(15)] },
    ],
  },
  '10k': {
    id: '10k', title: 'First 10 km', metres: 10_000, minDays: 2, ready: 3000, minAge: 0, start: 'For when you can already run 3 km or more.',
    weeks: [
      { long: long(5), others: [easy(3), easy(3), easy(2.5)] },
      { long: long(6), others: [easy(3), tempo(3), easy(3)] },
      { long: long(7), others: [easy(4), tempo(3), easy(3)] },
      { long: long(5), others: [easy(3), easy(3), easy(2.5)] },
      { long: long(7.5), others: [easy(4), tempo(4), easy(3)] },
      { long: long(8), others: [easy(5), tempo(4), easy(3)] },
      { long: long(9), others: [easy(5), tempo(4), easy(4)] },
      { long: long(6), others: [easy(4), easy(3), easy(3)] },
      { long: race('engine-3', '10 km', 10), others: [easy(3), easy(3), easy(2)] },
    ],
  },
  half: {
    id: 'half', title: 'First half marathon', metres: 21_100, minDays: 3, ready: 5000, minAge: 16, start: 'For when you can already run 5 km or more.',
    weeks: [
      { long: long(10), others: [easy(5), easy(4), easy(3)] },
      { long: long(11), others: [easy(5), tempo(5), easy(4)] },
      { long: long(12), others: [easy(6), tempo(5), easy(4)] },
      { long: long(9), others: [easy(5), easy(4), easy(3)] },
      { long: long(13), others: [easy(6), tempo(5), easy(4)] },
      { long: long(14), others: [easy(7), tempo(6), easy(5)] },
      { long: long(16), others: [easy(7), tempo(6), easy(5)] },
      { long: long(11), others: [easy(5), easy(5), easy(4)] },
      { long: long(17), others: [easy(8), tempo(6), easy(5)] },
      { long: long(18), others: [easy(8), tempo(6), easy(5)] },
      { long: long(13), others: [easy(6), tempo(5), easy(4)] },
      { long: race('engine-5', 'Half marathon', 21.1), others: [easy(4), easy(3), easy(3)] },
    ],
  },
};
