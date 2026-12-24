import { useRepo } from '@/db';

/** What GPS recorded, and small drawings of the routes that are on this phone. */
export const useOutings = () => useRepo(async (repo) => ({ outings: await repo.outings(), shapes: await repo.shapes() }));
