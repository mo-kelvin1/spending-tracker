// Owns the SQLite database. SQLite's file access is synchronous, which browsers only allow in a worker.
import sqlite3InitModule, { type Database, type Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import type { StoredData } from '../types';
import { load, migrate, readBackup, save, saveAll, type DataKey } from './sql';

export type Legacy = Pick<Partial<StoredData>, 'transactions' | 'rules' | 'settings'>;
export type Request =
  | { op: 'open'; legacy: Legacy | null }
  | { op: 'save'; key: DataKey; value: StoredData[DataKey] }
  | { op: 'backup' }
  | { op: 'restore'; bytes: Uint8Array };

let sqlite3: Sqlite3Static;
let db: Database;

async function fileStorageAvailable(): Promise<boolean> {
  if (!('createSyncAccessHandle' in (globalThis.FileSystemFileHandle?.prototype ?? {}))) return false;
  try {
    await navigator.storage.getDirectory(); // throws in some private windows
    return true;
  } catch {
    return false;
  }
}

async function open(legacy: Legacy | null) {
  sqlite3 = await sqlite3InitModule();
  const persistent = await fileStorageAvailable();
  if (persistent) {
    // A tab that has just handed over may take a moment to let go of the files.
    for (let tries = 0; !db; tries++) {
      try {
        // preserveOnInitFailure is essential: without it, SQLite deletes the stored data when start-up
        // fails, for example because another tab still has the files open.
        // forceReinitIfPreviouslyFailed lets the retry run; it's documented but missing from the types.
        const options = { name: 'momo-pool', preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: true };
        const pool = await sqlite3.installOpfsSAHPoolVfs(options);
        db = new pool.OpfsSAHPoolDb('/momo.sqlite');
      } catch (e) {
        if (tries >= 15) throw e;
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  } else db = new sqlite3.oo1.DB(':memory:');
  migrate(db);

  // First run after the move from localStorage: bring the old data across.
  let data = load(db);
  if (legacy && !data.transactions.length && !data.rules.length) {
    const ids = new Set<string>();
    const transactions = (legacy.transactions ?? []).filter((t) => !ids.has(t.id) && ids.add(t.id));
    saveAll(db, { ...data, transactions, rules: legacy.rules ?? [], settings: { ...data.settings, ...legacy.settings } });
    data = load(db);
    if (data.transactions.length !== transactions.length) throw new Error("Couldn't move your existing data into the new database.");
  }
  return { data, persistent };
}

async function run(req: Request): Promise<unknown> {
  switch (req.op) {
    case 'open':
      return open(req.legacy);
    case 'save':
      return save(db, req.key, req.value);
    case 'backup':
      return sqlite3.capi.sqlite3_js_db_export(db.pointer!);
    case 'restore':
      return saveAll(db, readBackup(sqlite3, req.bytes));
  }
}

addEventListener('message', async (e: MessageEvent<{ id: number; req: Request }>) => {
  const { id, req } = e.data;
  try {
    postMessage({ id, result: await run(req) });
  } catch (err) {
    postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
});
