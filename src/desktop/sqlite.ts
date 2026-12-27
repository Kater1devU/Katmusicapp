// expo-sqlite for the computer version: the calls data/db.ts makes, answered by the shell's database file
import { desktop } from './bridge';

const flat = (a: unknown[]) => (a.length === 1 && Array.isArray(a[0]) ? (a[0] as unknown[]) : a);
export function openDatabaseSync(_name: string) {
  if (!desktop) throw new Error('no database in a plain web page');
  const d = desktop.db;
  const db = {
    execSync: (sql: string) => d.exec(sql),
    getAllSync: (sql: string, ...a: unknown[]) => d.all(sql, flat(a)),
    getFirstSync: (sql: string, ...a: unknown[]) => d.all(sql, flat(a))[0] ?? null,
    runSync: (sql: string, ...a: unknown[]) => d.run(sql, flat(a)),
    withTransactionSync(f: () => void) {
      d.exec('BEGIN');
      try {
        f();
        d.exec('COMMIT');
      } catch (e) {
        d.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db;
}
