import type { Repo } from '@/db/repo';
import { shareOf, type SharedCopy } from '@/domain/share';

import { loadLibrary } from './library';

/** What followers would see of a finished session. Null when there is no such session. */
export async function previewShare(repo: Repo, id: string): Promise<SharedCopy | null> {
  const session = await repo.session(id);
  if (!session?.finished_at) return null;
  return shareOf(session, await repo.sets(), await loadLibrary(repo));
}

/** Shares one finished session with approved followers. It goes out with the next sync. */
export async function shareSession(repo: Repo, id: string) {
  const copy = await previewShare(repo, id);
  if (!copy) throw new Error('Only a finished session can be shared.');
  await repo.saveShare(id, copy);
}

/** After a session was corrected: followers see the new numbers. A private session stays private. */
export async function refreshShare(repo: Repo, id: string) {
  const state = await repo.shareState(id);
  if (state === 'shared' || state === 'sharing') await shareSession(repo, id);
}
