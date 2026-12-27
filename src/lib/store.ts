import type { Plan, Settings, Transaction } from '../types';

export const DEFAULT_SETTINGS: Settings = { lowBalance: 5, includeLoans: false, includeOwn: false };
export const DEFAULT_PLAN: Plan = { income: null, split: { needs: 50, wants: 30, savings: 20 }, until: '' };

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

export function downloadText(name: string, data: string | Uint8Array<ArrayBuffer>, mime = 'text/csv') {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
