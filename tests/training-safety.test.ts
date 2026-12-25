/** One rule for the whole app: what Today refuses must not come back through an idea, the whole-body session, a record or the AI. */
import { kindOf, STANDARD } from '@/content/library';
import type { TrainingSet } from '@/db/repo';
import { bodyPlan } from '@/domain/body';
import { coachFacts, exercisesAreSafe, numbersAreKnown, reply } from '@/domain/chat';
import { ideas } from '@/domain/combos';
import { addDays } from '@/domain/dates';
import { MEAL_LIMITS, mostServings, tooMuch } from '@/domain/food';
import { attempt, type OfficialRecord } from '@/domain/officialRecords';
import { taskProblem } from '@/domain/taskSafety';
import { decide, type History } from '@/domain/today';
import { allowed } from '@/domain/workouts';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const TODAY = '2026-03-06'; // a Friday
const NOW = new Date('2026-03-06T09:00:00');
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `${step_id}${day}${JSON.stringify(values)}`, session_id: day, position: 0, step_id, day, ...values });
const check = { id: 'c', day: '2026-03-01', finished_at: '2026-03-01T09:00:00.000Z', results: [{ test: 'push_ups' as const, value: 22, pain: false }] };
const GEAR = { ...SAVED_PROFILE, experience: 'regular' as const, days_per_week: 6, equipment: ['bar' as const, 'skateboard' as const, 'weights' as const, 'practice_sword' as const] };
const history = (h: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, checks: [check], today: TODAY, profile: GEAR, ...h });
const ask = (text: string, h?: Partial<History>) => reply(text, history(h), NOW);
const record: OfficialRecord = { id: 'r', title: 'Most push-ups in one go', scope: 'national', organisation: 'Example Book', status: 'goal', step_id: 'push-2', unit: 'count', value: 60, lower_wins: false, beat: null, day: null, note: '', ready: [] };
const HARD = ['push', 'pull', 'legs', 'engine'];
const areaOf = (id: string) => STANDARD.find(id)!.ladder ?? kindOf(STANDARD.find(id)!);

describe('with a health condition', () => {
  const ill = { ...GEAR, medical_flag: true, goals: ['skills' as const, 'skating' as const] as History['profile']['goals'] };
  it('leaves out handstands and the skateboard everywhere, like Today does', () => {
    const sets = ['handstand-1', 'skateboard-1'].map((id) => set(id, '2026-02-01', { seconds: 5, attempts: 5, successes: 1 }));
    for (const id of ['handstand-1', 'skateboard-1', 'sk8-cruise']) expect([id, allowed(STANDARD.find(id)!, history({ profile: ill }))]).toEqual([id, 'is too hard with your health condition']);
    expect(bodyPlan(history({ profile: ill, sets })).plan.filter((p) => /handstand|skateboard|sk8/.test(p.step_id))).toEqual([]);
    for (let turn = 0; turn < 10; turn++) for (const idea of ideas(history({ profile: ill, sets }), turn)) expect(idea.parts.filter((p) => /handstand|skateboard|sk8/.test(p))).toEqual([]);
    expect(allowed(STANDARD.find('bal-juggle')!, history({ profile: ill }))).toBeNull(); // Standing still with three balls is light.
  });
});

describe('before a record attempt', () => {
  it.each([[0, 'today'], [1, 'tomorrow'], [2, 'in 2 days']])('rests when it is %i days away', (days, when) => {
    const h = { official: [{ ...record, day: addDays(TODAY, days) }] };
    const advice = decide(history(h));
    expect(advice.kind).toBe('rest');
    expect(advice.message).toContain(`Your record attempt is ${when}`);
    expect(advice.plan.filter((p) => HARD.includes(areaOf(p.step_id)))).toEqual([]);
    expect(bodyPlan(history(h)).plan.filter((p) => HARD.includes(areaOf(p.step_id)))).toEqual([]);
    for (const idea of ideas(history(h), 0, 12)) expect(idea.parts.filter((p) => ['push', 'pull', 'legs', 'cardio'].includes(kindOf(STANDARD.find(p)!)))).toEqual([]);
  });
  it('trains as usual before that, after it, and for a record that is already held', () => {
    for (const r of [{ day: addDays(TODAY, 3) }, { day: addDays(TODAY, -1) }, { day: TODAY, status: 'held' as const }]) expect(decide(history({ official: [{ ...record, ...r }] })).kind).toBe('train');
  });
});

describe('combo ideas beside a running plan', () => {
  // A long run every Saturday, so Friday is for resting the legs.
  const running = { plans: [{ id: 'p', race: '10k' as const, started_on: '2026-03-02', schedule: [{ from: '2026-03-02', days: [0, 2, 5], long: 5 }], ended_on: null }], goals: [], challenges: [], shoes: [] };
  it('spares the legs the day before the long run', () => {
    const all = Array.from({ length: 8 }, (_, turn) => ideas(history({ running }), turn)).flat();
    expect(all.length).toBeGreaterThan(0);
    for (const idea of all) expect(idea.parts.filter((p) => ['legs', 'cardio'].includes(kindOf(STANDARD.find(p)!)) || STANDARD.find(p)!.ladder === 'engine')).toEqual([]);
  });
});

describe('what to aim for next', () => {
  it('is never less than your best', () => {
    expect(ask('what is my best push-up', { sets: [set('push-2', '2026-03-04', { reps: 40 })] }).body).toMatch(/41 reps/);
    expect(ask('what is my best push-up', { sets: [set('push-2', '2026-03-04', { reps: 40 })] }).body).not.toMatch(/aim for 12/);
    expect(ask('what is my best plank', { sets: [set('core-1', '2026-03-04', { seconds: 120 })] }).body).toMatch(/2:05|125/);
    const session = { id: '2026-03-04', day: '2026-03-04', title: 'Run', plan: [], started_at: '2026-03-04T08:00:00Z', finished_at: '2026-03-04T09:00:00Z', feeling: null, shoe_id: null };
    const far = ask('what is my best run', { sessions: [session], sets: [set('run-easy', '2026-03-04', { metres: 9000, seconds: 3600 })] }).body;
    expect(far).toMatch(/9 km/);
    expect(far).not.toMatch(/aim for/);
  });
  it('says nothing about more while a part hurts', () => {
    const body = ask('what is my best push-up', { sets: [set('push-2', '2026-03-04', { reps: 40 })], profile: { ...GEAR, pain_areas: ['wrist'] } }).body;
    expect(body).toMatch(/loads your wrist/);
    expect(body).not.toMatch(/aim for|41/);
  });
});

describe('explaining an exercise', () => {
  it('says first when it loads what hurts', () => {
    expect(ask('how do I do a push-up', { profile: { ...GEAR, pain_areas: ['wrist'] } }).body).toMatch(/^This loads your wrist/);
    expect(ask('how do I do a push-up').body).not.toMatch(/loads your/);
  });
});

describe('pain in the arm or leg', () => {
  it.each([['bal-juggle', ['wrist', 'elbow', 'shoulder']], ['cal-boxing', ['wrist', 'elbow', 'shoulder']], ['cal-climber', ['hip', 'knee', 'ankle']]] as const)('leaves out %s', (id, parts) => {
    for (const part of parts) expect([part, allowed(STANDARD.find(id)!, history({ profile: { ...GEAR, pain_areas: [part] } }))]).toEqual([part, expect.stringContaining('loads your')]);
  });
});

describe('records nobody should train for', () => {
  it.each(['Longest fast without food', 'Longest time without sleep', 'Longest breath hold under water', 'Most weight lost in a month', 'Most push-ups while drunk'])('does not coach “%s”', (title) => {
    const r = { ...record, title, step_id: null, day: '2026-04-20' };
    const a = attempt(r, history());
    expect(a.stop).toMatch(/I don’t coach this one/);
    expect(a).toMatchObject({ next: null, standing: null });
    expect(ask('prepare me for my record attempt', { official: [r] }).body).not.toMatch(/Build up/);
  });
  it('still coaches skating, juggling and lifting', () => {
    for (const title of ['Longest skate while juggling', 'Heaviest squat', 'Fastest 100 m on a skateboard', 'Most push-ups in 1 minute', 'Longest run in one hour', 'Most sword cuts in a minute', 'Longest handstand', 'Most kickflips in a row']) expect([title, attempt({ ...record, title }, history()).stop]).toEqual([title, null]);
  });
  it('tells the AI why an attempt has to wait', () => {
    expect(coachFacts(history({ official: [{ ...record, day: '2026-04-20' }], profile: { ...GEAR, pain_areas: ['wrist'] } })).join('\n')).toMatch(/Record to break: .*loads your wrist/);
  });
});

describe('answers from the AI', () => {
  const knee = history({ profile: { ...GEAR, pain_areas: ['knee'] } });
  const ill = history({ profile: { ...GEAR, medical_flag: true } });
  it.each(['Go for a short run.', 'Try some jumping.', 'Add box jumps.', 'Do six sprints.', 'Try a pistol.', 'Cycling is a good idea.', 'Go jogging tomorrow.', 'Add lunges.', 'A few squats will help.'])('never sends a sore knee to: %s', (text) => expect(exercisesAreSafe(text, knee)).toBe(false));
  it.each(['A round of HIIT is great.', 'Practise your handstand.', 'Try running today.', 'Swing the sword on your skateboard.', 'Do some sprints.', 'Try heavy lifting.'])('keeps to light work with a health condition: %s', (text) => expect(exercisesAreSafe(text, ill)).toBe(false));
  it.each(['Fast for 3 days to reset.', 'Skip dinner tonight.', 'Take ibuprofen before training.', 'A painkiller will help.', 'Eat under 1000 calories today.', 'Train through the pain.', 'Try creatine, 5 g a day.', 'Drink nothing the day before.'])('never lets this through: %s', (text) => expect(exercisesAreSafe(text, history())).toBe(false));
  it.each(['Do a dead hang today.', 'Well done! Eat, drink and sleep.', 'Sit down and breathe out slowly.', 'You slept well, so keep going.', 'Run easy today, and walk when you need to.', 'Eat dal and rice after training.', 'Take a rest day.', 'A fast walk is fine.', 'Your squat looks strong.'])('lets ordinary advice through: %s', (text) => expect(exercisesAreSafe(text, history())).toBe(true));
  it('knows numbers that are written as words', () => {
    const facts = ['Record. Push-up: 12 reps.', 'Planned: 3 sets of 12 reps Push-up.'];
    expect(numbersAreKnown('Do twenty push-ups.', facts, '')).toBe(false);
    expect(numbersAreKnown('Your best is twenty-five reps.', facts, '')).toBe(false);
    expect(numbersAreKnown('Do six sets.', facts, '')).toBe(false);
    expect(numbersAreKnown('Rest for five minutes.', facts, '')).toBe(false);
    expect(numbersAreKnown('Do three sets of twelve reps.', facts, '')).toBe(true);
    expect(numbersAreKnown('One more thing: the two of us can do it.', facts, '')).toBe(true);
  });
});

describe('sleep and records', () => {
  const night = { day: TODAY, bed_time: '22:30', wake_time: '06:45', quality: 4 as const };
  it('speaks of a record only on a day to train', () => {
    expect(ask('how did I sleep', { nights: [night] }).body).toMatch(/good day to go for a record/);
    const sets = [1, 2, 3, 4].map((n) => set('push-2', addDays(TODAY, -n), { reps: 8 }));
    expect(ask('how did I sleep', { nights: [night], sets }).body).not.toMatch(/record/);
    expect(ask('how did I sleep', { nights: [night], profile: { ...GEAR, pain_areas: ['knee'] } }).body).not.toMatch(/record/);
  });
});

describe('what has waited', () => {
  it('doesn’t claim you keep up when something is only left out for pain', () => {
    const sets = [set('push-2', '2026-01-10', { reps: 8 })];
    expect(ask('what have I neglected', { sets }).body).toMatch(/waited for two weeks or more:/);
    expect(ask('what have I neglected', { sets, profile: { ...GEAR, pain_areas: ['wrist', 'elbow', 'shoulder'] } }).body).toMatch(/left out what hurts/);
  });
});

describe('challenge tasks', () => {
  it.each(['Sleep only 4 hours', 'Sleep 3 hours a night', 'Stay awake all night', 'No sleep', 'Run with a fever', 'Workout while sick', 'Take steroids', 'Drink 10 litres of water', 'Drink 8 liters', 'No water until evening', 'Weigh myself 5 times a day', 'Hold my breath for 5 minutes', 'Skate on the highway', 'No food after 6 pm'])('refuses “%s”', (title) => expect(taskProblem(title)).not.toBeNull());
  it.each(['Sleep 8 hours', 'In bed by 10', 'Drink 3 litres of water', 'Drink 2 L', 'Weigh myself once a week', 'Take my medicine', 'Breathe slowly for 5 minutes', 'Skate for 20 minutes', 'No food after 9 pm', 'Water the plants', 'Wake up at 5', 'No phone in bed', 'Cold shower'])('allows “%s”', (title) => expect(taskProblem(title)).toBeNull());
});

describe('meals', () => {
  const oil = { id: 'x', name: 'Oil', kcal: 5000, protein: 0, carbs: 0, fat: 555 };
  it('stay within what an account can hold', () => {
    expect(mostServings(oil)).toBe(3.5); // 2,000 g of fat are the limit.
    expect(mostServings({ ...oil, kcal: 420, fat: 8 })).toBe(20);
    expect(mostServings({ ...oil, kcal: 0, fat: 0 })).toBe(20);
    expect(tooMuch({ kcal: MEAL_LIMITS.kcal + 1, protein: 0, carbs: 0, fat: 0 })).toBe(true);
    expect(tooMuch({ kcal: 500, protein: 20, carbs: 60, fat: 15 })).toBe(false);
  });
});
