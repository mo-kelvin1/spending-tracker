// The page's side of the database: starts the worker and makes sure only one tab uses it at a time.
import type { StoredData } from '../types';
import type { Legacy, Request } from './db.worker';
import type { DataKey } from './sql';

export type DbState =
  | { status: 'opening' }
  | { status: 'ready'; data: StoredData; persistent: boolean; saveError?: string }
  | { status: 'elsewhere' } // open in another tab or window
  | { status: 'error'; message: string };

let state: DbState = { status: 'opening' };
const listeners = new Set<() => void>();
export const getDbState = () => state;
export const subscribeDb = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
function setState(s: DbState) {
  state = s;
  listeners.forEach((f) => f());
}

let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();

function call<T>(req: Request): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (!worker) return reject(new Error('The database is closed.'));
    waiting.set(++nextId, { resolve, reject });
    worker.postMessage({ id: nextId, req });
  });
}

function startWorker() {
  worker = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
    const w = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.error !== undefined) w?.reject(new Error(e.data.error));
    else w?.resolve(e.data.result as never);
  };
  worker.onerror = (e) => stopWorker(e.message || "The database couldn't start.");
}

function stopWorker(reason: string) {
  worker?.terminate();
  worker = null;
  waiting.forEach((w) => w.reject(new Error(reason)));
  waiting.clear();
}

// Versions before the database kept everything in localStorage under these keys.
const LEGACY = { transactions: 'momo.transactions.v1', rules: 'momo.rules.v1', settings: 'momo.settings.v1' } as const;

function readLegacy(): Legacy | null {
  const out: Record<string, unknown> = {};
  for (const [key, name] of Object.entries(LEGACY)) {
    const s = localStorage.getItem(name);
    try {
      if (s) out[key] = JSON.parse(s);
    } catch {
      /* unreadable: the old version ignored it too */
    }
  }
  return Object.keys(out).length ? (out as Legacy) : null;
}

/** Opens the database. With `takeOver`, the tab that has it open is asked to let go. */
export function openDb(takeOver = false) {
  if (!navigator.locks) return setState({ status: 'error', message: 'This browser can only store data on a secure (https) address, or it needs an update.' });
  setState({ status: 'opening' });
  navigator.locks
    .request('momo-db', takeOver ? { steal: true } : { ifAvailable: true }, async (lock) => {
      if (!lock) return setState({ status: 'elsewhere' });
      try {
        startWorker();
        const legacy = readLegacy();
        const { data, persistent } = await call<{ data: StoredData; persistent: boolean }>({ op: 'open', legacy });
        if (legacy && persistent) Object.values(LEGACY).forEach((name) => localStorage.removeItem(name));
        setState({ status: 'ready', data, persistent });
        // Ask the browser not to clear the data when the device runs low on space.
        if (persistent) navigator.storage.persist?.().catch(() => {});
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        stopWorker(message);
        // If another tab took over while this one was opening, say that instead.
        if (state.status !== 'elsewhere') setState({ status: 'error', message });
        return;
      }
      await new Promise(() => {}); // hold the lock for as long as the page is open
    })
    .catch(() => {
      // Another tab took over.
      setState({ status: 'elsewhere' });
      stopWorker('This app was opened in another tab.');
    });
}

export function saveData<K extends DataKey>(key: K, value: StoredData[K]) {
  call({ op: 'save', key, value }).then(
    () => state.status === 'ready' && state.saveError && setState({ ...state, saveError: undefined }),
    (e: Error) => state.status === 'ready' && setState({ ...state, saveError: e.message }),
  );
}

export const backupDb = () => call<Uint8Array<ArrayBuffer>>({ op: 'backup' });
export const restoreDb = (bytes: Uint8Array) => call<void>({ op: 'restore', bytes });
