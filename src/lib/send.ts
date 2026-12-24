import { Share } from 'react-native';

export type Sent = 'sent' | 'copied' | 'closed' | 'failed';

/** Hands a text to the phone's share sheet. */
export async function sendText(message: string): Promise<Sent> {
  try { return (await Share.share({ message })).action === Share.dismissedAction ? 'closed' : 'sent'; } catch { return 'failed'; }
}
