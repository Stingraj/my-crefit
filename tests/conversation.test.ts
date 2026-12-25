import { voiceOf } from '@/content/voices';
import type { ChatMessage } from '@/db';
import { CLOSED } from '@/domain/mouth';
import type { Pace } from '@/domain/talk';
import type { History } from '@/domain/today';
import { answer, type AskAloud } from '@/lib/talk/brain';
import { Conversation, QUIET, type EarProblem, type Ears, type Parts } from '@/lib/talk/conversation';

import { EMPTY_HISTORY, SAVED_PROFILE } from './support/db';

const history: History = { ...EMPTY_HISTORY, today: '2026-03-06', profile: { ...SAVED_PROFILE, coach_name: 'Mo' } };

/** A phone made of paper: words are typed in, and a sentence takes one second to say. */
function phone({ ask = null, interrupt = true, makeFails = false }: { ask?: AskAloud | null; interrupt?: boolean; makeFails?: boolean } = {}) {
  let on: Parameters<Ears['start']>[0] | null = null, stopClip: (() => void) | null = null, voice: Parameters<Parts['settings']['setVoice']>[0] = 'sunny';
  const said: string[] = [], saved: Pick<ChatMessage, 'role' | 'body' | 'source'>[] = [], paces: Pace[] = [], states: string[] = [], voices: string[] = [];
  let opened = 0, chosen = 0;
  const talk = new Conversation({
    ears: { start: (o) => { on = o; opened++; }, stop: () => { on = null; } },
    mouth: {
      make: async (text, v) => { if (makeFails) throw new Error('no voice'); return { bytes: 100, own: true, play: (started) => new Promise<void>((done) => { said.push(text); voices.push(v.id); started(); const t = setTimeout(done, 1000); stopClip = () => { clearTimeout(t); done(); }; }) }; },
      stop: () => { stopClip?.(); stopClip = null; }, shape: () => CLOSED,
    },
    answer: (text, messages, v, signal) => answer({ text, history, messages, voice: v, signal }, ask),
    save: ({ role, body, source }) => { saved.push({ role, body, source }); },
    settings: { voice: () => voice, setVoice: (v) => { voice = v; }, interrupt: () => interrupt },
    measured: (p) => { paces.push(p); }, chooseVoice: () => { chosen++; },
  }, [], () => jest.now());
  talk.subscribe(() => { const { state } = talk.snapshot(); if (states.at(-1) !== state) states.push(state); });
  return {
    talk, said, saved, paces, states, voices, state: () => talk.snapshot().state, mic: () => on !== null, opened: () => opened, chosen: () => chosen,
    hear: (text: string) => { on?.words(text); }, lose: (p: EarProblem) => { on?.lost(p); },
    pass: (ms: number) => jest.advanceTimersByTimeAsync(ms),
  };
}
/** An AI that writes these pieces, one every 100 ms. */
const ai = (pieces: string[], seen: Parameters<AskAloud>[0][] = [], cut = false): AskAloud => async (body, signal) => {
  seen.push(body);
  return (async function* () { for (const piece of pieces) { await new Promise((done) => { setTimeout(done, 100); }); if (signal.aborted) throw new Error('aborted'); yield piece; } if (cut) throw new Error('broken'); })();
};

beforeEach(() => { jest.useFakeTimers({ now: new Date('2026-03-06T09:00:00') }); });
afterEach(() => { jest.useRealTimers(); });

describe('a conversation', () => {
  it('says hello, listens, thinks, answers and listens again', async () => {
    const p = phone({ ask: ai(['That sounds like a lovely plan. ', 'Is anyone ', 'coming with you?']) });
    p.talk.start('Hey! Good to see you.');
    await p.pass(10);
    expect(p.state()).toBe('speaking'); expect(p.said).toEqual(['Hey! Good to see you.']);
    await p.pass(1000);
    expect(p.state()).toBe('listening'); expect(p.mic()).toBe(true);
    p.hear('I am going'); await p.pass(300); p.hear('I am going to the beach tomorrow');
    expect(p.talk.snapshot().heard).toBe('I am going to the beach tomorrow');
    await p.pass(840); expect(p.state()).toBe('listening');
    await p.pass(20); expect(p.state()).toBe('thinking');
    // The first sentence is spoken while the second one is still being written.
    await p.pass(250); expect(p.state()).toBe('speaking'); expect(p.said.at(-1)).toBe('That sounds like a lovely plan.');
    await p.pass(3000);
    expect(p.said.slice(1)).toEqual(['That sounds like a lovely plan.', 'Is anyone coming with you?']);
    expect(p.saved).toEqual([{ role: 'user', body: 'I am going to the beach tomorrow', source: 'rules' }, { role: 'coach', body: 'That sounds like a lovely plan. Is anyone coming with you?', source: 'ai' }]);
    expect(p.state()).toBe('listening');
    expect(p.states).toEqual(['idle', 'speaking', 'listening', 'processing', 'thinking', 'speaking', 'listening']);
    expect(p.paces).toHaveLength(1);
    expect(p.paces[0]).toMatchObject({ heard: 850, written: 950, spoken: 950, bytes: 200, failed: false });
  });

  it('lets people finish a sentence that goes on', async () => {
    const p = phone(); p.talk.start('Hi.'); await p.pass(1100);
    p.hear('I ran in the park and'); await p.pass(1500); expect(p.state()).toBe('listening');
    p.hear('I ran in the park and then I ate'); await p.pass(900); expect(p.state()).not.toBe('listening');
  });

  it('stops when someone talks over him, and answers the new question', async () => {
    const p = phone({ ask: ai(['Rest is where you get stronger, so today is a good day for it. ', 'You could also stretch a little in the evening. ', 'And sleep early.']) });
    p.talk.start('Hi.'); await p.pass(1100);
    p.hear('should I rest today or what do you think'); await p.pass(1200);
    expect(p.state()).toBe('speaking');
    // His own voice comes back through the microphone, and nothing happens.
    p.hear('rest is where you get stronger'); await p.pass(10); expect(p.state()).toBe('speaking');
    p.hear('rest is where you get stronger wait what did you just say'); await p.pass(10);
    expect(p.state()).toBe('interrupted'); expect(p.talk.snapshot().heard).toBe('wait what did you just say');
    const before = p.said.length;
    await p.pass(1000);
    // "What did you just say?" repeats what he had said until then, and not what he hadn't.
    expect(p.said.slice(before)).toEqual(['Rest is where you get stronger, so today is a good day for it.']);
    expect(p.saved.at(-1)!.body).toBe('Rest is where you get stronger, so today is a good day for it.');
  });

  it('answers a bare “wait” with “Yes?” and goes on listening', async () => {
    const p = phone(); p.talk.start('Hello there, how was your day at work?'); await p.pass(10);
    p.hear('hey wait'); await p.pass(900);
    expect(voiceOf('sunny').yes).toContain(p.said.at(-1)); await p.pass(1100); expect(p.state()).toBe('listening'); expect(p.saved).toEqual([]);
  });

  it('can’t be interrupted by voice when that is turned off, but always with a tap', async () => {
    const p = phone({ interrupt: false }); p.talk.start('Hi.'); await p.pass(10);
    expect(p.mic()).toBe(false); await p.pass(1000); expect(p.mic()).toBe(true);
    p.hear('what does protein do'); await p.pass(900); expect(p.state()).toBe('speaking'); expect(p.mic()).toBe(false);
    p.talk.tap(); expect(p.state()).toBe('listening'); expect(p.mic()).toBe(true);
  });

  it('obeys while he speaks and while he listens', async () => {
    const p = phone(); p.talk.start('Hello, it’s nice to see you again today.'); await p.pass(10);
    p.hear('stop'); await p.pass(900); expect(p.state()).toBe('listening');
    p.hear('switch to calm'); await p.pass(900); expect(p.talk.snapshot().voice).toBe('calm'); expect(p.voices.at(-1)).toBe('calm');
    await p.pass(1100); p.hear('change your voice'); await p.pass(900); expect(p.chosen()).toBe(1); expect(p.state()).toBe('idle'); expect(p.mic()).toBe(false);
    p.talk.tap(); p.hear('okay bye'); await p.pass(900); expect(p.said.at(-1)).toMatch(/Goodbye/); expect(p.mic()).toBe(false);
    await p.pass(1100); expect(p.state()).toBe('idle'); expect(p.saved).toEqual([]);
  });
});

describe('the microphone', () => {
  it('is closed after a long silence, when muted, and at the end', async () => {
    const p = phone(); p.talk.start('Hi.'); await p.pass(1100); expect(p.mic()).toBe(true);
    await p.pass(QUIET); expect(p.mic()).toBe(false); expect(p.state()).toBe('idle');
    p.talk.tap(); expect(p.mic()).toBe(true);
    p.talk.setMuted(true); expect(p.mic()).toBe(false); expect(p.state()).toBe('idle');
    p.talk.setMuted(false); expect(p.mic()).toBe(true);
    p.talk.end(); expect(p.mic()).toBe(false); await p.pass(60_000); expect(p.mic()).toBe(false); expect(p.state()).toBe('idle');
  });
  it('stays closed while he speaks to someone who muted themselves', async () => {
    const p = phone(); p.talk.setMuted(true); p.talk.start('Hi.'); await p.pass(1100); expect(p.opened()).toBe(0); expect(p.state()).toBe('idle');
  });
  it('says when it is gone instead of pretending to listen', async () => {
    const p = phone(); p.talk.start('Hi.'); await p.pass(1100);
    p.lose('not-allowed'); expect(p.state()).toBe('error'); expect(p.talk.snapshot().problem).toBe('not-allowed');
    p.talk.tap(); expect(p.state()).toBe('listening');
  });
  it('lets him finish when it is lost while he speaks', async () => {
    const p = phone(); p.talk.start('Hi there, you.'); await p.pass(10); p.lose('offline'); expect(p.state()).toBe('speaking'); await p.pass(1100); expect(p.state()).toBe('error');
  });
});

describe('answers', () => {
  const last = (p: ReturnType<typeof phone>) => p.saved.at(-1)!;
  const ask = async (p: ReturnType<typeof phone>, text: string, time = 12_000) => { p.talk.start('Hi.'); await p.pass(1100); p.hear(text); await p.pass(1700); await p.pass(time); };

  it('never say a number that isn’t saved, and keep the rest', async () => {
    const p = phone({ ask: ai(['You are doing really well with this. ', 'You did ninety-five push-ups on Monday. ', 'Keep it up and be proud.']) });
    await ask(p, 'tell me something nice about my week with friends');
    expect(last(p)).toEqual({ role: 'coach', body: 'You are doing really well with this. Keep it up and be proud.', source: 'ai' });
  });
  it('say so when only a guess was left', async () => {
    const p = phone({ ask: ai(['You did 95 push-ups and 12 squats.']) });
    await ask(p, 'tell me about the weather on the moon');
    expect(last(p).body).toMatch(/have to guess/); expect(last(p).source).toBe('rules');
  });
  it('about serious things never go to the AI', async () => {
    const seen: Parameters<AskAloud>[0][] = [];
    const p = phone({ ask: ai(['Hello.'], seen) });
    await ask(p, 'my chest hurts and I can’t breathe'); expect(seen).toEqual([]); expect(last(p).body).toMatch(/112/);
  });
  it('come from the fixed rules without the AI, without a connection, and after a broken line', async () => {
    const plain = phone(); await ask(plain, 'what should I train today'); expect(last(plain).source).toBe('rules');
    const offline = phone({ ask: async () => null }); await ask(offline, 'what should I train today'); expect(last(offline)).toEqual(last(plain));
    const silent = phone({ ask: (_, signal) => new Promise((_done, fail) => { signal.addEventListener('abort', () => fail(new Error('aborted'))); }) });
    await ask(silent, 'do you like the sea', 15_000); expect(last(silent).body).toMatch(/lost my connection/);
    const half = phone({ ask: ai(['The sea is my favourite place. ', 'I would '], [], true) }); await ask(half, 'do you like the sea'); expect(last(half)).toEqual({ role: 'coach', body: 'The sea is my favourite place.', source: 'ai' });
  });
  it('send what was said before, but nothing serious', async () => {
    const seen: Parameters<AskAloud>[0][] = [];
    const p = phone({ ask: ai(['That sounds lovely to me.'], seen) });
    await ask(p, 'I am painting a boat'); p.hear('my knee hurts a lot'); await p.pass(9000); p.hear('which colour should it get'); await p.pass(6000);
    expect(seen).toHaveLength(2);
    expect(seen[1]!.recent.map((m) => m.body)).toEqual(['I am painting a boat', 'That sounds lovely to me.']);
  });
  it('are given up quietly when no voice works at all', async () => {
    const p = phone({ makeFails: true }); p.talk.start('Hi.'); await p.pass(50); expect(p.state()).toBe('listening');
    p.hear('what should I train today'); await p.pass(1500); expect(p.state()).toBe('error'); expect(p.paces.at(-1)!.failed).toBe(true);
  });
});
