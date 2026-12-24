import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { BodyPart, Equipment } from '@/content/path';
import type { Diet, Experience, Goal, Profile } from '@/db';
import { space } from '@/design/tokens';
import { Button, Card, Choice, Field, Stepper, Text } from '@/design/ui';
import { FOOD_GOALS } from '@/domain/food';

/** The answers a person gives about themselves. Onboarding and Profile share these questions. */
export type Answers = Pick<Profile, 'name' | 'goals' | 'experience' | 'minutes_per_day' | 'days_per_week' | 'equipment' | 'diet' | 'food_budget_inr' | 'pain_areas' | 'medical_flag' | 'height_cm' | 'birth_year' | 'sex' | 'food_goal'> & {
  /** Weight is saved as a record of today, not in the profile. */
  kg: number | null;
};

export const EMPTY_ANSWERS: Answers = {
  name: '', goals: [], experience: 'new', minutes_per_day: 30, days_per_week: 3, equipment: [], diet: 'vegetarian', food_budget_inr: null, pain_areas: [], medical_flag: false,
  height_cm: null, birth_year: null, sex: null, food_goal: 'maintain', kg: null,
};

export const GOALS: { value: Goal; label: string; detail: string }[] = [
  { value: 'strength', label: 'Get stronger', detail: 'Push-ups, pull-ups, squats and beyond' },
  { value: 'skills', label: 'Learn skills', detail: 'Handstands, skateboarding, sword spins' },
  { value: 'running', label: 'Run further or faster', detail: 'From the first kilometre to a half marathon' },
  { value: 'mobility', label: 'Move more freely', detail: 'Deeper squats, open shoulders' },
  { value: 'consistency', label: 'Train regularly', detail: 'Build a habit that lasts' },
];
export const EXPERIENCE: { value: Experience; label: string; detail: string }[] = [
  { value: 'new', label: 'I’m starting out', detail: 'Little or no regular training' },
  { value: 'some', label: 'I train now and then', detail: 'On and off, or coming back' },
  { value: 'regular', label: 'I train every week', detail: 'For six months or longer' },
];
export const EQUIPMENT: { value: Equipment; label: string }[] = [
  { value: 'bar', label: 'Pull-up bar' }, { value: 'skateboard', label: 'Skateboard' }, { value: 'practice_sword', label: 'Practice sword or staff' }, { value: 'weights', label: 'Weights' },
];
export const DIETS: { value: Diet; label: string }[] = [
  { value: 'vegetarian', label: 'Vegetarian' }, { value: 'vegan', label: 'Vegan' }, { value: 'eggs', label: 'Vegetarian with eggs' }, { value: 'non_vegetarian', label: 'Non-vegetarian' },
];
export const PARTS: { value: BodyPart; label: string }[] = [
  { value: 'wrist', label: 'Wrist' }, { value: 'elbow', label: 'Elbow' }, { value: 'shoulder', label: 'Shoulder' }, { value: 'back', label: 'Back' },
  { value: 'hip', label: 'Hip' }, { value: 'knee', label: 'Knee' }, { value: 'shin', label: 'Shin or calf' }, { value: 'ankle', label: 'Foot or ankle' },
];
const BUDGETS = [100, 150, 200, 250, 300, 400];

export const toggle = <T,>(list: readonly T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
export const labelOf = <T,>(options: readonly { value: T; label: string }[], value: T) => options.find((o) => o.value === value)?.label ?? '';

export type QuestionId = 'name' | 'goals' | 'experience' | 'time' | 'equipment' | 'food' | 'body' | 'safety';
type Question = { id: QuestionId; title: string; help?: string; ready?: (a: Answers) => boolean; view: (a: Answers, set: (change: Partial<Answers>) => void) => ReactNode };

export const QUESTIONS: Question[] = [
  { id: 'name', title: 'What should I call you?', ready: (a) => a.name.trim().length > 0,
    help: 'I’ll use it to say hello.',
    view: (a, set) => <Field label="Name" value={a.name} onChangeText={(name) => set({ name })} autoComplete="given-name" autoCapitalize="words" maxLength={80} returnKeyType="done" /> },
  { id: 'goals', title: 'What do you want from training?', help: 'Choose one or more. The coach gives these more time.', ready: (a) => a.goals.length > 0,
    view: (a, set) => <Choice multi options={GOALS} selected={a.goals} onToggle={(v) => set({ goals: toggle(a.goals, v) })} /> },
  { id: 'experience', title: 'How much do you train now?', help: 'There is no wrong answer. Your Body Check sets the level, not this.',
    view: (a, set) => <Choice options={EXPERIENCE} selected={[a.experience]} onToggle={(experience) => set({ experience })} /> },
  { id: 'time', title: 'How much time do you have?', help: 'Pick what you can keep up on a normal week.',
    view: (a, set) => (
      <View style={{ gap: space.xxl, marginTop: space.l }}>
        <Stepper label="minutes a day" unit="minutes a day" value={a.minutes_per_day} step={5} min={10} max={180} onChange={(minutes) => set({ minutes_per_day: Math.round(minutes) })} />
        <Stepper label="days a week" unit="days a week" value={a.days_per_week} min={1} max={7} onChange={(days_per_week) => set({ days_per_week: Math.round(days_per_week) })} />
      </View>
    ) },
  { id: 'equipment', title: 'What do you have?', help: 'Choose nothing if you train with your body only. That is enough to go far.',
    view: (a, set) => <Choice multi options={EQUIPMENT} selected={a.equipment} onToggle={(v) => set({ equipment: toggle(a.equipment, v) })} /> },
  { id: 'food', title: 'How do you eat?', help: 'Meal ideas follow this. The budget is your own target for one day.',
    view: (a, set) => {
      const custom = a.food_budget_inr !== null && !BUDGETS.includes(a.food_budget_inr);
      return (
        <View style={{ gap: space.xl }}>
          <Choice options={DIETS} selected={[a.diet]} onToggle={(diet) => set({ diet })} />
          <View style={{ gap: space.s }}>
            <Text kind="heading">Food budget for one day</Text>
            <Choice columns={3} options={[...BUDGETS.map((n) => ({ value: n, label: `₹${n}` })), { value: -1, label: 'Other' }, { value: 0, label: 'Not now' }]}
              selected={[a.food_budget_inr === null ? 0 : custom ? -1 : a.food_budget_inr]} onToggle={(n) => set({ food_budget_inr: n === 0 ? null : n === -1 ? 350 : n })} />
            {custom ? <Stepper label="rupees a day" unit="rupees a day" value={a.food_budget_inr!} step={10} min={20} max={5000} onChange={(n) => set({ food_budget_inr: Math.round(n) })} /> : null}
          </View>
        </View>
      );
    } },
  { id: 'body', title: 'Do you want an energy target?', help: 'With your height, weight and year of birth I can estimate how much to eat. You can skip this.',
    view: (a, set) => {
      const on = a.height_cm !== null;
      const start = () => set({ height_cm: a.height_cm ?? 165, birth_year: a.birth_year ?? 2000, kg: a.kg ?? 65 });
      return !on ? <Button kind="quiet" title="Enter my numbers" onPress={start} /> : (
        <View style={{ gap: space.l }}>
          <Card style={{ gap: space.xl, paddingVertical: space.xl }}>
            <Stepper label="height" unit="cm tall" value={a.height_cm!} min={120} max={230} onChange={(n) => set({ height_cm: Math.round(n) })} />
            <Stepper label="weight" unit="kg" value={a.kg ?? 65} step={0.5} min={25} max={300} onChange={(kg) => set({ kg })} />
            <Stepper label="year of birth" unit="year of birth" value={a.birth_year ?? 2000} min={1920} max={new Date().getFullYear() - 13} onChange={(n) => set({ birth_year: Math.round(n) })} />
          </Card>
          <View style={{ gap: space.s }}>
            <Text kind="heading">For the formula</Text>
            <Choice columns={3} options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'none', label: 'Skip' }]} selected={[a.sex ?? 'none']} onToggle={(v) => set({ sex: v === 'none' ? null : (v as 'female' | 'male') })} />
            <Text kind="small" tone="soft">The usual formula has one version for each. If you skip this I use the middle.</Text>
          </View>
          <View style={{ gap: space.s }}>
            <Text kind="heading">Your weight</Text>
            <Choice options={FOOD_GOALS} selected={[a.food_goal]} onToggle={(food_goal) => set({ food_goal })} />
          </View>
          <Button kind="text" title="Leave these out" onPress={() => set({ height_cm: null, birth_year: null, sex: null, kg: null, food_goal: 'maintain' })} />
        </View>
      );
    } },
  { id: 'safety', title: 'Anything I should be careful with?', help: 'I leave out exercises that load what hurts. This stays private.',
    view: (a, set) => (
      <View style={{ gap: space.xl }}>
        <Choice multi columns={2} options={PARTS} selected={a.pain_areas} onToggle={(v) => set({ pain_areas: toggle(a.pain_areas, v) })} />
        <View style={{ gap: space.s }}>
          <Text kind="heading">Your health</Text>
          <Text tone="soft">Has a doctor told you to limit exercise, or do you get chest pain, dizziness or fainting when you are active?</Text>
          <Choice columns={2} options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]} selected={[a.medical_flag ? 'yes' : 'no']} onToggle={(v) => set({ medical_flag: v === 'yes' })} />
          {a.medical_flag ? <Text accessibilityLiveRegion="polite">Talk to your doctor before you start. Until you change this answer, I only plan light work.</Text> : null}
        </View>
      </View>
    ) },
];
