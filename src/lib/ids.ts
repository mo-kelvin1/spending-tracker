import type { Transaction } from '../types';

/**
 * A stable id from the transaction's own content, so importing the same statement
 * twice (or two overlapping statements) doesn't create duplicates.
 * `seq` separates genuinely identical rows within one file.
 */
export function txId(t: Omit<Transaction, 'id'>, seq: number): string {
  const key = [t.date, t.time, t.direction, t.amount.toFixed(2), t.balanceBefore.toFixed(2), t.balanceAfter.toFixed(2), t.party].join('|');
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Rows that agree on all of the above (same minute, same balances) are true duplicates
  // only if they come from overlapping files; keep seq out unless balances are missing.
  const needsSeq = t.balanceBefore === 0 && t.balanceAfter === 0;
  return (h >>> 0).toString(36) + (needsSeq ? `-${seq}` : '');
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}
