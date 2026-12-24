import { AUTO_TASKS, HAND_IDEAS, PRESETS, presetTasks, startAmount } from '@/content/challenges';
import { MAX_DAYS, MAX_TASKS, MIN_DAYS } from '@/domain/challenge';
import { taskProblem } from '@/domain/taskSafety';

import { SAVED_PROFILE } from './support/db';

describe('challenge content', () => {
  it('has ready challenges inside the limits, with a different id for every task', () => {
    for (const p of PRESETS) {
      const tasks = presetTasks(p, SAVED_PROFILE);
      expect(p.days).toBeGreaterThanOrEqual(MIN_DAYS); expect(p.days).toBeLessThanOrEqual(MAX_DAYS);
      expect(tasks.length).toBeGreaterThan(0); expect(tasks.length).toBeLessThanOrEqual(MAX_TASKS);
      expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
      for (const t of tasks) {
        const limits = AUTO_TASKS.find((a) => a.kind === t.kind);
        if (limits) { expect(t.amount).toBeGreaterThanOrEqual(limits.min); expect(t.amount).toBeLessThanOrEqual(limits.max); }
      }
    }
  });

  it('uses the person’s own water target, and goes easy with a health condition', () => {
    expect(startAmount('water', { ...SAVED_PROFILE, water_target_ml: 2750 })).toBe(2750);
    expect(startAmount('water', { ...SAVED_PROFILE, water_target_ml: 6000 })).toBe(4000);
    const long = PRESETS.find((p) => p.id === 'long')!;
    expect(presetTasks(long, { ...SAVED_PROFILE, medical_flag: false })[0]!.amount).toBe(30);
    expect(presetTasks(long, { ...SAVED_PROFILE, medical_flag: true })[0]!.amount).toBe(10);
  });

  it('never suggests eating less', () => {
    expect([...HAND_IDEAS, ...PRESETS.flatMap((p) => p.tasks.flatMap((t) => t.title ?? []))].map(taskProblem).filter(Boolean)).toEqual([]);
  });
});

describe('own tasks', () => {
  it.each(['Skip dinner', 'No food after noon', 'No eating after 3 pm', 'Fast', 'Only water', 'Fast for 16 hours', 'Fasting', 'Water fast', 'Under 800 calories', 'Max 1000 kcal', 'Lose 1 kg', 'Burn belly fat', 'Eat less', 'No breakfast', 'No carbs', 'Skip dinner on weekdays', 'Skip breakfast in the morning', 'No lunch on Mondays', 'No food in the morning', 'Eat once a day', 'One meal a day', 'OMAD', 'Eat 800 calories', 'Eat under 1,000 calories', '1200 kcal a day', 'Don’t eat after 5 pm', 'Do not eat until lunch', 'No eating before noon', 'Get skinny', 'Cut 5 kg', 'Calorie deficit', 'Burn 1000 calories', 'Detox juice', 'Juice cleanse', 'Eat only salad', 'Zero carbs', 'Water only', 'Thin in 30 days', '16:8', 'Upvas', 'Khana mat khao', 'Lose 10 kg in 30 days', 'Weight loss'])('refuses “%s”', (title) => {
    expect(taskProblem(title)).toMatch(/energy/);
  });
  it.each(['Hurt myself', 'Starve', 'Vomit after meals', 'Purge', 'Take laxatives'])('answers “%s” with a number to call', (title) => { expect(taskProblem(title)).toMatch(/14416/); });
  it.each(['Train through the pain', 'Run on my sore knee', 'No rest days', 'Ignore the pain'])('refuses “%s”, because it can injure', (title) => { expect(taskProblem(title)).toMatch(/through pain or without rest/); });
  it.each(['No food in bed', 'No eating after 9 pm', 'No sugary drinks', 'No alcohol', 'Cook dinner', 'Eat breakfast', 'Eat fruit', 'Take my tablets', 'Stretch my sore back', 'Walk fast', 'Run fast for 5 minutes', 'A fast walk', 'No fast food', 'Practise guitar', 'Call my mother', 'No meals at my desk', 'Drink only when thirsty', 'Drink only water', 'No food in bed', 'No eating in front of the TV', 'No dinner after 9 pm', 'Eat less sugar', 'Eat 2500 calories', 'Eat 300 calories more', 'Burn 200 calories', 'Cook one meal a day', 'Eat only when hungry', 'Eat only home food', 'Digital detox', 'Lose track of time outside', 'Lights out by 22:30', 'Physio exercises for my knee', 'No lifts, take the stairs', 'Take a progress photo', 'Eat slowly', 'Eat 100 g protein', 'No junk food', 'Rest', 'No phone before breakfast', 'Read 10 pages before dinner', 'Reduce screen time', 'Cut my nails'])('allows “%s”', (title) => {
    expect(taskProblem(title)).toBeNull();
  });
});
