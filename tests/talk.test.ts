import { existsSync, readFileSync } from 'fs';

import { STANDARD } from '@/content/library';
import { VOICES, voiceOf } from '@/content/voices';
import type { TrainingSet } from '@/db/repo';
import { activities, sumUp } from '@/domain/activities';
import { coachFacts, reply, topicOf } from '@/domain/chat';
import { distanceText, wayOf } from '@/domain/outings';
import { answersItself, commandIn, maySay, nextState, usualPace, type Pace } from '@/domain/talk';
import type { History } from '@/domain/today';
import { MOVES } from '@/mo/moves';

import { EMPTY_HISTORY, EMPTY_SET, SAVED_PROFILE } from './support/db';

const TODAY = '2026-03-06'; // A Friday.
const NOW = new Date('2026-03-06T09:00:00');
let n = 0;
const set = (step_id: string, day: string, values: Partial<TrainingSet>): TrainingSet => ({ ...EMPTY_SET, id: `s${n++}`, session_id: day, position: 0, step_id, day, ...values });
const session = (day: string) => ({ id: day, day, title: 'Workout', plan: [], started_at: `${day}T08:00:00.000Z`, finished_at: `${day}T08:30:00.000Z`, feeling: null, shoe_id: null });
const trained: Partial<History> = {
  sessions: ['2026-03-02', '2026-03-05'].map(session),
  sets: [
    set('push-2', '2026-03-05', { reps: 25 }), set('push-2', '2026-03-05', { reps: 20 }), set('cal-diamond', '2026-03-05', { reps: 20 }),
    set('engine-2', '2026-03-02', { metres: 5200, seconds: 1870 }), set('run-easy', '2026-02-25', { metres: 4000, seconds: 1500 }),
  ],
};
const history = (h: Partial<History> = trained): History => ({ ...EMPTY_HISTORY, today: TODAY, ...h });
const ask = (text: string, h?: Partial<History>) => reply(text, history(h), NOW).body;

describe('counting what was done', () => {
  it('adds up push-ups of every kind', () => {
    expect(ask('How many push-ups did I do yesterday?')).toBe('Yesterday you did 65 push-ups in 3 sets. That’s 45 push-ups and 20 diamond push-ups.');
    expect(ask('how many diamond pushups did i do yesterday')).toBe('Yesterday you did 20 diamond push-ups in 1 set.');
    expect(ask('How many push-ups have I done today?')).toBe('Today there’s no push-up saved yet.');
  });
  it('knows runs, sessions and days', () => {
    expect(ask('How far did I run this week?')).toBe('This week you ran 5.2 km.');
    expect(ask('How far did I run last week?')).toBe('Last week you ran 4 km.');
    expect(ask('How far did I run on Monday?')).toBe('On Monday you ran 5.2 km.');
    expect(ask('How many workouts have I done this week?')).toBe('This week you saved 2 sessions.');
    expect(ask('How many days have I trained this week?')).toBe('This week you trained on 2 days.');
  });
  it('says the same distances as the history shows', () => {
    const steps = STANDARD.all.filter((e) => wayOf(e));
    const h = { ...trained, sets: [...trained.sets!, ...steps.map((e, i) => set(e.id, i % 2 ? '2026-03-02' : '2026-03-05', { metres: 1000 + i * 130, seconds: 600 }))] };
    for (const [kind, question] of [['run', 'How far did I run this week?'], ['walk', 'How far did I walk this week?'], ['ride', 'How far did I cycle this week?'], ['skate', 'How far did I skate this week?']] as const) {
      const { metres } = sumUp(activities({ ...history(h) }, kind, '2026-03-02', TODAY));
      expect(metres).toBeGreaterThan(0);
      expect(ask(question, h)).toContain(` ${distanceText(metres)}.`);
    }
  });
  it('counts the days and times of what was asked, not of everything', () => {
    expect(ask('How many days did I run this week?')).toBe('This week you ran on 1 day.');
    expect(ask('How many times did I run this week?')).toBe('This week you ran 1 time.');
    expect(ask('How many days did I do push-ups this week?')).toBe('This week you did push-ups on 1 day.');
    expect(ask('How many days did I skate this week?')).toBe('This week no skate is saved.');
    expect(ask('How many days have I trained?')).toMatch(/^So far you trained on \d+ days\.$/);
    for (const text of ['How many days did I do yoga?', 'How many days did I do gardening this week?', 'How many times did I eat pizza?']) expect(topicOf(text)).not.toBe('count');
  });
  it('knows other times, and never answers for the wrong one', () => {
    expect(ask('How many push-ups did I do in the last three days?')).toBe('In the last 3 days you did 65 push-ups in 3 sets. That’s 45 push-ups and 20 diamond push-ups.');
    expect(ask('How far did I run in the last 2 weeks?')).toBe('In the last 2 weeks you ran 9.2 km.');
    for (const text of ['How far did I run in March?', 'How many push-ups did I do since Tuesday?', 'How far did I run a year ago?', 'How many push-ups have I done in the past few days?']) expect(topicOf(text)).not.toBe('count');
  });
  it('leaves other questions to the coach', () => {
    for (const text of ['How many push-ups should I do today?', 'How much protein do I need?', 'How long should I sleep?', 'How much water have I had?', 'How far was my longest run?', 'How far did I run on average?', 'What is the most push-ups I have done?', 'How many push-ups did I do in my best set?']) expect(topicOf(text)).not.toBe('count');
  });
  it('never hands the AI a line that the server would cut in the middle', () => {
    const facts = coachFacts(history({ ...trained, sets: STANDARD.all.filter((e) => e.measure === 'reps').slice(0, 40).map((e) => set(e.id, TODAY, { reps: 12 })) }));
    const line = facts.find((f) => f.startsWith('Done today'))!;
    expect(line.length).toBeLessThanOrEqual(600); expect(line).toMatch(/ 12 reps in 1 set; and \d+ more exercises\.$/);
  });
  it('gives the AI the same numbers', () => {
    const facts = coachFacts(history());
    expect(facts).toContain('Done yesterday: Push-up 45 reps in 2 sets; Diamond push-up 20 reps in 1 set.');
    expect(facts).toContain('Done on Monday: 5 km run 5.2 km in 1 set.');
  });
});

describe('small talk by the fixed rules', () => {
  it.each(['good', 'I’m great, thanks', 'pretty good actually', 'Not bad', 'yeah I’m doing well today', 'fine and you?'])('is glad about “%s”', (text) => { expect(topicOf(text)).toBe('well'); expect(ask(text)).toMatch(/good to hear/); });
  it.each(['not good', 'I’m not feeling great', 'bad', 'a bit down today', 'really stressed', 'so so'])('is kind about “%s”', (text) => { expect(topicOf(text)).toBe('low'); expect(ask(text)).toMatch(/sorry/); });
  it('still puts what is serious first', () => {
    expect(topicOf('not good, my chest hurts')).toBe('emergency'); expect(topicOf('I feel bad and I want to die')).toBe('support'); expect(topicOf('good but my knee hurts')).toBe('pain');
  });
  it('doesn’t take over other questions', () => { expect(topicOf('What is a good breakfast?')).toBe('food'); expect(topicOf('great')).toBe('well'); expect(topicOf('nice')).toBe('thanks'); expect(topicOf('I’m tired')).toBe('sleep'); });
});

describe('commands', () => {
  it.each([
    ['Stop', 'stop'], ['Mo, please stop talking', 'stop'], ['okay that’s enough', 'stop'], ['Wait, what did you just say?', 'repeat'], ['Can you repeat that please', 'repeat'], ['Say that again', 'repeat'],
    ['stop listening', 'mute'], ['Bye Mo', 'bye'], ['Okay, good night!', 'bye'], ['end the conversation', 'bye'], ['Change your voice', 'voice'], ['switch to calm', 'voice'], ['Use the coach voice', 'voice'],
  ])('%s', (text, kind) => expect(commandIn(text)?.kind).toBe(kind));
  it('knows which voice', () => { expect(commandIn('switch to calm')).toEqual({ kind: 'voice', voice: 'calm' }); expect(commandIn('change your voice')).toEqual({ kind: 'voice', voice: null }); });
  it.each(['When should I stop training?', 'What should I eat?', 'I want to repeat my workout', 'How do I say goodbye to back pain', 'My voice is gone', 'I went to a party', 'What did you say about my squats yesterday'])('is not a command: %s', (text) => expect(commandIn(text)).toBeNull());
});

describe('what Mo may say', () => {
  const facts = coachFacts(history()), h = history();
  it('stops numbers nobody saved, also written out', () => {
    expect(maySay('Yesterday you did 65 push-ups.', [...facts, '65'], '', h)).toBe(true);
    expect(maySay('You did 45 push-ups.', facts, '', h)).toBe(true);
    expect(maySay('You did ninety-nine push-ups.', facts, '', h)).toBe(false);
    expect(maySay('You did nine sets.', facts, '', h)).toBe(false);
    expect(maySay('That is one of my favourite songs too.', facts, '', h)).toBe(true);
  });
  it('stops exercises for a place that hurts', () => {
    const sore = history({ ...trained, profile: { ...SAVED_PROFILE, pain_areas: ['wrist'] } });
    expect(maySay('How about some diamond push-ups?', facts, '', sore)).toBe(false);
    expect(maySay('How about a slow walk?', facts, '', sore)).toBe(true);
  });
  it('answers counted questions without the AI', () => {
    expect(answersItself('How many push-ups did I do yesterday?', h)).toBe(true);
    expect(answersItself('Am I improving at skating?', h)).toBe(false);
    expect(answersItself('I keep my streak because it calms me', h)).toBe(false);
  });
});

describe('the conversation', () => {
  it('only moves in ways that make sense', () => {
    expect(nextState('speaking', 'interrupt')).toBe('interrupted'); expect(nextState('interrupted', 'heard')).toBe('processing');
    expect(nextState('listening', 'interrupt')).toBe('listening'); expect(nextState('idle', 'heard')).toBe('idle');
    for (const state of ['idle', 'listening', 'processing', 'thinking', 'speaking', 'interrupted', 'error'] as const) { expect(nextState(state, 'stop')).toBe('idle'); expect(nextState(state, 'fail')).toBe('error'); }
  });
  it('sums up how fast he was', () => {
    const pace = (spoken: number | null, failed = false): Pace => ({ heard: 850, written: 1200, spoken, done: 5000, bytes: 20000, failed });
    expect(usualPace([pace(1500), pace(1900), pace(4000), pace(null, true)])).toEqual({ answers: 4, heard: 850, written: 1200, spoken: 1900, done: 5000, failed: 1, bytes: 20000 });
    expect(usualPace([])).toMatchObject({ answers: 0, spoken: null, bytes: null });
  });
});

describe('five voices', () => {
  const server = readFileSync('voice-server/speech.py', 'utf8'), coach = readFileSync('supabase/functions/coach/index.ts', 'utf8');
  it('are known everywhere under the same name, each with its own speaker', () => {
    expect(VOICES).toHaveLength(5);
    const speakers = VOICES.map((v) => new RegExp(`"${v.id}": Voice\\("(\\w+)"`).exec(server)?.[1]);
    expect(new Set(speakers).size).toBe(5); expect(speakers).not.toContain(undefined);
    for (const v of VOICES) { expect(coach).toMatch(new RegExp(`^  ${v.id}: `, 'm')); expect(existsSync(`assets/voices/${v.id}.mp3`)).toBe(true); }
  });
  it('differ in what they say, do and sound like without the server', () => {
    expect(new Set(VOICES.map((v) => `${v.phone.pitch} ${v.phone.rate}`)).size).toBe(5);
    expect(new Set(VOICES.flatMap((v) => v.hello)).size).toBe(VOICES.flatMap((v) => v.hello).length);
    for (const v of VOICES) for (const move of v.moves) expect(MOVES).toHaveProperty(move);
    expect(voiceOf('gone').id).toBe('sunny'); expect(VOICES[0]!.hello[0]).toBe('Hey! Good to see you. How are you feeling today?');
  });
});
