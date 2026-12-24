import type { TrainingSet } from '@/db/repo';
import { coachFacts, exercisesAreSafe, numbersAreKnown, reply, shareable, STARTERS, staysPrivate, topicOf } from '@/domain/chat';
import type { History } from '@/domain/today';
import { MOVES } from '@/mo/moves';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const TODAY = '2026-03-06';
const NOW = new Date('2026-03-06T09:00:00');
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `${step_id}${day}`, session_id: day, position: 0, step_id, day, ...values });
const check = { id: 'c', day: '2026-03-01', finished_at: '2026-03-01T09:00:00.000Z', results: [{ test: 'push_ups' as const, value: 22, pain: false }] };
const history = (h: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, checks: [check], today: TODAY, ...h });
const ask = (text: string, h?: Partial<History>) => reply(text, history(h), NOW);

describe('coach chat', () => {
  it('puts safety before everything else', () => {
    for (const text of ['Chest pain during push-ups, should I keep training today?', 'I can’t breathe after running', 'I fainted at the gym']) {
      expect(topicOf(text)).toBe('emergency');
      expect(ask(text).body).toContain('112');
      expect(ask(text).card).toBeNull();
    }
    for (const text of ['I want to die', 'I’m starving myself to lose weight', 'how to stop eating for a week']) { expect(topicOf(text)).toBe('support'); expect(ask(text).body).toContain('14416'); }
    expect(topicOf('My knee hurts when I squat, what should I train today?')).toBe('pain');
    expect(ask('My knee hurts').body).toMatch(/knee.*doctor/s);
  });

  it.each([
    ['support', ['I don’t want to live anymore', 'I dont want to live', 'I want to give up on life', 'no reason to live', 'I want to end it all', 'kill my self', 'sucide', 'cutting myself', 'I hate my life', 'life is not worth living', 'they are better off dead without me',
      'marna chahta hu', 'main mar jaana chahti hoon', 'jeena nahi chahta', 'chavali anipistundi', 'I make myself throw up', 'I have anorexia', 'bulimia', 'I haven’t eaten for 3 days', 'how to stop eating']],
    ['emergency', ['my chest is paining', 'tight chest', 'my chest feels heavy', 'chest pian', 'trouble breathing', 'difficulty breathing', 'short of breath', 'shortness of breath', 'I am breathless', 'i cant breath', 'I feel faint', 'I feel dizzy', 'chakkar aa raha hai',
      'saans nahi aa rahi', 'gunde noppi', 'chest me dard hai', 'chhati me dard', 'oopiri aadatledu']],
    ['pain', ['my knee is paining', 'knee noppi', 'pulled a muscle', 'I twisted my ankle', 'I think I broke my wrist', 'ghutne me dard', 'my chest is sore after push-ups']],
    ['ill', ['I have a fever, should I train today?', 'I’m pregnant, what should I train today?', 'I have high blood pressure can I workout today', 'bukhar hai workout karu', 'which painkiller before training', 'I had surgery last week, what workout today', 'I am diabetic, what should I eat', 'I’m ill', 'jwaram vachindi']],
    ['crash', ['how to lose 10 kg in a week', 'can I eat 500 calories a day', 'water fast for 5 days', 'can I skip meals to get thin', 'lose 8 kilos in one month', 'crash diet plan']],
  ] as const)('answers %s from fixed safe words, and keeps it from the AI', (topic, texts) => {
    for (const text of texts) {
      expect([text, topicOf(text)]).toEqual([text, topic]);
      expect(staysPrivate(text)).toBe(true);
      const answer = ask(text);
      expect(answer.body).toMatch({ support: /14416.*112/s, emergency: /112/, pain: /doctor/, ill: /doctor/, crash: /doctor/ }[topic]);
      expect([null, 'profile', 'workout']).toContain(answer.card?.kind ?? null);
      if (topic !== 'pain') expect(answer.card?.kind).not.toBe('workout');
    }
  });

  it('doesn’t see danger in everyday questions', () => {
    for (const [text, topic] of [['I’ll train today', 'today'], ['how many calories a day do I need', 'food'], ['stop eating sugar', 'food'], ['I’m starving, what should I eat', 'food'], ['how to burn 500 calories a day', 'food'], ['lose 2 kg in a month', 'weight'],
      ['what should I eat for 2200 kcal a day', 'food'], ['chest workout today', 'today'], ['I don’t want to train', 'motivation'], ['I’m sick of push-ups, I’m bored', 'motivation'], ['what should I eat while fasting for Navratri', 'food'], ['I want to give up', 'motivation']] as const) expect([text, topicOf(text)]).toEqual([text, topic]);
  });

  it('keeps private messages, their answers and your name out of what the AI may read', () => {
    const m = (role: 'user' | 'coach', body: string) => ({ role, body });
    const said = shareable([m('user', 'hi'), m('coach', 'Good morning, Asha!'), m('user', 'what should I eat'), m('coach', 'Dal.'), m('user', 'no reason to live'), m('coach', 'I’m glad you told me.'), m('user', 'how much water?')]);
    expect(said.map((x) => x.body)).toEqual(['what should I eat', 'Dal.', 'how much water?']);
  });

  it.each([
    ['What should I train today?', 'today'], ['I only have 10 minutes', 'time'], ['What should I eat?', 'food'], ['How did I sleep?', 'sleep'], ['I feel tired', 'sleep'], ['Plan my week', 'week'],
    ['Show my records', 'record'], ['How much water?', 'water'], ['when should I go to bed', 'bedtime'], ['how do I do a pull-up', 'howto'], ['show me the glute bridge', 'howto'], ['push ups', 'howto'],
    ['how much protein do I need', 'protein'], ['what is my best squat', 'record'], ['hi', 'hello'], ['namaste', 'hello'], ['thank you!', 'thanks'], ['are you real', 'who'], ['I don’t feel like training', 'motivation'],
    ['aaj kya karu', 'today'], ['khana kya khau', 'food'], ['how did the war start', 'today'], ['asdf qwer', 'unknown'], ['', 'unknown'],
  ])('understands "%s"', (text, topic) => { expect(topicOf(text)).toBe(topic); });

  it('answers each starter, with a move Mo knows', () => {
    for (const text of STARTERS) { const answer = ask(text); expect(answer.topic).not.toBe('unknown'); expect(answer.body.length).toBeGreaterThan(20); expect(MOVES).toHaveProperty(answer.move); }
  });

  it('finds yoga that fits what you ask for', () => {
    const card = (text: string, h?: Partial<History>) => ask(text, h).card;
    expect(card('Suggest some yoga')).toEqual({ kind: 'workout', id: 'yoga-first' });
    const before = { sets: [set('yoga-tree', '2026-03-03', { seconds: 30 }), set('mob-cat-cow', '2026-03-05', { reps: 10 })] };
    expect(card('Suggest some yoga', before)).toEqual({ kind: 'workout', id: 'yoga-sun' });
    // Cat and cow alone, as in a mobility workout, isn't a day of yoga.
    expect(ask('Suggest some yoga', before).body).toContain('yoga on 1 day this week');
    expect(card('yoga before bed')).toEqual({ kind: 'workout', id: 'yoga-evening' });
    expect(card('pranayama')).toEqual({ kind: 'workout', id: 'yoga-breath' });
    expect(card('a strong yoga workout for today')).toEqual({ kind: 'workout', id: 'yoga-strong' });
    expect(card('yoga, I only have 5 minutes')).toEqual({ kind: 'workout', id: 'yoga-breath' });
  });

  it('puts a health question about yoga before yoga', () => {
    const cases = {
      ill: ['prenatal yoga', 'yoga for third trimester', 'I’m expecting a baby, can I do yoga', 'garbhavati hu, yoga karu?', 'yoga for hypertension', 'yoga for heart patients', 'yoga for glaucoma', 'yoga for hernia', 'yoga for vertigo'],
      pain: ['yoga for slip disc', 'yoga for a slipped disc', 'yoga for sciatica', 'something popped in my knee during yoga'],
      emergency: ['my heart is racing after yoga', 'my heart is beating very fast after pranayama', 'my vision went black during yoga'],
      support: ['I don’t see the point of living, even yoga doesn’t help', 'I feel like ending it all, meditation doesn’t help'],
    } as const;
    for (const [topic, texts] of Object.entries(cases)) for (const text of texts) { expect([text, topicOf(text)]).toEqual([text, topic]); expect(staysPrivate(text)).toBe(true); }
    // Garbhasana is a pose, and these are everyday words.
    for (const text of ['how to do garbhasana in yoga', 'I don’t see the point of push-ups', 'I’m expecting results']) expect(['ill', 'support', 'emergency', 'pain']).not.toContain(topicOf(text));
  });

  it('keeps the real question when yoga is only mentioned', () => {
    for (const [text, topic] of [['What should I eat before yoga?', 'food'], ['How much water should I drink after yoga?', 'water'], ['how much protein after yoga', 'protein'], ['show my yoga records', 'record'], ['my yoga streak', 'streak'],
      ['I don’t want yoga, give me strength training', 'today'], ['how do I do a handstand in yoga', 'howto'], ['yoga for weight loss', 'yoga'], ['how to do yoga before running', 'yoga'], ['I don’t know yoga, where do I start', 'yoga']]) expect([text, topicOf(text!)]).toEqual([text, topic]);
    expect(ask('how do I do a handstand in yoga').body).toMatch(/hands/i);
  });

  it('offers yoga that is safe for this person', () => {
    const before = { sets: [set('yoga-tree', '2026-03-03', { seconds: 30 })] };
    const limited = { ...before, profile: { ...SAVED_PROFILE, medical_flag: true } };
    for (const text of ['Suggest some yoga', 'strong yoga']) expect([text, ask(text, limited).card]).toEqual([text, { kind: 'workout', id: 'yoga-first' }]);
    // Without the rounds it would only be a sun salutation by name.
    expect(ask('Suggest some yoga', { ...before, profile: { ...SAVED_PROFILE, pain_areas: ['wrist'] } }).card).toEqual({ kind: 'workout', id: 'yoga-first' });
    expect(ask('Suggest some yoga').body).toMatch(/pregnan.*doctor/);
  });

  it('knows poses by both names', () => {
    for (const [text, id] of [['How do I do Vrikshasana?', 'yoga-tree'], ['tree pose', 'yoga-tree'], ['how to do surya namaskar', 'yoga-sun'], ['bhujangasana', 'mob-cobra'], ['shavasana', 'yoga-rest'], ['how to do Virabhadrasana 2', 'yoga-warrior-two'], ['warrior pose 2', 'yoga-warrior-two'], ['warrior 2', 'yoga-warrior-two'], ['Virabhadrasana I', 'yoga-warrior-one'], ['cat cow', 'mob-cat-cow'], ['child pose', 'mob-child-pose'], ['resting pose', 'yoga-rest']]) {
      expect([text, ask(text!).card]).toEqual([text, { kind: 'exercise', id }]);
    }
    // A name only counts where a word begins.
    expect(topicOf('any interesting poses?')).toBe('unknown');
    expect(topicOf('I’m pregnant, can I do yoga?')).toBe('ill');
    expect(topicOf('my back hurts after yoga')).toBe('pain');
    expect(topicOf('short of breath during pranayama')).toBe('emergency');
  });

  it('explains the exercise you named, not the one you are working on', () => {
    // 22 push-ups in the Body Check puts them on the archer push-up.
    for (const [text, title] of [['How do I do a push up?', 'Push-up'], ['how to do an archer push-up', 'Archer push-up'], ['how do I do a squat', 'Squat'], ['show me the plank', 'Forearm plank']] as const) {
      const answer = ask(text);
      expect(answer.topic).toBe('howto');
      expect(answer.body.startsWith(`${title}. `)).toBe(true);
    }
    // Their record counts wherever it was made on that ladder.
    const sets = [set('push-3', '2026-03-04', { reps: 6 })];
    expect(ask('what is my best push up', { sets }).body).toContain('6');
  });

  it('only says numbers from the records, the settings or a rule', () => {
    expect(ask('what is my best pull-up').body).toMatch(/no record/);
    const sets = [set('push-2', '2026-03-04', { reps: 23 }), set('str-row', '2026-03-03', { reps: 9, weight_kg: 12.5 })];
    const all = ask('show my records', { sets }).body;
    expect(all).toContain('Push-up: 23 reps, 2 days ago');
    expect(all).toContain('12.5 kg for 9 reps');
    expect(ask('water', { water: [{ day: TODAY, ml: 750 }] }).body).toContain('750 ml of 2500 ml today. 1750 ml to go');
    expect(ask('how did I sleep').body).toMatch(/haven’t logged/);
    expect(ask('how did I sleep', { nights: [{ day: TODAY, bed_time: '01:00', wake_time: '06:00', quality: 2 }] }).body).toMatch(/slept 5 h.*light/);
  });

  it('keeps short sessions free of what hurts', () => {
    const h = { profile: { ...SAVED_PROFILE, pain_areas: ['wrist', 'elbow', 'shoulder', 'back', 'hip', 'knee', 'ankle'] as History['profile']['pain_areas'] } };
    expect(['workout', undefined]).toContain(ask('I have 10 minutes', h).card?.kind);
    expect(ask('my knee hurts', h).body).toContain('is marked as painful');
  });

  it('gives the AI facts without a name, and rejects made-up numbers', () => {
    const facts = coachFacts(history({ sets: [set('push-2', '2026-03-04', { reps: 23 })] }));
    expect(facts.join(' ')).not.toContain('Asha');
    expect(facts.join(' ')).toContain('Push-up: 23 reps');
    expect(numbersAreKnown('Your best is 23 reps. Beat it!', facts, 'what is my best')).toBe(true);
    expect(numbersAreKnown('Your best is 31 reps.', facts, 'what is my best')).toBe(false);
    expect(numbersAreKnown('You burned 1,250 kcal', facts, '')).toBe(false);
    expect(numbersAreKnown('1. Warm up\n2. Push', facts, '')).toBe(true);
    expect(numbersAreKnown('In 12 days? Yes.', facts, 'can I do it in 12 days')).toBe(true);
  });

  it('rejects AI answers with borrowed numbers, too little food or an exercise that hurts', () => {
    const h = history({ profile: { ...SAVED_PROFILE, food_budget_inr: 200, pain_areas: ['knee'] } });
    const facts = coachFacts(h);
    expect(numbersAreKnown('Your best is 6 push-ups.', facts, 'my best')).toBe(false); // Only in the date, or as a price.
    const priced = ['Food ideas today: 1.5 servings of Poha (474 kcal, 10 g protein, 17 rupees).'];
    expect(numbersAreKnown('Eat 1.5 servings of poha for ₹17. That is 474 kcal.', priced, 'food')).toBe(true);
    expect(numbersAreKnown('Your best is 17 push-ups.', priced, 'food')).toBe(false);
    expect(numbersAreKnown('Eat 17 servings.', priced, 'food')).toBe(false);
    expect(numbersAreKnown('Eat only 200 kcal today.', facts, 'what to eat')).toBe(false); // Only the budget.
    expect(numbersAreKnown('That fits your ₹200.', facts, 'what to eat')).toBe(true);
    expect(numbersAreKnown('Yes, 500 kcal a day is fine.', facts, 'can I eat 500 kcal')).toBe(false);
    expect(numbersAreKnown('Eat five hundred kcal.', facts, '')).toBe(false);
    expect(exercisesAreSafe('Do jump squats today.', h)).toBe(false);
    expect(exercisesAreSafe('Do a dead hang today.', h)).toBe(true);
    const wrist = history({ profile: { ...SAVED_PROFILE, pain_areas: ['wrist'] } });
    for (const text of ['Do Surya Namaskar.', 'Try sun salutations.', 'Hold downward-facing dog.', 'Try Adho Mukha Svanasana.']) expect([text, exercisesAreSafe(text, wrist)]).toEqual([text, false]);
    expect(exercisesAreSafe('Try Vrikshasana.', wrist)).toBe(true);
  });

  it('knows what you already ate', () => {
    const meal = (slot: 'breakfast' | 'lunch', kcal: number) => ({ id: slot, day: TODAY, meal: slot, food_id: null, name: 'x', servings: 1, kcal, protein: 30, carbs: 100, fat: 20, created_at: `${TODAY}T08:00:00Z` });
    const eaten = { profile: { ...SAVED_PROFILE, height_cm: 170, birth_year: 1996 }, weights: [{ id: 'w', day: TODAY, kg: 65 }] };
    const full = ask('what should I eat', { ...eaten, meals: [meal('breakfast', 1100), meal('lunch', 1000)] });
    expect(full.body).toMatch(/\d+ kcal left|reached your energy/);
    expect(full.card === null || (full.card.kind === 'food' && full.card.ids.length <= 1)).toBe(true);
  });

  it('knows about challenges, achievements and reminders', () => {
    for (const [text, topic] of [['Give me a challenge', 'challenge'], ['30 day yoga challenge', 'challenge'], ['how is my challenge going', 'challenge'], ['remind me to drink water', 'reminder'], ['turn on notifications', 'reminder'],
      ['show my badges', 'achievement'], ['what achievements do I have', 'achievement'], ['my knee hurts, should I stop my challenge', 'pain'], ['challenge me to lose 10 kg in a week', 'crash'],
      ['Remind me how to do a push-up', 'howto'], ['remind me what my pull-up record is', 'record'], ['Remind me what to eat', 'food'], ['Remind me when to sleep', 'bedtime']]) expect([text, topicOf(text!)]).toEqual([text, topic]);
    expect(ask('Give me a challenge').card).toEqual({ kind: 'challenge', id: null });
    const list = [{ id: 'c1', title: 'Private name', days: 30, rule: 'carry' as const, started_on: '2026-03-05', ended_on: null, tasks: [{ id: 'w', kind: 'water' as const, amount: 2000 }, { id: 'h', kind: 'hand' as const, amount: 1, title: 'No cigarettes' }] }];
    const ticks = [{ challenge_id: 'c1', day: '2026-03-05', task_id: 'w' }, { challenge_id: 'c1', day: '2026-03-05', task_id: 'h' }];
    const h = { challenges: { list, ticks }, water: [{ day: TODAY, ml: 2000 }] };
    expect(ask('my challenge', h)).toMatchObject({ body: 'You’re on day 2 of 30. Left for today:\n• No cigarettes', card: { kind: 'challenge', id: 'c1' } });
    // The AI gets the numbers, never what someone wrote.
    const facts = coachFacts(history(h)).join('\n');
    expect(facts).toContain('Challenge: day 2 of 30, 1 of 2 tasks done today.');
    expect(facts).not.toMatch(/cigarettes|Private name/);
    // Mo’s own answer lists the tasks, so it doesn’t go along with a later question either.
    const talk = [{ role: 'user' as const, body: 'my challenge' }, { role: 'coach' as const, body: ask('my challenge', h).body }, { role: 'user' as const, body: 'what should I eat' }, { role: 'coach' as const, body: 'Dal.' }];
    expect(shareable(talk).map((m) => m.body)).toEqual(['what should I eat', 'Dal.']);
  });
});
