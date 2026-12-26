import type { Rule, Settings, Transaction } from '../types';

// Everything stays in this browser's localStorage. Nothing is sent anywhere.
const K_TX = 'momo.transactions.v1';
const K_RULES = 'momo.rules.v1';
const K_SETTINGS = 'momo.settings.v1';

export const DEFAULT_SETTINGS: Settings = { lowBalance: 5, includeLoans: false, includeOwn: false };

function read<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const loadTransactions = () => read<Transaction[]>(K_TX, []);
export const saveTransactions = (t: Transaction[]) => localStorage.setItem(K_TX, JSON.stringify(t));
export const loadRules = () => read<Rule[]>(K_RULES, []);
export const saveRules = (r: Rule[]) => localStorage.setItem(K_RULES, JSON.stringify(r));
export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...read<Partial<Settings>>(K_SETTINGS, {}) });
export const saveSettings = (s: Settings) => localStorage.setItem(K_SETTINGS, JSON.stringify(s));

/** Merges new rows into existing ones, skipping duplicates by id, and keeps chronological order. */
export function mergeTransactions(existing: Transaction[], incoming: Transaction[]): { merged: Transaction[]; added: number } {
  const seen = new Set(existing.map((t) => t.id));
  const fresh = incoming.filter((t) => !seen.has(t.id) && (seen.add(t.id), true));
  const merged = [...existing, ...fresh].sort(chrono);
  return { merged, added: fresh.length };
}

export function chrono(a: Transaction, b: Transaction): number {
  return a.date.localeCompare(b.date) || a.time.localeCompare(b.time);
}

export function downloadText(name: string, text: string, mime = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
