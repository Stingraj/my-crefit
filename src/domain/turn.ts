/** Whose turn it is to speak: when someone has finished, and whether a sound was them or Mo himself. */

const wordsOf = (text: string) => text.toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Words that promise more. After "I ran and" people think, and Mo waits. */
const GOES_ON = new Set(['and', 'but', 'or', 'so', 'because', 'cause', 'if', 'when', 'that', 'the', 'a', 'an', 'my', 'to', 'of', 'for', 'with', 'in', 'on', 'at', 'is', 'was', 'um', 'uh', 'er', 'hmm', 'like', 'then', 'about', 'i', 'im', 'its', 'than', 'from', 'aur', 'lekin', 'toh', 'matlab']);
/** How long it has to be quiet after someone's last word, in milliseconds. */
export const PAUSE = 850, LONG_PAUSE = 1700, SHORT_PAUSE = 550;

/** How long to wait before a silence counts as the end of what someone says. */
export function pauseFor(heard: string): number {
  const words = wordsOf(heard), last = words.at(-1);
  if (!last) return Infinity;
  if (GOES_ON.has(last) || /[,…-]\s*$/.test(heard)) return LONG_PAUSE;
  return /[?!]\s*$/.test(heard) ? SHORT_PAUSE : PAUSE;
}

/** Two words that a microphone could confuse: the same, or the same but for an ending or one letter. */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return false;
  if (a.startsWith(b) || b.startsWith(a)) return true;
  return a.length === b.length && [...a].filter((c, i) => c !== b[i]).length === 1;
}

/**
 * What someone else said while Mo was speaking. The microphone also hears Mo from the loudspeaker, so words
 * that follow his own text are taken off the front. What is left was said by the user.
 */
export function withoutEcho(heard: string, saying: string): string {
  const raw = heard.trim().split(/\s+/).filter((w) => wordsOf(w).length), his = wordsOf(saying);
  let next = -1, echo = 0, misses = 0;
  for (const [i, word] of raw.entries()) {
    // The words of one entry, like "push-ups", stay together.
    const found = wordsOf(word).every((w) => {
      // From where he was, and never far ahead: the microphone hears him in order.
      const from = next < 0 ? 0 : next + 1, to = next < 0 ? his.length : Math.min(his.length, next + 7);
      for (let at = from; at < to; at++) if (alike(his[at]!, w)) { next = at; return true; }
      return false;
    });
    if (found) { echo = i + 1; misses = 0; } else if (++misses > 2) break;
  }
  return raw.slice(echo).join(' ');
}

/** Short words that people use to stop someone. */
const STOPPERS = new Set(['stop', 'wait', 'hey', 'mo', 'hold', 'pause', 'quiet', 'enough', 'sorry', 'excuse', 'no', 'ruko', 'bas', 'aagu', 'agu']);
/** Sounds people make while they listen. They don't want him to stop. */
const NODDING = new Set(['yeah', 'yes', 'yep', 'ok', 'okay', 'mhm', 'hmm', 'mm', 'uh', 'huh', 'aha', 'right', 'sure', 'cool', 'nice', 'wow', 'haan', 'ha', 'haha', 'accha', 'oh']);

/** Whether what someone said while Mo was speaking means that they want to talk. */
export function interrupts(said: string): boolean {
  const words = wordsOf(said);
  if (words.some((w) => STOPPERS.has(w))) return true;
  return words.filter((w) => !NODDING.has(w)).length >= 2;
}
