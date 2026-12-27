// The database schema, and reading/writing the app's data. Runs in db.worker.ts (and in Node for tests).
import type { Database, Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import type { StoredData } from '../types';
import { DEFAULT_PLAN, DEFAULT_SETTINGS } from './store';

export const SCHEMA_VERSION = 1;

const SCHEMA = `
CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  grp TEXT NOT NULL,
  category TEXT NOT NULL,
  party TEXT NOT NULL,
  amount REAL NOT NULL,
  fee REAL NOT NULL,
  balance_before REAL NOT NULL,
  balance_after REAL NOT NULL,
  type TEXT,
  note TEXT,
  source TEXT NOT NULL
);
CREATE INDEX transactions_date ON transactions (date, time);
CREATE TABLE rules (
  id TEXT PRIMARY KEY,
  field TEXT NOT NULL,
  contains TEXT NOT NULL,
  category TEXT NOT NULL,
  grp TEXT,
  direction TEXT
);
CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  category TEXT NOT NULL,
  amount REAL NOT NULL,
  note TEXT NOT NULL,
  paid_with TEXT NOT NULL
);
CREATE TABLE goals (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  target REAL NOT NULL,
  saved REAL NOT NULL,
  start_saved REAL NOT NULL,
  start_date TEXT NOT NULL,
  target_date TEXT NOT NULL
);
CREATE TABLE budgets (
  category TEXT PRIMARY KEY,
  bucket TEXT NOT NULL,
  monthly_limit REAL
);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

/** For each list table: [property in the app, column in the database]. */
const TABLES = {
  transactions: [
    ['id', 'id'], ['date', 'date'], ['time', 'time'], ['direction', 'direction'], ['group', 'grp'], ['category', 'category'], ['party', 'party'], ['amount', 'amount'],
    ['fee', 'fee'], ['balanceBefore', 'balance_before'], ['balanceAfter', 'balance_after'], ['type', 'type'], ['note', 'note'], ['source', 'source'],
  ],
  rules: [['id', 'id'], ['field', 'field'], ['contains', 'contains'], ['category', 'category'], ['group', 'grp'], ['direction', 'direction']],
  expenses: [['id', 'id'], ['date', 'date'], ['direction', 'direction'], ['category', 'category'], ['amount', 'amount'], ['note', 'note'], ['paidWith', 'paid_with']],
  goals: [['id', 'id'], ['name', 'name'], ['target', 'target'], ['saved', 'saved'], ['startSaved', 'start_saved'], ['startDate', 'start_date'], ['targetDate', 'target_date']],
  budgets: [['category', 'category'], ['bucket', 'bucket'], ['limit', 'monthly_limit']],
} as const;

type ListKey = keyof typeof TABLES;
export type DataKey = keyof StoredData;
const LIST_KEYS = Object.keys(TABLES) as ListKey[];
/** Optional in the app's types: a NULL is left out. A budget's NULL limit means "no limit" and is kept. */
const OPTIONAL = new Set(['group', 'direction', 'type', 'note']);

export function migrate(db: Database) {
  const version = Number(db.selectValue('PRAGMA user_version'));
  if (version > SCHEMA_VERSION) throw new Error('This data was saved by a newer version of the app. Reload to update the app.');
  if (version < 1) db.transaction(() => db.exec(`${SCHEMA} PRAGMA user_version = 1;`));
}

export function save<K extends DataKey>(db: Database, key: K, value: StoredData[K]) {
  db.transaction(() => write(db, key, value));
}

export function saveAll(db: Database, data: StoredData) {
  db.transaction(() => {
    for (const key of Object.keys(data) as DataKey[]) write(db, key, data[key]);
  });
}

function write(db: Database, key: DataKey, value: StoredData[DataKey]) {
  if (key === 'settings' || key === 'plan') {
    db.exec({ sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', bind: [key, JSON.stringify(value)] });
    return;
  }
  const cols = TABLES[key];
  db.exec(`DELETE FROM ${key}`);
  const stmt = db.prepare(`INSERT INTO ${key} (${cols.map((c) => c[1]).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`);
  try {
    for (const row of value as unknown as Record<string, string | number | null | undefined>[]) stmt.bind(cols.map(([prop]) => row[prop] ?? null)).stepReset();
  } finally {
    stmt.finalize();
  }
}

export function load(db: Database): StoredData {
  const lists = Object.fromEntries(
    LIST_KEYS.map((key) => {
      const cols = TABLES[key];
      // rowid keeps the saved order, which matters for rules (later ones win).
      const rows = db.selectArrays(`SELECT ${cols.map((c) => c[1]).join(', ')} FROM ${key} ORDER BY rowid`);
      return [key, rows.map((r) => Object.fromEntries(cols.map(([prop], i) => [prop, r[i]]).filter(([prop, v]) => v !== null || !OPTIONAL.has(prop as string))))];
    }),
  ) as unknown as Omit<StoredData, 'settings' | 'plan'>;
  const kv = (key: string) => JSON.parse((db.selectValue('SELECT value FROM settings WHERE key = ?', [key]) as string | undefined) ?? '{}');
  return { ...lists, settings: { ...DEFAULT_SETTINGS, ...kv('settings') }, plan: { ...DEFAULT_PLAN, ...kv('plan') } };
}

/** Reads a backup file without touching the live database. Throws if it isn't one of ours. */
export function readBackup(sqlite3: Sqlite3Static, bytes: Uint8Array): StoredData {
  const notOurs = new Error("That file isn't a backup from this app.");
  if (new TextDecoder().decode(bytes.subarray(0, 15)) !== 'SQLite format 3') throw notOurs;
  const db = new sqlite3.oo1.DB(':memory:');
  try {
    const { capi, wasm } = sqlite3;
    const p = wasm.allocFromTypedArray(bytes);
    db.checkRc(capi.sqlite3_deserialize(db.pointer!, 'main', p, bytes.length, bytes.length, capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE));
    let ok = false;
    try {
      ok = db.selectValue('PRAGMA integrity_check') === 'ok' && Number(db.selectValue('PRAGMA user_version')) > 0;
    } catch {
      /* damaged file */
    }
    if (!ok) throw notOurs;
    migrate(db);
    return load(db);
  } finally {
    db.close();
  }
}
