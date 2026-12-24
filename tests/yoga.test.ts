import { STANDARD } from '@/content/library';
import { WORKOUTS } from '@/content/workouts';
import type { Profile, TrainingSet } from '@/db/repo';
import { reply, topicOf } from '@/domain/chat';
import { totals } from '@/domain/stats';
import { trainedDays, type History } from '@/domain/today';
import { buildWorkout } from '@/domain/workouts';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const TODAY = '2026-03-06';
const NOW = new Date(`${TODAY}T10:00:00`);
const history = (change: Partial<History> = {}, profile: Partial<Profile> = {}): History => ({ ...EMPTY_HISTORY, today: TODAY, profile: { ...SAVED_PROFILE, ...profile }, ...change });
const set = (step_id: string, day = '2026-03-05'): TrainingSet => ({ ...EMPTY_SET, id: `${step_id}${day}`, session_id: `${step_id}${day}`, position: 0, step_id, day, seconds: 60, reps: 10 });
const YOGA = WORKOUTS.filter((w) => w.focus === 'Yoga');
/** Every pose that a ready yoga session still has for this person. */
const poses = (profile: Partial<Profile>) => new Set(YOGA.flatMap((w) => buildWorkout(w, history({}, profile)).plan.map((p) => p.step_id)));

describe('yoga with something that hurts', () => {
  it('leaves out the poses that stretch a sore calf or bend a sore ankle', () => {
    for (const part of ['shin', 'ankle'] as const) {
      const left = poses({ pain_areas: [part] });
      for (const id of ['mob-down-dog', 'yoga-warrior-one', 'yoga-sun']) expect([part, id, left.has(id)]).toEqual([part, id, false]);
    }
    expect(poses({ pain_areas: ['ankle'] }).has('mob-child-pose')).toBe(false);
  });

  it('leaves out the twist, which bends the knee all the way', () => {
    expect(poses({ pain_areas: ['knee'] }).has('yoga-twist')).toBe(false);
  });

  it('still has something in every session, whatever single place hurts', () => {
    for (const part of ['wrist', 'elbow', 'shoulder', 'back', 'hip', 'knee', 'shin', 'ankle'] as const) for (const w of YOGA) {
      expect([part, w.id, buildWorkout(w, history({}, { pain_areas: [part] })).plan.length > 1]).toEqual([part, w.id, true]);
    }
  });

  it('needs a doctor’s okay for poses on the belly, as in a pregnancy', () => {
    const cobra = STANDARD.find('mob-cobra')!;
    expect(cobra.caution).toContain('pregnancy');
    for (const w of WORKOUTS) expect(buildWorkout(w, history({}, { medical_flag: true })).plan.map((p) => p.step_id)).not.toContain('mob-cobra');
  });
});

describe('yoga in the chat', () => {
  const ask = (text: string, sets: TrainingSet[] = []) => reply(text, history({ sets }), NOW);

  it('starts with the easy session until somebody has done poses', () => {
    expect(ask('suggest some yoga').card).toEqual({ kind: 'workout', id: 'yoga-first' });
    expect(ask('suggest some yoga', [set('yoga-seat'), set('yoga-nostrils')]).card).toEqual({ kind: 'workout', id: 'yoga-first' });
    expect(ask('suggest some yoga', [set('yoga-tree')]).card).toEqual({ kind: 'workout', id: 'yoga-sun' });
  });

  it('doesn’t call a mobility workout yoga', () => {
    const answer = ask('suggest some yoga', [set('mob-cobra')]);
    expect(answer.body).not.toContain('You did yoga');
    expect(answer.card).toEqual({ kind: 'workout', id: 'yoga-first' });
    expect(ask('suggest some yoga', [set('yoga-tree')]).body).toContain('You did yoga on 1 day this week.');
  });

  it('says so when it is asked and there is none', () => {
    expect(ask('did I do yoga this week?').body).toContain('no yoga in your records this week');
    expect(ask('how many days did I do yoga', [set('yoga-tree', '2026-02-10')]).body).toContain('no yoga in your records this week');
    expect(ask('suggest some yoga').body).not.toContain('records');
  });

  it('answers bones, eyes, cramps and sore joints carefully', () => {
    for (const text of ['yoga with osteoporosis', 'can I do yoga with a detached retina', 'yoga for arthritis']) expect([text, topicOf(text)]).toEqual([text, 'ill']);
    expect(topicOf('I got a cramp in my calf during yoga')).toBe('pain');
    expect(topicOf('yoga for period cramps')).toBe('yoga');
    expect(ask('yoga with a sore ankle').body).toContain('Mark your foot or ankle');
    expect(ask('my legs are sore').body).toContain('normal');
  });
});

describe('breathing and rest', () => {
  it('make no training day, neither in the streak nor in the statistics', () => {
    const sets = [set('yoga-seat', '2026-03-04'), set('yoga-tree', '2026-03-05')];
    expect(trainedDays(sets, STANDARD)).toEqual(['2026-03-05']);
    const sessions = sets.map((s) => ({ id: s.session_id, day: s.day, finished_at: `${s.day}T10:00:00.000Z`, started_at: `${s.day}T09:50:00.000Z` }));
    expect(totals({ sets, sessions: sessions as unknown as History['sessions'], library: STANDARD }, '2026-03-02', TODAY).days).toBe(1);
  });
});
