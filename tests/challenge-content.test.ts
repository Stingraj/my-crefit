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
  it.each(['Skip dinner', 'No food after noon', 'No eating after 3 pm', 'Fast', 'Only water', 'Fast for 16 hours', 'Fasting', 'Water fast', 'Under 800 calories', 'Max 1000 kcal', 'Lose 1 kg', 'Burn belly fat', 'Eat less', 'No breakfast', 'No carbs'])('refuses “%s”', (title) => {
    expect(taskProblem(title)).toMatch(/energy/);
  });
  it('answers a cry for help with a number to call', () => { expect(taskProblem('Hurt myself')).toMatch(/14416/); });
  it.each(['No food in bed', 'No eating after 9 pm', 'No sugary drinks', 'No alcohol', 'Cook dinner', 'Eat breakfast', 'Eat fruit', 'Take my tablets', 'Stretch my sore back', 'Walk fast', 'Run fast for 5 minutes', 'A fast walk', 'No fast food', 'Practise guitar', 'Call my mother', 'No meals at my desk', 'Drink only when thirsty'])('allows “%s”', (title) => {
    expect(taskProblem(title)).toBeNull();
  });
});
