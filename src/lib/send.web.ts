export type Sent = 'sent' | 'copied' | 'closed' | 'failed';

/** Browsers on phones can share. Others copy the text, so it can be pasted. */
export async function sendText(message: string): Promise<Sent> {
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ text: message }); return 'sent'; } catch (e) { if ((e as Error).name === 'AbortError') return 'closed'; }
  }
  try { await navigator.clipboard.writeText(message); return 'copied'; } catch { return 'failed'; }
}
