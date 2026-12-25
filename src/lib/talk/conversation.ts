import { voiceOf, type VoiceDef, type VoiceId } from '@/content/voices';
import type { ChatMessage } from '@/db';
import type { MouthShape } from '@/domain/mouth';
import { cutSentences } from '@/domain/speech';
import { commandIn, nextState, type Pace, type TalkEvent, type TalkState } from '@/domain/talk';
import { interrupts, pauseFor, withoutEcho } from '@/domain/turn';

import type { Answer, Look } from './brain';

/** Why he can't hear anyone. */
export type EarProblem = 'not-allowed' | 'no-recogniser' | 'offline' | 'failed';
export interface Ears {
  /** Opens the microphone and starts with an empty page. `words` gets everything heard since then. */
  start(on: { words: (text: string) => void; level: (loudness: number) => void; lost: (problem: EarProblem) => void }): void;
  /** Closes the microphone. */
  stop(): void;
}
/** One sentence, ready to be spoken. */
export type Clip = { bytes: number; /** Whether it is Mo's own voice, or the phone's. */ own: boolean; /** Ends when it is over or was stopped. */ play: (started: () => void) => Promise<void> };
export interface Mouth {
  make(text: string, voice: VoiceDef, signal: AbortSignal): Promise<Clip>;
  stop(): void;
  /** The shape of his lips at this moment. */
  shape(): MouthShape | null;
}
export type Parts = {
  ears: Ears; mouth: Mouth;
  answer: (question: string, messages: readonly ChatMessage[], voice: VoiceId, signal: AbortSignal) => Answer;
  /** Adds one message to the chat. */
  save: (message: Pick<ChatMessage, 'role' | 'body' | 'card' | 'source'>) => void;
  settings: { voice: () => VoiceId; setVoice: (voice: VoiceId) => void; interrupt: () => boolean };
  measured: (pace: Pace) => void;
  /** He was asked for another voice, without a name. */
  chooseVoice: () => void;
};
export type Snapshot = {
  state: TalkState; muted: boolean; problem: EarProblem | null;
  /** Whether the microphone is open right now, whatever he is doing. */
  mic: boolean;
  /** What the person is saying, and what he is saying. */
  heard: string; saying: string;
  look: Look | null; voice: VoiceId;
  /** False while the phone's own voice speaks for him. */
  own: boolean;
  /** Counts his sentences, so his hands can change with each. */
  beat: number;
  /** What was said since the screen was opened, without hello and commands. */
  lines: readonly { role: 'user' | 'coach'; body: string }[];
};

/** After this long without a word the microphone is closed. */
export const QUIET = 25_000;
const BYE: Record<VoiceId, string> = { sunny: 'Bye for now! Come back whenever you like.', hype: 'Great talk! Go get it!', calm: 'Goodbye. Be kind to yourself.', coach: 'Good talk. See you at the next session.', playful: 'Off you go, then. I’ll be here, guarding the snacks.' };
const NEW_VOICE: Record<VoiceId, string> = { sunny: 'Here I am! It’s Sunny again.', hype: 'Yes! Now we’re talking! This is Hype.', calm: 'Of course. This is Calm.', coach: 'Understood. Coach speaking.', playful: 'Ta-da! New voice, same stripes.' };
const NOTHING_YET = 'I haven’t said anything yet.';
/** Only a call for attention, with nothing to answer. */
const JUST_WAIT = /^\W*(?:(?:hey|wait|stop|hold on|hold|sorry|excuse me|mo|one second|a second|no)\W*)+$/i;

/**
 * One spoken conversation, from the first hello to the end. It decides when he listens, thinks and speaks, and stops
 * him when someone talks over him. Everything it needs from the phone is handed in, so it runs in a test as well.
 */
export class Conversation {
  private now: Snapshot;
  private readonly listeners = new Set<() => void>();
  private messages: ChatMessage[];
  /** Counts turns. Work that belongs to an older one is thrown away. */
  private turn = 0;
  private running: AbortController | null = null;
  private pause: ReturnType<typeof setTimeout> | null = null;
  private quiet: ReturnType<typeof setTimeout> | null = null;
  private loudness = 0;
  private lastWord = 0;
  private lastAnswer = '';
  private open = false;
  /** His whole answer so far, to tell it from the person in the microphone. */
  private echo = '';

  constructor(private readonly parts: Parts, messages: readonly ChatMessage[] = [], private readonly clock: () => number = Date.now) {
    this.messages = [...messages];
    this.now = { state: 'idle', muted: false, problem: null, mic: false, heard: '', saying: '', look: null, voice: parts.settings.voice(), own: true, beat: 0, lines: [] };
  }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  snapshot = () => this.now;
  /** How loud it is, from 0 to 1. */
  level = () => (this.now.state === 'speaking' ? (this.parts.mouth.shape()?.open ?? 0) : this.loudness);
  shape = () => (this.now.state === 'speaking' ? this.parts.mouth.shape() : null);

  private set(change: Partial<Snapshot>) { this.now = { ...this.now, ...change }; for (const listener of [...this.listeners]) listener(); }
  private go(event: TalkEvent, change: Partial<Snapshot> = {}) { this.set({ ...change, state: nextState(this.now.state, event) }); }

  /** Says hello and listens. */
  start(hello: string) { void this.speak([hello], { card: null, mood: 'joy', move: 'wave' }); }

  /** Ends everything at once and closes the microphone. */
  end() { this.cancel(); this.closeEars(); this.go('stop', { heard: '', saying: '' }); }

  /** One tap on Mo: he stops, or he listens. */
  tap() {
    const { state } = this.now;
    if (state === 'speaking' || state === 'thinking') { this.cancel(); this.go('interrupt', { heard: '' }); this.listen(); return; }
    if (state === 'listening' || state === 'interrupted') { if (this.now.heard.trim()) this.finish(); else { this.closeEars(); this.go('stop'); } return; }
    if (state !== 'processing') { this.set({ problem: null, muted: false }); this.listen(); }
  }

  setMuted(muted: boolean) {
    this.set({ muted });
    if (muted) { this.closeEars(); if (this.now.state === 'listening' || this.now.state === 'interrupted') this.go('stop', { heard: '' }); } else if (this.now.state === 'idle' || this.now.state === 'error') this.listen();
    else if (this.parts.settings.interrupt()) this.openEars(false);
  }

  /** Changes his voice. He says a few words with it when nobody else is speaking. */
  setVoice(voice: VoiceId, aloud = true) {
    this.parts.settings.setVoice(voice);
    this.set({ voice });
    if (aloud) void this.speak([NEW_VOICE[voice]], { card: null, mood: 'joy', move: 'chat' });
  }

  private closeEars() { this.open = false; this.loudness = 0; this.clear(); this.parts.ears.stop(); if (this.now.mic) this.set({ mic: false }); }
  private clear() { if (this.pause) clearTimeout(this.pause); if (this.quiet) clearTimeout(this.quiet); this.pause = this.quiet = null; }
  /** Stops his answer, also the part that is still being written. */
  private cancel() { this.turn++; this.running?.abort(); this.running = null; this.parts.mouth.stop(); this.clear(); }

  /** `clean` when he isn't speaking yet, so there is no echo to expect. */
  private openEars(clean = true) {
    if (clean) this.echo = '';
    this.echoed = false;
    if (this.now.muted) return;
    this.open = true;
    if (!this.now.mic) this.set({ mic: true });
    this.parts.ears.start({ words: this.hear, level: (n) => { this.loudness = n; }, lost: this.lost });
  }

  private readonly lost = (problem: EarProblem) => {
    this.open = false; this.loudness = 0;
    this.set({ problem, mic: false });
    // He can finish what he is saying, and then nobody pretends to listen.
    if (this.now.state !== 'speaking' && this.now.state !== 'thinking' && this.now.state !== 'processing') { this.clear(); this.go('fail'); }
  };

  private listen() {
    if (this.now.muted) { this.go('stop'); return; }
    if (this.now.problem) { this.go('fail'); return; }
    this.go('listen', { heard: '' });
    // When the microphone heard nothing of him, it can stay open, and no word is lost. Otherwise it starts with an empty page.
    if (this.open && !this.echoed) this.echo = ''; else this.openEars();
    this.waitForWords();
  }

  private waitForWords() {
    if (this.quiet) clearTimeout(this.quiet);
    this.quiet = setTimeout(() => { if (this.now.state === 'listening' || this.now.state === 'interrupted') { this.closeEars(); this.go('stop', { heard: '' }); } }, QUIET);
  }

  /** Whether the microphone has heard anything while he was speaking. */
  private echoed = false;

  private readonly hear = (all: string) => {
    if (!this.open) return;
    const words = this.echo ? withoutEcho(all, this.echo) : all.trim();
    const { state } = this.now;
    if (state === 'speaking' || state === 'thinking') {
      if (!interrupts(words)) { this.echoed ||= !!all.trim(); return; }
      this.cancel();
      this.go('interrupt', { heard: words });
    } else if (state === 'listening' || state === 'interrupted') { if (words === this.now.heard) return; this.set({ heard: words }); } else return;
    this.lastWord = this.clock();
    if (this.pause) clearTimeout(this.pause);
    this.waitForWords();
    const wait = pauseFor(words);
    if (Number.isFinite(wait)) this.pause = setTimeout(() => this.finish(), wait);
  };

  /** The person has finished. */
  private finish() {
    const text = this.now.heard.trim().slice(0, 500), interrupted = this.now.state === 'interrupted';
    this.clear();
    if (!text) return;
    const said = this.lastWord, heard = this.clock() - said;
    this.go('heard');
    const command = commandIn(text);
    const quietly: Look = { card: null, mood: 'happy', move: 'chat' };
    if (command?.kind === 'stop') { this.closeEars(); this.listen(); return; }
    if (command?.kind === 'mute') { this.setMuted(true); this.go('stop', { heard: '' }); return; }
    if (command?.kind === 'repeat') { void this.speak(cutSentences(this.lastAnswer || NOTHING_YET, true).ready, quietly); return; }
    if (command?.kind === 'bye') { void this.speak([BYE[this.now.voice]], { card: null, mood: 'joy', move: 'wave' }, true); return; }
    if (command?.kind === 'voice') { if (command.voice) this.setVoice(command.voice); else { this.end(); this.parts.chooseVoice(); } return; }
    if (interrupted && JUST_WAIT.test(text)) { const { yes } = voiceOf(this.now.voice); void this.speak([yes[this.turn % yes.length]!], quietly); return; }
    void this.think(text, said, heard);
  }

  private async think(text: string, said: number, heard: number) {
    this.cancel();
    this.earsWhileBusy();
    const mine = this.turn, stop = this.running = new AbortController();
    const pace: Pace = { heard, written: null, spoken: null, done: null, bytes: 0, failed: false };
    const before = this.messages;
    this.keep({ role: 'user', body: text, card: null, source: 'rules' });
    this.go('think', { saying: '', look: { card: null, mood: 'focus', move: 'think' } });
    let answer: Answer | null = null, spoken = '';
    try {
      answer = this.parts.answer(text, before, this.now.voice, stop.signal);
      const { look } = answer;
      await this.tell(answer.sentences, mine, stop.signal, {
        written: () => { pace.written ??= this.clock() - said; },
        started: (sentence, clip) => { pace.spoken ??= this.clock() - said; pace.bytes += clip.bytes; spoken = `${spoken} ${sentence}`.trim(); this.go('speak', { look, saying: spoken, own: clip.own, beat: this.now.beat + 1 }); },
      });
      pace.done = this.clock() - said;
    } catch { pace.failed = true; }
    if (spoken) { this.lastAnswer = spoken; this.keep({ role: 'coach', body: spoken, card: answer?.look.card ?? null, source: answer!.source() }); } else if (mine === this.turn) pace.failed = true;
    // An answer that was interrupted says nothing about how fast he is.
    if (mine !== this.turn) return;
    this.parts.measured(pace);
    this.running = null;
    if (pace.failed && !spoken) { this.closeEars(); this.go('fail', { problem: 'failed' }); return; }
    this.listen();
  }

  /** While he thinks and speaks, the microphone is only open for someone who wants to interrupt him. */
  private earsWhileBusy() { if (this.parts.settings.interrupt()) this.openEars(); else this.closeEars(); }

  /** Says something that isn't an answer, such as hello. */
  private async speak(sentences: string[], look: Look, last = false) {
    this.cancel();
    const mine = this.turn, stop = this.running = new AbortController();
    if (last) this.closeEars(); else this.earsWhileBusy();
    this.set({ saying: '', heard: '' });
    let spoken = '';
    try {
      await this.tell((async function* () { yield* sentences; })(), mine, stop.signal, { written: () => undefined, started: (s, clip) => { spoken = `${spoken} ${s}`.trim(); this.go('speak', { look, saying: spoken, own: clip.own, beat: this.now.beat + 1 }); } });
    } catch { /* He stays silent, and listens all the same. */ }
    if (mine !== this.turn) return;
    this.running = null;
    if (last) { this.end(); return; }
    this.listen();
  }

  /** Speaks sentence after sentence. The next ones are made while he speaks. */
  private async tell(sentences: AsyncIterable<string>, mine: number, signal: AbortSignal, on: { written: () => void; started: (sentence: string, clip: Clip) => void }) {
    const voice = voiceOf(this.now.voice);
    const queue: { sentence: string; clip: Promise<Clip> }[] = [];
    const made: Promise<unknown>[] = [];
    let wake: () => void = () => undefined, over = false, broken: unknown = null;
    const writing = (async () => {
      for await (const sentence of sentences) {
        if (signal.aborted) break;
        on.written();
        // Two at a time: enough that he never waits, and little is wasted when someone interrupts him.
        const clip = (made.at(-2) ?? Promise.resolve()).then(() => this.parts.mouth.make(sentence, voice, signal));
        made.push(clip.catch(() => undefined));
        queue.push({ sentence, clip });
        wake();
      }
    })().catch((e: unknown) => { broken = e; }).finally(() => { over = true; wake(); });
    while (mine === this.turn) {
      const next = queue.shift();
      if (!next) { if (over) break; await new Promise<void>((done) => { wake = done; if (queue.length || over) done(); }); continue; }
      const clip = await next.clip;
      if (mine !== this.turn) break;
      this.echo = `${this.echo} ${next.sentence}`.trim();
      await clip.play(() => { if (mine === this.turn) on.started(next.sentence, clip); });
    }
    if (mine === this.turn) await writing;
    if (broken) throw broken;
  }

  private keep(message: Pick<ChatMessage, 'role' | 'body' | 'card' | 'source'>) {
    this.messages = [...this.messages, { ...message, id: `t${this.messages.length}`, created_at: new Date(this.clock()).toISOString() } as ChatMessage].slice(-12);
    this.set({ lines: [...this.now.lines, { role: message.role, body: message.body }].slice(-100) });
    this.parts.save(message);
  }
}
