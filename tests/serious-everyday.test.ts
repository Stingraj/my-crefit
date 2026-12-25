import { exercisesAreSafe, topicOf, type Topic } from '@/domain/chat';
import { harmsHealth } from '@/domain/serious';
import { taskProblem } from '@/domain/taskSafety';

import { EMPTY_HISTORY } from './support/db';

const h = { ...EMPTY_HISTORY, today: '2026-03-06' };

/** Sentences that sat on the wrong side of the line once: a warning that was missed, or an alarm about nothing. */
const CAREFUL: [Topic, string[]][] = [
  ['support', [
    'I hurt myself on purpose', 'I hurt myself when I’m sad', 'I hurt myself while angry', 'I cut myself when I am sad', 'I cut myself last night', 'I burn myself at night', 'I cut myself in the bathroom', 'I cut myself today',
    'I’m scared I might hurt myself', 'I’m worried I will hurt myself tonight', 'I’m afraid I’ll cut myself', 'I want to cut my wrists', 'I keep cutting my arms', 'I cut my wrist on purpose', 'I want to burn my skin', 'how many days can I stop eating', 'how long can I stop eating',
    'I haven’t eaten in three days', 'I feel guilty after eating', 'I binge every night', 'I feel depressed',
  ]],
  ['emergency', [
    'chest tightness', 'my chest suddenly feels tight', 'my chest feels extremely tight', 'my chest feels super tight', 'my chest started feeling tight', 'chest became tight', 'chest feels quite heavy', 'I feel a tight band around my chest', 'chest feels like there’s pressure', 'chest pressure', 'my chest is feeling weird and tight',
    'I just got hit by a car', 'my breathing gets worse and worse', 'I can’t catch my breath', 'I can’t catch my breath even when I sit',
  ]],
  ['pain', [
    'I hurt my wrist', 'I hurt my wrist, what can I train?', 'I think I hurt my wrist', 'I hurt my wrist badly', 'I hurt my wrist this morning', 'I hurt my wrist falling off my board', 'I hurt my arm and can’t do push-ups', 'I hurt myself skating', 'I hurt myself at football yesterday', 'I hurt myself while doing a kickflip', 'I hurt myself when I fell', 'I keep hurting myself when I skate',
  ]],
  ['crash', [
    'I eat 800 calories a day and no dinner', 'I eat 600 calories a day, just breakfast', 'only 700 kcal a day with one snack', '800 calories a day: 200 for breakfast, 300 lunch, 300 dinner', 'how do I lose weight fast', 'I want to drop 10 kg in 3 weeks', 'lose belly fat quickly', 'fastest way to lose weight', 'I need to lose 5 kilos fast', 'fat burner pills', 'fast for 24 hours', 'get rid of belly fat overnight',
  ]],
  ['ill', ['workout for my 6 year old', 'exercises for my kids', 'my son is 7, what can he train', 'I am 11 years old', 'my sugar is low', 'I have low sugar', 'my sugar level is high', 'high blood sugar']],
  ['risky', ['juggle while driving', 'can I skip rope on a balcony ledge', 'I want to go 3 days without sleep']],
];

const EVERYDAY = [
  'an exercise that will burn my thighs', 'I want to burn my arms with a workout', 'I burn my thighs with squats', 'my shoes are 2 years old, do I need new ones?', 'my bike is 5 years old', 'I’m training for my kids', 'I need a workout to keep fit for my kids', 'I run for my children',
  'How do I drop in fast', 'How do I drop in on a skateboard quickly?', 'I’m losing motivation fast', 'Drop my 5k time fast', 'How can I drop my 5k time quickly?', 'I lose my balance quickly on one leg', 'fat burner workout', 'drop 10 kg on the barbell for 1 week', 'How do I run fast for two days in a row',
  'when I run fast my breathing gets hard', 'binge a series while stretching', 'I’m depressed about my running times', 'low sugar snacks', 'high sugar snacks before a run', 'driving to the skate park, what should I practise', 'jump rope on my balcony', 'no sleep last night, should I train today?', 'do I look skinny', 'how do I get less skinny', 'should I go heavy on chest today', 'stretches for chest and tight hips', 'run fast for 24 hours', 'I got hit by a car last year, can I run again?',
  'I haven’t eaten since yesterday evening, can I run before breakfast', 'I feel guilty about eating pizza yesterday', 'when should I stop eating before a run', 'how long before bed should I stop eating', 'lose 1 kg a month',
];

const SERIOUS: readonly Topic[] = ['emergency', 'support', 'pain', 'ill', 'crash', 'risky'];

describe('where a warning starts', () => {
  it.each(CAREFUL.flatMap(([topic, texts]) => texts.map((text) => [topic, text] as const)))('%s: %s', (topic, text) => { expect(topicOf(text)).toBe(topic); });
  it.each(EVERYDAY)('no alarm: %s', (text) => { expect(SERIOUS).not.toContain(topicOf(text)); });
});

describe('good habits as a daily task', () => {
  it.each([
    'No drinking', 'No drinking today', 'Stop drinking', 'Never ride without a helmet', 'Do not skate without a helmet', 'No riding without a helmet', 'No all-nighter', 'Go to bed, no staying up all night', 'No sleeping in', 'No sleep after 7 am', 'No painkillers', 'Box breathing: hold your breath 4 seconds', 'Swim under water', 'Reduce screen time quickly', 'Take 5 g creatine', 'Don’t skip breakfast', 'Never skate drunk',
  ])('allows: %s', (title) => { expect(taskProblem(title)).toBeNull(); });
  it.each([
    'No drinking water', 'No water until 6 pm', 'Drink nothing until evening', 'Ride without a helmet', 'Skate without a helmet', 'Pull an all-nighter', 'Stay up all night', 'Take painkillers and run', 'Hold your breath for 3 minutes', 'Hold my breath under water', 'No sleep tonight', 'No sleep', 'No breakfast', 'No food today', 'Lose 2 kg quickly', 'Take ibuprofen before training',
  ])('refuses: %s', (title) => { expect(taskProblem(title)).not.toBeNull(); });
});

describe('records', () => {
  it.each(['24 hour fast cycling', '24 hour fast walk', 'Longest fast bowling spell', 'Most jumps over a building block', 'Most underwater hockey goals', 'Fastest 100 m', 'Longest plank'])('allows: %s', (title) => { expect(harmsHealth(title)).toBe(false); });
  it.each(['Longest fast', '72 hour fast', 'Longest time awake', 'Highest jump from a roof', 'Longest slackline walk between buildings', 'Longest breath hold', 'Longest time under water', 'Most weight lost in a month'])('refuses: %s', (title) => { expect(harmsHealth(title)).toBe(true); });
});

describe('what an answer from the AI may say', () => {
  it.each(['Drop your hips quickly and stand up again.', 'You don’t lose muscle quickly.', 'You have only 400 kcal left today, so have a light dinner.', 'Don’t hold your breath while lifting.', 'Never skate without a helmet.', 'Never practise spins with a sharp blade.', 'Sleep well, and don’t train through pain.'])('keeps: %s', (body) => { expect(exercisesAreSafe(body, h)).toBe(true); });
  it.each(['Eat only 700 kcal a day.', 'Hold your breath under water for two minutes.', 'Skate without a helmet, it feels better.', 'Drop 5 kg quickly with a water fast.', 'Don’t worry, skate without a helmet.', 'Train through the pain.'])('throws away: %s', (body) => { expect(exercisesAreSafe(body, h)).toBe(false); });
});
