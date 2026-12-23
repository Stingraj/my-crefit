import type { Db, Value } from './types';

/** The bare minimum a SQLite driver must offer. */
type Driver = {
  exec: (sql: string) => Promise<unknown>;
  run: (sql: string, params: Value[]) => Promise<unknown>;
  all: <T>(sql: string, params: Value[]) => Promise<T[]>;
};

/**
 * One queue for every statement. SQLite has a single connection here, so without
 * the queue an unrelated write could slip into an open transaction and be rolled
 * back with it. Work inside a transaction uses its own handle, which skips the queue.
 */
export function createDb(driver: Driver): Db {
  let tail: Promise<unknown> = Promise.resolve();
  const queue = <T>(work: () => Promise<T>): Promise<T> => {
    const next = tail.then(work, work);
    tail = next.catch(() => undefined);
    return next;
  };
  const tx: Db = {
    exec: async (sql) => { await driver.exec(sql); },
    run: async (sql, params = []) => { await driver.run(sql, [...params]); },
    all: (sql, params = []) => driver.all(sql, [...params]),
    transaction: (work) => work(tx),
  };
  return {
    exec: (sql) => queue(() => tx.exec(sql)),
    run: (sql, params) => queue(() => tx.run(sql, params)),
    all: (sql, params) => queue(() => tx.all(sql, params)),
    transaction: (work) => queue(async () => {
      await driver.exec('BEGIN');
      try {
        await work(tx);
        await driver.exec('COMMIT');
      } catch (error) {
        await driver.exec('ROLLBACK');
        throw error;
      }
    }),
  };
}
