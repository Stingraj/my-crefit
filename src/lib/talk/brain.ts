import type { VoiceId } from '@/content/voices';
import type { ChatMessage } from '@/db';
import { coachFacts, reply, shareable, staysPrivate, type Card } from '@/domain/chat';
import { cutSentences } from '@/domain/speech';
import { answersItself, maySay } from '@/domain/talk';
import type { History } from '@/domain/today';
import type { Mood, MoveName } from '@/mo/Mo';

/** What the answer is about, known before its first word. */
export type Look = { card: Card | null; mood: Mood; move: MoveName };
export type Answer = { look: Look; /** Sentences in the order he says them. */ sentences: AsyncIterable<string>; /** Who wrote it, known at the end. */ source: () => ChatMessage['source'] };
export type Question = { text: string; history: History; /** The conversation so far, oldest first. */ messages: readonly ChatMessage[]; voice: VoiceId; signal: AbortSignal };
/** Asks the AI. Gives pieces of text as they arrive, or null when there is no AI to ask. */
export type AskAloud = (body: { question: string; facts: string[]; recent: { role: string; body: string }[]; voice: VoiceId; name: string }, signal: AbortSignal) => Promise<AsyncIterable<string> | null>;

/** Someone waits in silence, so an answer that hasn't begun by now is given by the fixed rules. */
const PATIENCE = 9000;
const NO_GUESS = 'I’d have to guess at that, and I don’t want to tell you a wrong number. Ask me about something you saved.';
const CUT_OFF = 'Sorry, I lost my connection for a moment. Ask me that again?';

async function* spoken(text: string) { for (const sentence of cutSentences(text, true).ready) yield sentence; }

/**
 * Answers one question. What is serious and what can be counted is answered by the fixed rules, at once and without
 * sending anything. Everything else goes to the AI when it is turned on, and each of its sentences is checked before he says it.
 */
export function answer({ text, history, messages, voice, signal }: Question, ask: AskAloud | null): Answer {
  const fixed = reply(text, history, new Date());
  const look: Look = { card: fixed.card, mood: fixed.mood, move: fixed.move };
  if (!ask || staysPrivate(text, history.library) || answersItself(text, history)) return { look, sentences: spoken(fixed.body), source: () => 'rules' };

  let source: ChatMessage['source'] = 'ai';
  const byRules = (instead?: string) => { source = 'rules'; return spoken(fixed.topic === 'unknown' && instead ? instead : fixed.body); };
  const facts = coachFacts(history);
  const recent = shareable(messages, history.library).map(({ role, body }) => ({ role, body }));
  // Numbers someone told him in this conversation are known too.
  const known = [...facts, ...recent.filter((m) => m.role === 'user').map((m) => m.body)];

  async function* sentences(): AsyncGenerator<string> {
    let said = 0, held = 0;
    const stop = new AbortController(), leave = () => stop.abort();
    signal.addEventListener('abort', leave);
    const timer = setTimeout(leave, PATIENCE);
    const check = function* (found: string[]) { for (const s of found) if (maySay(s, known, text, history)) { said++; yield s; } else held++; };
    try {
      const pieces = await ask!({ question: text, facts, recent, voice, name: history.profile.coach_name }, stop.signal);
      if (!pieces) { yield* byRules(CUT_OFF); return; }
      let buffer = '';
      for await (const piece of pieces) {
        clearTimeout(timer);
        const cut = cutSentences(buffer + piece, false);
        buffer = cut.rest;
        yield* check(cut.ready);
      }
      yield* check(cutSentences(buffer, true).ready);
      if (!said && !signal.aborted) yield* byRules(held ? NO_GUESS : CUT_OFF);
    } catch {
      // Half an answer is better than starting again with another one.
      if (!said && !signal.aborted) yield* byRules(CUT_OFF);
    } finally { clearTimeout(timer); signal.removeEventListener('abort', leave); stop.abort(); }
  }
  // An AI answer about something the rules don't know has no card, and he just talks.
  return { look: fixed.topic === 'unknown' ? { card: null, mood: 'happy', move: 'chat' } : look, sentences: sentences(), source: () => source };
}
