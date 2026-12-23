/** The small part of SQLite the app uses, so the same code runs on phones, the web and in tests. */
export type Value = string | number | null;
export type Row = Record<string, Value>;

export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly Value[]): Promise<void>;
  all<T = Row>(sql: string, params?: readonly Value[]): Promise<T[]>;
  /** Runs `work` as one unit: everything is saved or nothing is. Inside it, use `tx` and never the outer handle. */
  transaction(work: (tx: Db) => Promise<void>): Promise<void>;
}
