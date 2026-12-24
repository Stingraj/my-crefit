import type { TrainingSet } from '@/db/repo';
import { coachFacts, numbersAreKnown, reply, shareable, STARTERS, topicOf } from '@/domain/chat';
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
    ['What should I train today?', 'today'], ['I only have 10 minutes', 'time'], ['What should I eat?', 'food'], ['How did I sleep?', 'sleep'], ['I feel tired', 'sleep'], ['Plan my week', 'week'],
    ['Show my records', 'record'], ['How much water?', 'water'], ['when should I go to bed', 'bedtime'], ['how do I do a pull-up', 'howto'], ['show me the glute bridge', 'howto'], ['push ups', 'howto'],
    ['how much protein do I need', 'protein'], ['what is my best squat', 'record'], ['hi', 'hello'], ['namaste', 'hello'], ['thank you!', 'thanks'], ['are you real', 'who'], ['I don’t feel like training', 'motivation'],
    ['aaj kya karu', 'today'], ['khana kya khau', 'food'], ['how did the war start', 'today'], ['asdf qwer', 'unknown'], ['', 'unknown'],
  ])('understands "%s"', (text, topic) => { expect(topicOf(text)).toBe(topic); });

  it('answers each starter, with a move Mo knows', () => {
    for (const text of STARTERS) { const answer = ask(text); expect(answer.topic).not.toBe('unknown'); expect(answer.body.length).toBeGreaterThan(20); expect(MOVES).toHaveProperty(answer.move); }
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

  it('keeps private messages, your name, and the answers to them away from the AI', () => {
    const talk = (role: 'user' | 'coach', body: string) => ({ role, body });
    const chat = [talk('user', 'how much water?'), talk('coach', 'Drink 2 litres.'), talk('user', 'hi'), talk('coach', ask('hi').body), talk('user', 'I want to die'), talk('coach', 'Please call 14416.'), talk('user', 'my knee hurts'), talk('coach', 'Rest your knee.'), talk('user', 'plan my week'), talk('coach', 'Here is your week.')];
    expect(shareable(chat).map((m) => m.body)).toEqual(['how much water?', 'Drink 2 litres.', 'plan my week', 'Here is your week.']);
    expect(ask('hi').body).toContain('Asha');
    expect(shareable(chat.slice(0, 6)).map((m) => m.body)).toEqual(['how much water?', 'Drink 2 litres.']);
    const long = Array.from({ length: 10 }, (_, i) => talk('user', `squat ${i}`));
    expect(shareable(long).map((m) => m.body)).toEqual(long.slice(4).map((m) => m.body));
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
});
