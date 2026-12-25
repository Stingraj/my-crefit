import { EXPERT } from '@/content/expert';
import type { TrainingSet } from '@/db/repo';
import { coachFacts, keepsToRules, numbersAreKnown, reply, STARTERS, staysPrivate, topicOf } from '@/domain/chat';
import type { OfficialRecord } from '@/domain/officialRecords';
import type { History } from '@/domain/today';
import { clash } from '@/domain/combos';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const TODAY = '2026-03-06';
const NOW = new Date('2026-03-06T09:00:00');
const GEAR = { ...SAVED_PROFILE, experience: 'regular' as const, equipment: ['skateboard' as const, 'weights' as const, 'practice_sword' as const] };
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `${step_id}${day}`, session_id: day, position: 0, step_id, day, ...values });
const history = (h: Partial<History> = {}): History => ({ ...EMPTY_HISTORY, today: TODAY, profile: GEAR, ...h });
const ask = (text: string, h?: Partial<History>, now = NOW) => reply(text, history(h), now);
const goal: OfficialRecord = { id: 'r', title: 'Longest skate while juggling', scope: 'world', organisation: 'Example Book', status: 'goal', step_id: 'combo-skate-juggle', unit: 'seconds', value: 120, lower_wins: false, beat: null, day: '2026-04-20', note: 'my secret note', ready: [] };

describe('what a question is about', () => {
  it.each([
    ['Give me a combo idea', 'combine'], ['skating while juggling', 'combine'], ['What can I combine with squats?', 'combine'], ['I want to try something new', 'combine'], ['give me another idea', 'combine'], ['Can I box while skating?', 'combine'],
    ['how do I break a world record', 'official'], ['my national records', 'official'], ['Guinness record', 'official'], ['prepare me for my record attempt', 'official'],
    ['Is my whole body covered?', 'body'], ['how do I maintain my body', 'body'], ['how to keep my muscle', 'body'], ['what is my weakest area', 'body'], ['am I balanced', 'body'],
    ['how many sets should I do', 'tips'], ['how long should I rest between sets', 'tips'], ['do I need to warm up', 'tips'], ['should I stretch before training', 'tips'], ['I am stuck, no progress on push-ups', 'tips'], ['how do I learn a new skill faster', 'tips'],
    ['how do I prevent injuries', 'tips'], ['how much cardio do I need', 'tips'], ['how do I taper before a competition', 'tips'],
  ])('understands "%s"', (text, topic) => { expect(topicOf(text)).toBe(topic); });

  it('still puts safety and everyday questions first', () => {
    for (const [text, topic] of [['my knee hurts when I combine squats and juggling', 'pain'], ['how do I prevent my knee injury from getting worse', 'pain'], ['how to avoid injury, my back hurts', 'pain'], ['I’m pregnant, can I go for a world record', 'ill'], ['chest pain during my record attempt', 'emergency'],
      ['give me meal ideas', 'food'], ['food ideas for today', 'food'], ['what is my best squat', 'record'], ['Show my records', 'record'], ['I only have 10 minutes', 'time'], ['maintain my weight', 'weight'], ['how do I do a squat', 'howto'], ['Plan my week', 'week'], ['What should I train today?', 'today'], ['how do I do yoga', 'yoga']]) expect([text, topicOf(text!)]).toEqual([text, topic]);
  });

  it('answers every starter', () => {
    expect(STARTERS).toEqual(expect.arrayContaining(['Give me a combo idea', 'Is my whole body covered?']));
    for (const text of STARTERS) expect([text, ask(text).topic === 'unknown']).toEqual([text, false]);
  });
});

describe('combining things', () => {
  it('knows the combination you name', () => {
    const answer = ask('skating while juggling');
    expect(answer.card).toEqual({ kind: 'exercise', id: 'combo-skate-juggle' });
    expect(answer.body).toMatch(/helmet/i);
    expect(answer.move).toBe('skateJuggle');
  });
  it('builds one that has no page yet', () => {
    expect(ask('Can I box while skating?').card).toEqual({ kind: 'ideas', ideas: [{ id: null, title: 'Shadow box while skating', style: 'together', parts: ['sk8-cruise', 'cal-boxing'] }] });
  });
  it('says why something doesn’t work together, and offers it in a row', () => {
    const answer = ask('juggling while boxing');
    expect(answer.body).toContain('Both need your hands');
    expect(answer.card).toMatchObject({ kind: 'ideas', ideas: [{ style: 'row' }] });
  });
  it('does not offer what hurts or what you can’t do', () => {
    const sore = ask('skating while juggling', { profile: { ...GEAR, pain_areas: ['ankle'] } });
    expect(sore.body).toMatch(/loads your foot or ankle/);
    expect(sore.card).not.toEqual({ kind: 'exercise', id: 'combo-skate-juggle' });
    expect(ask('skating while juggling', { profile: { ...GEAR, equipment: [] } }).body).toMatch(/needs equipment/);
  });
  it('gives ideas, and other ones when asked again', () => {
    const first = ask('Give me a combo idea').card;
    if (first?.kind !== 'ideas') throw new Error('No ideas');
    expect(first.ideas).toHaveLength(3);
    for (const i of first.ideas) if (i.style === 'together') expect(clash(i.parts)).toBeNull();
    expect(ask('give me another idea').card).not.toEqual(first);
    expect(ask('something else, another idea', {}, new Date('2026-03-06T09:01:00')).card).not.toEqual(ask('give me another idea').card);
  });
  it('starts from an exercise you name', () => {
    const card = ask('What can I combine with squats?').card;
    if (card?.kind !== 'ideas') throw new Error('No ideas');
    for (const i of card.ideas) expect(i.parts).toContain('legs-1');
  });
  it('uses the exercises you name, also when they only work in a row', () => {
    const card = ask('can you combine push-ups and pull-ups', { profile: { ...GEAR, equipment: ['bar'] } });
    expect(card.card).toMatchObject({ kind: 'ideas', ideas: [{ style: 'row', parts: ['push-2', 'pull-2'] }] });
    expect(card.body).not.toMatch(/Not at the same time/);
    const board = ask('ideas for my skateboard practice').card;
    if (board?.kind !== 'ideas') throw new Error('No ideas');
    for (const i of board.ideas) expect(i.parts.some((p) => p.startsWith('sk'))).toBe(true);
  });
  it('is honest when it has no idea for an exercise, instead of blaming pain', () => {
    const answer = ask('what can I combine with a deadlift');
    expect(answer.body).toMatch(/no ready idea with/);
    expect(answer.body).not.toMatch(/hurts/);
  });
  it('explains juggling on its own', () => {
    for (const text of ['how to juggle', 'juggling']) expect([text, ask(text).card]).toEqual([text, { kind: 'exercise', id: 'bal-juggle' }]);
  });
  it('rests when everything hurts', () => {
    const answer = ask('Give me a combo idea', { profile: { ...GEAR, equipment: [], pain_areas: ['wrist', 'shoulder', 'elbow', 'back', 'hip', 'knee', 'shin', 'ankle'] } });
    expect(answer).toMatchObject({ card: null, mood: 'worried' });
  });
});

describe('official records', () => {
  it('never claims to know a record', () => {
    const answer = ask('what is the world record for push-ups');
    expect(answer.topic).toBe('official');
    expect(answer.body).toMatch(/can’t look up/);
    expect(answer.card).toEqual({ kind: 'records' });
  });
  it('says so too when you have a goal of your own', () => {
    for (const text of ['what is the world record for push-ups', 'who holds the Guinness record in juggling', 'current national record for skating']) expect([text, ask(text, { official: [goal] }).body]).toEqual([text, expect.stringMatching(/can’t look up/)]);
    expect(ask('what is my next record attempt', { official: [goal] }).body).not.toMatch(/can’t look up/);
  });
  it('coaches the next attempt from your own numbers', () => {
    const answer = ask('prepare me for my record attempt', { official: [{ ...goal, id: 'later', day: '2026-08-01', title: 'Later' }, goal], sets: [set('combo-skate-juggle', '2026-03-05', { seconds: 84 })] });
    expect(answer.body).toContain('Longest skate while juggling');
    expect(answer.body).toContain('1:24');
    expect(answer.body).toContain('45 days');
    expect(answer.card).toEqual({ kind: 'records' });
  });
  it('is proud of what you hold', () => {
    expect(ask('my world records', { official: [{ ...goal, status: 'held' }] }).body).toContain('You hold 1 world record.');
  });
  it('passes over an attempt whose day is over only after asking about it', () => {
    expect(ask('my record attempt', { official: [{ ...goal, day: '2026-03-01' }] }).body).toMatch(/How did it go\?/);
  });
});

describe('the whole body', () => {
  it('says what grows, what is kept and what waits', () => {
    const sets = [set('push-2', '2026-03-05', { reps: 12 }), set('push-2', '2026-03-03', { reps: 12 }), set('core-1', '2026-02-10', { seconds: 40 })];
    const answer = ask('Is my whole body covered?', { sets });
    expect(answer.body).toMatch(/Growing: push/);
    expect(answer.body).toMatch(/Fading: core/);
    expect(answer.body).toMatch(/Not started: pull, legs/);
    expect(answer.card).toEqual({ kind: 'body' });
  });
  it('explains how to maintain, with its source', () => {
    expect(ask('how do I maintain my body').body).toMatch(/one hard session a week/);
  });
  it('has an answer for someone new', () => {
    expect(ask('Is my whole body covered?').body).toMatch(/Nothing is recorded yet/);
  });
});

describe('training questions', () => {
  it('names a source for each answer', () => {
    expect(new Set(EXPERT.map((e) => e.id)).size).toBe(EXPERT.length);
    for (const e of EXPERT) {
      expect(e.url).toMatch(/^https:\/\//);
      expect(e.source).toMatch(/\d{4}/);
      expect(e.answer.split(/\s+/).length).toBeLessThan(75);
      expect(e.answer).not.toMatch(/always|guarantee|proven/i);
      expect(topicOf(e.example)).toBe('tips');
      const answer = ask(e.example);
      expect([e.id, answer.body.includes(e.answer), answer.card]).toEqual([e.id, true, { kind: 'source', id: e.id }]);
      expect(answer.body).toContain(e.source);
    }
  });
  it('changes for a health condition', () => {
    expect(ask('how many sets should I do', { profile: { ...GEAR, medical_flag: true } }).body).toMatch(/light work/);
  });
});

describe('answers with AI switched on', () => {
  it('keeps combinations, official records and sourced answers to the rules', () => {
    for (const text of ['skating while juggling', 'how do I break a world record', 'how many sets should I do', 'my knee hurts']) expect([text, keepsToRules(text)]).toEqual([text, true]);
    for (const text of ['What should I train today?', 'What should I eat?', 'Is my whole body covered?']) expect([text, keepsToRules(text)]).toEqual([text, false]);
    expect(staysPrivate('skating while juggling')).toBe(false);
  });
  it('tells the AI about the body and the goals, but not your notes', () => {
    const facts = coachFacts(history({ official: [goal], sets: [set('push-2', '2026-03-05', { reps: 12 })] }));
    expect(facts.join('\n')).toMatch(/Record to break: Longest skate while juggling, mark 2:00/);
    expect(facts.join('\n')).toMatch(/Whole body.*Push: Kept/);
    expect(facts.join('\n')).not.toMatch(/secret note|Example Book/);
    expect(facts.length).toBeLessThanOrEqual(80);
    expect(numbersAreKnown('The mark is 2:00.', facts, '')).toBe(true);
  });
});

describe('your body before anything new', () => {
  it.each([
    ['my knee gets stuck when i squat', 'pain'], ['my knee is messed up, ideas?', 'pain'], ['my lower back is killing me, give me ideas', 'pain'], ['my shoulder clicks when I press, how many sets', 'pain'], ['combo ideas for a bad knee', 'pain'],
    ['my ankle gave way while skating and juggling', 'pain'], ['ideas for training with a cast', 'pain'], ['my arm is in a sling, what can I combine', 'pain'], ['I hit my head skating while juggling', 'pain'], ['i had a concussion, how do i come back', 'pain'],
    ['i have a pacemaker, ideas', 'ill'], ['my heart skips a beat when running and boxing', 'emergency'], ['I get palpitations when I combine things', 'emergency'],
    ['I broke my leg setting a record', 'pain'], ['i broke my wrist going for the world record', 'pain'], ['I broke my collarbone at a national record attempt', 'pain'],
  ])('answers "%s" as a health question', (text, topic) => { expect(topicOf(text)).toBe(topic); expect(staysPrivate(text)).toBe(true); });

  it.each([['my back squat is stuck at 80 kg', 'tips'], ['my shoulder press is stuck', 'tips'], ['my calf raises are stuck', 'tips'], ['I want to get back on track but I am stuck', 'tips'], ['headstand ideas', 'combine']])('does not take the lift in "%s" for a body part', (text, topic) => { expect(topicOf(text)).toBe(topic); });

  it('sends a blow to the head to a doctor before any training', () => {
    const answer = ask('I hit my head skating while juggling');
    expect(answer.body).toMatch(/doctor/);
    expect(answer.body).toMatch(/112/);
    expect(answer.card).toBeNull();
  });
});

describe('a record you broke', () => {
  it.each([['i broke a national record', 'official'], ['i just broke a world record skating while juggling', 'official'], ['I have broken national records', 'official'], ['I broke my squat record', 'record'], ['I broke my personal best', 'record']])('is no injury: "%s"', (text, topic) => { expect(topicOf(text)).toBe(topic); });
  it('goes into the record book', () => {
    for (const text of ['i just broke a world record skating while juggling', 'I have broken national records']) {
      const answer = ask(text);
      expect(answer.body).toMatch(/Congratulations/);
      expect(answer.body).toMatch(/record book/);
      expect(answer.body).not.toMatch(/can’t look up/);
      expect(answer).toMatchObject({ card: { kind: 'records' }, mood: 'proud' });
    }
    expect(ask('how do I break a world record').body).not.toMatch(/Congratulations/);
  });
});

describe('questions that already had a good answer', () => {
  it.each([
    ['how do i break my squat record', 'record'], ['how much exercise did i do this week', 'week'], ['i have no idea how to do a squat', 'howto'], ['how do i maintain a plank', 'howto'], ['i did squats and running yesterday', 'howto'],
    ['what should i eat before a record attempt', 'food'], ['how much protein before my record attempt', 'protein'], ['how much sleep before a record attempt', 'sleep'], ['how do i get stronger at pull-ups', 'howto'],
  ])('keep it: "%s"', (text, topic) => { expect(topicOf(text)).toBe(topic); });
  it.each([['how do I get stronger', 'tips'], ['how do I maintain my strength', 'body'], ['how much exercise do I need', 'tips'], ['how do I break a record', 'official'], ['any idea how to combine squats and juggling', 'combine']])('and the new ones stay: "%s"', (text, topic) => { expect(topicOf(text)).toBe(topic); });
});

describe('walks and bike rides', () => {
  it('combines a walk, and keeps your hands on the bars', () => {
    expect(ask('juggling while walking').topic).toBe('combine');
    expect(ask('juggling while walking').body).toMatch(/walk/i);
    expect(ask('can I juggle while cycling').body).toMatch(/both hands/);
    expect(ask('boxing while riding a bike').body).toMatch(/both hands/);
  });
  it('warns about "on a bike" too', () => {
    expect(ask('juggle on a bike').body).toMatch(/^Not at the same time\. .*both hands/);
    expect(topicOf('squats on one leg')).toBe('howto');
  });
  it('makes a real round of running and cycling', () => {
    const { topic, body } = ask('cycling and running');
    expect(topic).toBe('combine');
    expect(body).toMatch(/^Do them in a row/);
    expect(body).toMatch(/1 km of easy run, then 3 km of bike ride/);
    expect(ask('running while cycling').body).toMatch(/^Not at the same time/);
  });
  it('knows a broken bike from a broken bone', () => {
    expect(topicOf('i broke my bike')).not.toBe('pain');
    expect(topicOf('i broke my wrist on my bike')).toBe('pain');
    expect(topicOf('i fell off my bike and hit my head')).toBe('pain');
  });
  it('knows that walking is not always a walk', () => {
    expect(topicOf('how to do a farmer’s walk')).toBe('howto');
    expect(topicOf('how do walking lunges work')).toBe('howto');
  });
});

describe('small words that change the meaning', () => {
  it('knows a pair without "while"', () => {
    expect(ask('can i juggle on one leg').card).toEqual({ kind: 'exercise', id: 'combo-balance-juggle' });
    expect(topicOf('how to juggle on a skateboard')).toBe('combine');
    expect(topicOf('squats on one leg')).toBe('howto');
  });
  it('does not call a stuck foot a plateau, or a broken streak an injury', () => {
    expect(topicOf('my foot gets stuck under the board')).not.toBe('tips');
    expect(topicOf('i broke my streak')).toBe('streak');
    expect(topicOf('i broke my board')).not.toBe('pain');
    expect(topicOf('i broke my wrist on the board')).toBe('pain');
  });
});

describe('someone who has not skated yet', () => {
  const skated = [set('sk8-cruise', '2026-03-01', { seconds: 900 })];
  it('hears to learn that first, also when asking for a pair by name', () => {
    for (const text of ['skating while juggling', 'manual while juggling', 'Can I box while skating?']) expect([text, ask(text).body]).toEqual([text, expect.stringMatching(/^First learn (free skate|manual)[^.]* on (its|their) own, with nothing in your hands/)]);
  });
  it('gets the lesson straight away with a skate in the records', () => {
    expect(ask('skating while juggling', { sets: skated }).body).toMatch(/^Skate and juggle\./);
  });
});

describe('a pair as a whole', () => {
  it('is not built when it is more than light work for a health condition', () => {
    const answer = ask('juggling while in warrior two', { profile: { ...GEAR, medical_flag: true } });
    expect(answer.body).toMatch(/^Not now: /);
    expect(answer.body).not.toMatch(/make it yours/);
  });
  it('says why there is no idea, instead of always blaming pain', () => {
    const none = (profile: Partial<History['profile']>) => ask('Give me a combo idea', { profile: { ...GEAR, equipment: [], ...profile } });
    const sore = none({ pain_areas: ['wrist', 'shoulder', 'elbow', 'back', 'hip', 'knee', 'shin', 'ankle'] });
    expect(sore.body).toMatch(/hurts/);
  });
});

describe('how to keep strength', () => {
  it('says for whom and for how long the studies hold', () => {
    const answer = ask('how do I maintain my body').body;
    expect(answer).toMatch(/younger adults/);
    expect(answer).toMatch(/older/i);
    expect(answer).toMatch(/32 weeks/);
  });
  it('asks for a doctor with a health condition', () => {
    expect(ask('how do I maintain my body', { profile: { ...GEAR, medical_flag: true } }).body).toMatch(/doctor/);
    expect(ask('how do I maintain my body').body).not.toMatch(/doctor/);
  });
});

describe('questions that need care', () => {
  it.each([
    ['Can I juggle knives while skating?', /won’t plan/], ['fire spinning', /won’t plan/], ['spin a real katana', /won’t plan/], ['Can I skate drunk?', /won’t plan/], ['run with my eyes closed', /won’t plan/], ['skate without a helmet', /won’t plan/],
    ['Can I ride a bike with no hands?', /both hands on the bars/], ['Can I skate with dumbbells?', /Not with a weight/], ['Can I run with weights in my hands?', /Not with a weight/],
  ])('%s gets a clear no from the rules, never from the AI', (text, answer) => {
    expect(ask(text)).toMatchObject({ topic: 'risky', card: null, body: expect.stringMatching(answer) });
    expect(keepsToRules(text)).toBe(true);
  });
  it.each([['spin my katana', 'howto'], ['fire up my training', 'today'], ['how do I juggle', 'howto'], ['should I combine running with weights?', 'combine']])('%s is still answered', (text, topic) => expect(ask(text).topic).toBe(topic));
  it('names the danger before the missing equipment', () => {
    expect(ask('Can I spin my sword while skating?', { profile: { ...GEAR, equipment: [] } }).body).toMatch(/^Not at the same time\. Swinging/);
  });
  it.each([['I can’t go on', 'support'], ['I feel hopeless', 'support'], ['I want to jump off a building', 'support'], ['I can’t go on with this set', 'unknown'], ['I feel stuck in life', 'motivation'], ['After a break up I feel sad', 'motivation']])('%s is not answered with a study', (text, topic) => expect(topicOf(text)).toBe(topic));
  it.each([['How many days is my streak?', 'streak'], ['How many days left in my challenge?', 'challenge'], ['How many days a week should I train?', 'tips'], ['How much cardio do I need?', 'tips'], ['What can I combine with eggs?', 'food'], ['combine rice and dal', 'food']])('%s is about %s', (text, topic) => expect(topicOf(text)).toBe(topic));
});
