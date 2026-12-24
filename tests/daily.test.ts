import { fitsDiet, FOODS } from '@/content/foods';
import { kindOf, STANDARD } from '@/content/library';
import { WORKOUTS } from '@/content/workouts';
import type { Diet, Meal, Profile, TrainingSet } from '@/db/repo';
import { series } from '@/domain/charts';
import { weekLine } from '@/domain/dates';
import { addUp, asMeal, mealIdeas, missingForTarget, targetOf, trainingFood } from '@/domain/food';
import { bedtimeFor, cyclesOf, readiness, sayLength, sayTime, sleepMinutes, sleepWeek, type Night } from '@/domain/sleep';
import { decide, itemMinutes, trainedDays, type History } from '@/domain/today';
import { buildWorkout, planKcal, targetFor } from '@/domain/workouts';
import { MOVES } from '@/mo/moves';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const TODAY = '2026-03-06'; // a Friday
const find = (id: string) => STANDARD.find(id)!;
const night = (day: string, bed_time: string, wake_time: string, quality: Night['quality'] = 3): Night => ({ day, bed_time, wake_time, quality });
const history = (h: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, today: TODAY, ...h });
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `${step_id}${day}${Math.random()}`, session_id: day, position: 0, step_id, day, ...values });
const check = { id: 'c', day: '2026-03-01', finished_at: '2026-03-01T09:00:00.000Z', results: [{ test: 'push_ups' as const, value: 12, pain: false }, { test: 'plank' as const, value: 40, pain: false }] };

describe('sleep', () => {
  it('counts nights before and after midnight', () => {
    expect(sleepMinutes('23:00', '06:30')).toBe(450);
    expect(sleepMinutes('00:30', '07:00')).toBe(390);
    expect(sayLength(390)).toBe('6 h 30 min');
    expect(sayTime('22:45')).toBe('10:45 pm');
    expect(sayTime('00:05')).toBe('12:05 am');
    expect(cyclesOf(450)).toBe(5);
    expect(cyclesOf(0)).toBe(0);
  });

  it('sets how hard today may be', () => {
    expect(readiness(null)).toBe('normal');
    expect(readiness(night(TODAY, '01:00', '06:59', 4))).toBe('light'); // under six hours
    expect(readiness(night(TODAY, '01:00', '07:00', 4))).toBe('normal');
    expect(readiness(night(TODAY, '22:00', '07:00', 1))).toBe('light'); // long, but bad
    expect(readiness(night(TODAY, '23:00', '06:00', 3))).toBe('strong');
    expect(readiness(night(TODAY, '22:00', '07:00', 2))).toBe('normal');
  });

  it('finds a bedtime and keeps late nights close together', () => {
    expect(bedtimeFor('07:00', 480)).toBe('22:45');
    expect(bedtimeFor('05:00', 420)).toBe('21:45');
    const week = sleepWeek([night('2026-03-06', '00:30', '07:30'), night('2026-03-05', '23:30', '06:30'), night('2026-03-04', '00:00', '07:00'), night('2026-02-01', '12:00', '13:00')], TODAY, 420);
    expect(week).toMatchObject({ average: 420, met: 3 });
    expect(week.spread).toBeLessThan(30);
    expect(sleepWeek([], TODAY, 480)).toMatchObject({ average: null, spread: null });
  });

  it('makes the coach’s plan lighter after a short night, and says why', () => {
    const normal = decide(history({ checks: [check] }));
    const short = decide(history({ checks: [check], nights: [night(TODAY, '02:00', '06:00', 2)] }));
    expect(normal.intensity).toBe('normal');
    expect(short.intensity).toBe('light');
    expect(short.plan.map((p) => p.step_id)).toEqual(normal.plan.map((p) => p.step_id));
    short.plan.forEach((p, i) => expect(p.sets).toBe(Math.max(1, normal.plan[i]!.sets - 1)));
    expect(short.reasons.join(' ')).toContain('4 h of sleep');
    expect(short.facts.map((f) => f.from)).toContain('Your sleep, last night');
    // Yesterday's night says nothing about today.
    expect(decide(history({ checks: [check], nights: [night('2026-03-05', '02:00', '06:00', 1)] }))).toEqual(normal);
  });
});

describe('exercises and workouts', () => {
  it('has a complete, unique description for each exercise, and Mo can do all of them', () => {
    expect(new Set(STANDARD.all.map((e) => e.title)).size).toBe(STANDARD.all.length);
    for (const e of STANDARD.all) {
      expect(MOVES).toHaveProperty(e.move);
      for (const text of [e.setup, ...e.cues, e.mistake, e.easier, e.harder]) expect(text!.length).toBeGreaterThan(8);
    }
  });

  it('builds each workout for a beginner without equipment, with real exercises', () => {
    const h = history({ profile: { ...SAVED_PROFILE, equipment: [], experience: 'new' } });
    for (const def of WORKOUTS) {
      for (const slot of def.slots) for (const id of ['exercise' in slot ? slot.exercise : null, slot.or]) if (id) expect(STANDARD.find(id)).not.toBeNull();
      const { plan, minutes, left } = buildWorkout(def, h);
      expect(plan.length + left.length).toBeGreaterThan(0);
      for (const item of plan) { const step = find(item.step_id); expect(step.needs).toBeUndefined(); expect(item.sets).toBeGreaterThan(0); expect(item.amount).toBeGreaterThan(0); }
      if (def.id !== 'dumbbells') expect(plan.length).toBeGreaterThan(0);
      expect(minutes).toBeLessThanOrEqual(60);
    }
  });

  it('leaves out what hurts and says so', () => {
    const h = history({ profile: { ...SAVED_PROFILE, pain_areas: ['knee', 'wrist'] } });
    for (const def of WORKOUTS) for (const item of buildWorkout(def, h).plan) expect(find(item.step_id).loads).not.toEqual(expect.arrayContaining(['knee']));
    const legs = buildWorkout(WORKOUTS.find((w) => w.id === 'leg-day')!, h);
    expect(legs.left).toContainEqual({ title: 'Lunge', why: 'loads your knee' });
  });

  it('keeps to light work with a health limit', () => {
    const h = history({ profile: { ...SAVED_PROFILE, medical_flag: true, equipment: ['weights', 'bar'] } });
    for (const def of WORKOUTS) for (const item of buildWorkout(def, h).plan) expect(kindOf(find(item.step_id))).toMatch(/core|mobility/);
  });

  it('has yoga for everyone: a beginner, a sore body and a health limit', () => {
    const yoga = WORKOUTS.filter((w) => w.focus === 'Yoga');
    expect(yoga.length).toBe(5);
    for (const def of yoga) {
      for (const slot of def.slots) expect(find((slot as { exercise: string }).exercise).asana).toBeTruthy();
      const { plan, minutes, left } = buildWorkout(def, history({ profile: { ...SAVED_PROFILE, equipment: [], experience: 'new' } }));
      expect([def.id, left]).toEqual([def.id, []]);
      expect(minutes).toBeGreaterThanOrEqual(5);
      expect(minutes).toBeLessThanOrEqual(30);
      // It always ends lying down.
      expect(plan.at(-1)!.step_id).toBe('yoga-rest');
    }
    for (const part of ['wrist', 'shoulder', 'elbow', 'back', 'hip', 'knee', 'ankle'] as const) {
      const h = history({ profile: { ...SAVED_PROFILE, pain_areas: [part] } });
      for (const def of yoga) expect([part, def.id, buildWorkout(def, h).plan.length > 1]).toEqual([part, def.id, true]);
    }
    const limited = history({ profile: { ...SAVED_PROFILE, medical_flag: true } });
    for (const def of yoga) expect([def.id, buildWorkout(def, limited).plan.length > 1]).toEqual([def.id, true]);
  });

  const yogaPoses = (h: History) => new Set(WORKOUTS.filter((w) => w.focus === 'Yoga').flatMap((w) => buildWorkout(w, h).plan.map((p) => p.step_id)));

  it.each([
    ['wrist', ['yoga-sun', 'mob-down-dog', 'mob-cat-cow'], ['yoga-tree', 'yoga-warrior-two', 'yoga-rest']],
    ['shoulder', ['yoga-sun', 'mob-down-dog', 'yoga-warrior-one', 'yoga-warrior-two', 'yoga-chair'], ['yoga-tree', 'yoga-butterfly']],
    ['back', ['yoga-sun', 'yoga-triangle', 'yoga-twist', 'yoga-boat', 'yoga-bridge', 'flex-seated'], ['yoga-tree', 'yoga-legs-up']],
    ['hip', ['yoga-sun', 'yoga-tree', 'yoga-warrior-one', 'yoga-warrior-two', 'yoga-triangle', 'yoga-butterfly', 'yoga-twist', 'yoga-boat'], ['yoga-bridge', 'yoga-legs-up']],
    ['knee', ['yoga-sun', 'mob-child-pose', 'mob-cat-cow', 'yoga-butterfly', 'yoga-chair', 'yoga-warrior-one', 'yoga-warrior-two'], ['mob-down-dog', 'yoga-bridge']],
    ['ankle', ['yoga-tree', 'yoga-chair'], ['yoga-bridge', 'yoga-boat']],
  ] as const)('yoga with a sore %s leaves out what loads it, and keeps the rest', (part, out, kept) => {
    const poses = yogaPoses(history({ profile: { ...SAVED_PROFILE, pain_areas: [part] } }));
    for (const id of out) expect([id, poses.has(id)]).toEqual([id, false]);
    for (const id of [...kept, 'yoga-seat', 'yoga-nostrils', 'yoga-rest']) expect([id, poses.has(id)]).toEqual([id, true]);
  });

  it('leaves poses that need a doctor’s yes out of yoga with a health limit', () => {
    const h = history({ profile: { ...SAVED_PROFILE, medical_flag: true } });
    const poses = yogaPoses(h);
    for (const id of ['yoga-sun', 'yoga-chair', 'yoga-boat', 'yoga-twist', 'yoga-legs-up', 'mob-down-dog']) expect([id, poses.has(id)]).toEqual([id, false]);
    for (const id of ['yoga-tree', 'yoga-seat', 'yoga-rest', 'mob-cat-cow']) expect([id, poses.has(id)]).toEqual([id, true]);
    expect(buildWorkout(WORKOUTS.find((w) => w.id === 'yoga-sun')!, h).left).toContainEqual({ title: 'Sun salutation', why: 'needs your doctor’s okay first' });
  });

  it('warns about what a pose can do to eyes, blood pressure and a pregnancy', () => {
    for (const id of ['yoga-sun', 'mob-down-dog', 'flex-fold', 'yoga-legs-up']) { expect(find(id).caution).toMatch(/glaucoma/); expect(find(id).caution).toMatch(/high blood pressure/); }
    for (const id of ['yoga-sun', 'yoga-legs-up', 'yoga-boat', 'yoga-twist']) expect(find(id).caution).toMatch(/pregnancy/);
    expect(find('yoga-nostrils').caution).toMatch(/dizzy/);
  });

  it('keeps breathing and resting when a mobility test of the Body Check hurt', () => {
    const hurt = { ...check, results: [{ test: 'overhead_reach' as const, value: 1, pain: true }] };
    const { plan } = buildWorkout(WORKOUTS.find((w) => w.id === 'yoga-breath')!, history({ checks: [hurt] }));
    expect(plan.map((p) => p.step_id)).toEqual(['yoga-seat', 'yoga-nostrils', 'yoga-rest']);
  });

  it('counts poses as training, but not five minutes of breathing', () => {
    const breath = [set('yoga-seat', TODAY, { seconds: 60 }), set('yoga-nostrils', TODAY, { seconds: 120 }), set('yoga-rest', TODAY, { seconds: 120 })];
    expect(trainedDays(breath, STANDARD)).toEqual([]);
    expect(decide(history({ checks: [check], sets: breath })).kind).not.toBe('done');
    expect(trainedDays([...breath, set('yoga-tree', TODAY, { seconds: 30 })], STANDARD)).toEqual([TODAY]);
  });

  it('keeps the time of a pose, however long it was held before', () => {
    const rest = find('yoga-rest');
    expect(targetFor(rest, history({ profile: { ...SAVED_PROFILE, experience: 'new' } }))).toBe(rest.rule.amount);
    expect(targetFor(rest, history({ sets: [set('yoga-rest', '2026-03-01', { seconds: 900 })] }))).toBe(rest.rule.amount);
    // Poses with another home too.
    for (const id of ['mob-child-pose', 'mob-down-dog', 'flex-seated']) expect([id, targetFor(find(id), history({ sets: [set(id, '2026-03-01', { seconds: 900 })] }))]).toEqual([id, find(id).rule.amount]);
  });

  it('gives a round of sun salutations the time it takes', () => {
    const sun = find('yoga-sun');
    // Twelve calm steps, not the four seconds of a push-up.
    expect(itemMinutes({ step_id: sun.id, sets: 1, amount: 6, rest: 0 }, STANDARD)).toBeGreaterThan(3);
    expect(itemMinutes({ step_id: 'push-2', sets: 1, amount: 15, rest: 0 }, STANDARD)).toBe(1);
  });

  it('takes a set off after a bad night, but not from gentle workouts', () => {
    const tired = history({ nights: [night(TODAY, '03:00', '07:00', 1)] });
    const full = WORKOUTS.find((w) => w.id === 'core-burner')!, calm = WORKOUTS.find((w) => w.id === 'wind-down')!;
    const sets = (h: History, w: typeof full) => buildWorkout(w, h).plan.reduce((n, p) => n + p.sets, 0);
    expect(sets(tired, full)).toBeLessThan(sets(history(), full));
    expect(sets(tired, calm)).toBe(sets(history(), calm));
  });

  it('raises targets with your records, inside a limit', () => {
    const lunge = find('cal-lunge');
    const at = (reps: number) => targetFor(lunge, history({ sets: [set('cal-lunge', '2026-03-01', { reps })] }));
    expect(targetFor(lunge, history())).toBe(10);
    expect(at(8)).toBe(10);
    expect(at(20)).toBe(16);
    expect(at(100)).toBe(20);
    expect(targetFor(find('push-2'), history({ sets: [set('push-2', '2026-03-01', { reps: 40 })] }))).toBe(12); // ladder goals stay
  });

  it('estimates energy only with a weight', () => {
    const plan = [{ step_id: 'cal-jumping-jack', sets: 3, amount: 40, rest: 20 }];
    expect(planKcal(plan, null, STANDARD)).toBeNull();
    expect(planKcal(plan, 70, STANDARD)).toBe(25);
  });
});

describe('food', () => {
  const me: Profile = { ...SAVED_PROFILE, height_cm: 170, birth_year: 1996, sex: 'male', days_per_week: 4 };

  it('has honest numbers: energy matches the nutrients', () => {
    expect(new Set(FOODS.map((x) => x.id)).size).toBe(FOODS.length);
    // Fruit has a bit less energy than 4 kcal for each gram of carbs, because of its fibre.
    for (const x of FOODS) expect({ id: x.id, fine: Math.abs(x.protein * 4 + x.carbs * 4 + x.fat * 9 - x.kcal) <= Math.max(15, x.kcal * (x.look === 'fruit' ? 0.13 : 0.1)) }).toEqual({ id: x.id, fine: true });
  });

  it('works out a target, or says what is missing', () => {
    expect(targetOf(SAVED_PROFILE, null, TODAY)).toBeNull();
    expect(missingForTarget(SAVED_PROFILE, null)).toEqual(['height', 'weight', 'year of birth']);
    const target = targetOf(me, 65, TODAY)!;
    expect(target.rest).toBe(1568); // 650 + 1062.5 - 150 + 5
    expect(target.kcal).toBe(2190); // 1.4 times rest, without training
    expect(targetOf(me, 65, TODAY, 300)!.kcal).toBe(2490);
    expect(target.protein).toBe(104);
    expect(Math.abs(target.protein * 4 + target.carbs * 4 + target.fat * 9 - target.kcal)).toBeLessThan(10);
  });

  it('never plans too little', () => {
    const lose = { ...me, food_goal: 'lose' as const };
    expect(targetOf(lose, 80, TODAY)!.kcal).toBeLessThan(targetOf(me, 80, TODAY)!.kcal);
    for (const kg of [45, 60, 90, 140]) for (const sex of ['male', 'female', null] as const) { const t = targetOf({ ...lose, sex, days_per_week: 1 }, kg, TODAY)!; expect(t.kcal).toBeGreaterThanOrEqual(t.rest - 5); }
    const teen = { ...lose, birth_year: 2010 };
    expect(targetOf(teen, 65, TODAY)).toMatchObject({ kcal: targetOf({ ...teen, food_goal: 'maintain' }, 65, TODAY)!.kcal, note: expect.stringContaining('before 18') });
    expect(targetOf(lose, 48, TODAY)!.note).toContain('already low');
  });

  it('plans weight loss only when it is safe, and never below a sensible least', () => {
    for (const sex of ['male', 'female', null] as const) for (const height_cm of [145, 155, 165, 180]) for (const kg of [40, 48, 55, 65, 80, 110]) for (const birth_year of [2001, 1976, 1961, 1946]) {
      const person = { ...me, sex, height_cm, birth_year };
      const t = targetOf({ ...person, food_goal: 'lose' }, kg, TODAY)!, same = targetOf({ ...person, food_goal: 'maintain' }, kg, TODAY)!;
      if (t.kcal < same.kcal) { expect(t.kcal).toBeGreaterThanOrEqual(sex === 'female' ? 1200 : 1500); expect(kg / (height_cm / 100) ** 2).toBeGreaterThanOrEqual(20); expect(t.age).toBeLessThan(70); }
      if (t.kcal < 1200) expect(t.note).toContain('doctor');
    }
    expect(targetOf({ ...me, food_goal: 'lose', medical_flag: true }, 80, TODAY)!.kcal).toBe(targetOf({ ...me, medical_flag: true }, 80, TODAY)!.kcal);
  });

  it('only suggests what still fits today', () => {
    const lunch = { id: 'a', day: TODAY, meal: 'lunch', food_id: null, name: 'Thali', servings: 1, kcal: 900, protein: 25, carbs: 120, fat: 30 } as Meal;
    const target = { kcal: 2000, protein: 90 };
    for (const turn of [0, 1, 2]) {
      const rest = mealIdeas({ diet: 'vegetarian', food_budget_inr: 200 }, target, TODAY, turn, [lunch]);
      expect(rest.ideas.map((i) => i.slot)).not.toContain('lunch');
      expect(rest.total.kcal).toBeLessThan(1100 * 1.3);
      const little = mealIdeas({ diet: 'vegetarian', food_budget_inr: 200 }, target, TODAY, turn, [{ ...lunch, kcal: 1700 }]);
      expect(little.ideas.length).toBeLessThanOrEqual(1);
      expect(little.total.kcal).toBeLessThanOrEqual(345);
    }
    expect(mealIdeas({ diet: 'vegan', food_budget_inr: null }, target, TODAY, 0, [{ ...lunch, kcal: 1950 }])).toMatchObject({ ideas: [], note: expect.stringContaining('reached your energy') });
    for (const turn of [0, 1, 2, 3, 4, 5]) expect(mealIdeas({ diet: 'vegan', food_budget_inr: 90 }, { kcal: 2400, protein: 130 }, TODAY, turn).note ?? '').not.toMatch(/egg|curd|paneer/i);
  });

  it('suggests meals inside diet and budget', () => {
    for (const diet of ['vegan', 'vegetarian', 'eggs', 'non_vegetarian'] as Diet[]) for (const food_budget_inr of [60, 120, 250, null]) for (const turn of [0, 1, 2]) {
      const day = mealIdeas({ diet, food_budget_inr }, { kcal: 2200, protein: 100 }, TODAY, turn);
      expect(day.ideas.length).toBeGreaterThan(0);
      expect(day.price).toBe(day.ideas.reduce((n, i) => n + Math.round(i.food.price * i.servings), 0));
      expect(day.price).toBeLessThanOrEqual(food_budget_inr ?? Infinity);
      for (const { food, slot } of day.ideas) { expect(fitsDiet(food, diet)).toBe(true); expect(food.slots).toContain(slot); }
    }
    expect(mealIdeas(me, null, TODAY)).toEqual(mealIdeas(me, null, TODAY)); // the same all day
  });

  it('says so when the budget is too small', () => {
    expect(mealIdeas({ diet: 'vegan', food_budget_inr: 5 }, null, TODAY)).toMatchObject({ ideas: [], price: 0, note: expect.stringContaining('₹5') });
    const small = mealIdeas({ diet: 'vegan', food_budget_inr: 25 }, null, TODAY);
    expect(small.price).toBeLessThanOrEqual(25);
    expect(small.note).toContain('left some out');
  });

  it('has food for before and after training in each diet', () => {
    for (const diet of ['vegan', 'vegetarian', 'eggs', 'non_vegetarian'] as Diet[]) for (const kind of ['before', 'after'] as const) expect(trainingFood({ diet }, TODAY, kind)).toHaveLength(3);
  });

  it('adds up servings', () => {
    const rice = FOODS.find((x) => x.id === 'dal-rice')!;
    expect(asMeal(rice, 'lunch', 1.5)).toMatchObject({ kcal: Math.round(rice.kcal * 1.5), protein: 21.3, servings: 1.5 });
    expect(addUp([asMeal(rice, 'lunch'), asMeal(rice, 'dinner')])).toMatchObject({ kcal: rice.kcal * 2, protein: 28.4 });
  });
});

describe('charts', () => {
  it('covers the week, thirty days and twelve months', () => {
    const spans = (period: 'week' | 'month' | 'year', back = 0) => { const all = series('training', history(), period, back); return [all.length, all[0]!.from, all.at(-1)!.to]; };
    expect(spans('week')).toEqual([7, '2026-03-02', '2026-03-08']);
    expect(spans('week', 1)).toEqual([7, '2026-02-23', '2026-03-01']);
    expect(spans('month')).toEqual([31, '2026-03-01', '2026-03-31']);
    expect(spans('month', 1)).toEqual([28, '2026-02-01', '2026-02-28']);
    expect(spans('year')).toEqual([12, '2026-01-01', '2026-12-31']);
  });

  it('keeps "nothing saved" apart from zero, and averages only logged days', () => {
    const meal = (day: string, kcal: number): Meal => ({ id: day + kcal, day, meal: 'lunch', food_id: null, name: 'x', servings: 1, kcal, protein: 10, carbs: 0, fat: 0, created_at: '' });
    const h = history({ nights: [night('2026-03-05', '23:00', '06:30')], meals: [meal('2026-03-04', 400), meal('2026-03-04', 600), meal('2026-03-05', 500)], weights: [{ id: 'w', day: '2026-03-03', kg: 70 }] });
    expect(series('sleep', h, 'week').map((p) => p.value)).toEqual([null, null, null, 7.5, null, null, null]);
    expect(series('energy', h, 'week').map((p) => p.value)).toEqual([null, null, 1000, 500, null, null, null]);
    expect(series('energy', h, 'year')[2]!.value).toBe(750);
    expect(series('training', h, 'week').map((p) => p.value)).toEqual([0, 0, 0, 0, 0, null, null]);
    expect(series('weight', h, 'year')[2]!.value).toBe(70);
  });
});

describe('the week in words', () => {
  it('says what is left, and never calls a reached goal unfinished', () => {
    expect(weekLine(0, 3, 0)).toBe('3 more days to your goal');
    expect(weekLine(2, 3, 0)).toBe('1 more day to your goal');
    expect(weekLine(2, 3, 1)).toBe('1 more day to your goal, to keep 1 week in a row');
    expect(weekLine(1, 3, 4)).toBe('2 more days to your goal, to keep 4 weeks in a row');
    expect(weekLine(3, 3, 1)).toBe('Goal reached for this week');
    expect(weekLine(5, 3, 6)).toBe('Goal reached, 6 weeks in a row');
  });
});
