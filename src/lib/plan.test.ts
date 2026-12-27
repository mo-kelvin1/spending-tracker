import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { describe, expect, it } from 'vitest';
import type { Expense, Goal, StoredData, Transaction } from '../types';
import { addMonths } from './format';
import { baseline, categoryPlans, defaultBucket, FEES, goalStatus, moneyByMonth, monthsUntil } from './plan';
import { load, migrate, readBackup, save, saveAll } from './sql';
import { DEFAULT_PLAN, DEFAULT_SETTINGS } from './store';

let n = 0;
const tx = (date: string, direction: 'in' | 'out', amount: number, over: Partial<Transaction> = {}): Transaction => ({
  id: `t${++n}`, date, time: '09:00', direction, group: 'main', category: direction === 'in' ? 'Received from people & organisations' : 'Food', party: 'Ama', amount, fee: 0, balanceBefore: 0, balanceAfter: 0, source: 'x', ...over,
});
const ex = (date: string, amount: number, over: Partial<Expense> = {}): Expense => ({ id: `e${++n}`, date, direction: 'out', category: 'Food', amount, note: '', paidWith: 'other', ...over });

describe('plan', () => {
  it('does not count withdrawn cash twice', () => {
    const txs = [tx('2026-01-02', 'out', 100, { category: 'Cash withdrawal', fee: 1 })];
    const m = moneyByMonth(txs, [ex('2026-01-03', 60, { paidWith: 'momo-cash' }), ex('2026-01-04', 20)]).get('2026-01')!;
    expect(Object.fromEntries(m.spent)).toEqual({ 'Cash withdrawal': 40, [FEES]: 1, Food: 80 });
  });

  it('leaves out loans and own-account moves', () => {
    const m = moneyByMonth([tx('2026-01-02', 'in', 500, { group: 'loan' }), tx('2026-01-02', 'out', 50, { group: 'own' })], []).get('2026-01')!;
    expect(m.income).toBe(0);
    expect(m.spent.size).toBe(0);
  });

  it('averages full months only, counting quiet ones', () => {
    const txs = [
      tx('2025-12-20', 'in', 9999), // partial first month
      tx('2026-01-01', 'in', 1000), tx('2026-01-10', 'out', 300),
      tx('2026-03-01', 'in', 1000), tx('2026-03-10', 'out', 300),
      tx('2026-04-05', 'in', 9999), // current month
    ];
    const b = baseline(txs, [ex('2026-03-02', 30)], '2026-04-10')!;
    expect(b.income).toBeCloseTo(2000 / 3, 1); // January, an empty February, March
    expect(b.spent.get('Food')).toBeCloseTo(210, 1);
  });

  it('scales up a short stretch, and refuses a very short one', () => {
    expect(baseline([tx('2026-01-10', 'in', 100), tx('2026-01-24', 'in', 100)], [], '2026-02-10')!.income).toBeCloseTo((200 / 15) * (365.25 / 12), 1);
    expect(baseline([tx('2026-01-10', 'in', 100)], [], '2026-02-10')).toBeNull();
  });

  it('suggests limits that fit the split', () => {
    const base = { income: 1000, basis: '', spent: new Map([['Food', 600], ['Rent', 400], ['Betting', 100]]) };
    const rows = categoryPlans(base, [], [], { needs: 500, wants: 300, savings: 200 });
    expect(rows.map((r) => [r.category, r.bucket, r.suggested])).toEqual([['Food', 'needs', 300], ['Rent', 'needs', 200], ['Betting', 'wants', 100]]);
    expect(defaultBucket('Susu')).toBe('savings');
  });

  it('works out what a goal needs', () => {
    const g: Goal = { id: 'g', name: 'Laptop', target: 1200, saved: 0, startSaved: 0, startDate: '2026-01-01', targetDate: '2027-01-01' };
    expect(goalStatus(g, '2026-01-01').perMonth).toBeCloseTo(100, 0);
    expect(goalStatus(g, '2026-01-01').state).toBe('on track');
    expect(goalStatus(g, '2026-07-01').state).toBe('behind');
    expect(goalStatus({ ...g, saved: 700 }, '2026-07-01').state).toBe('on track');
    expect(goalStatus({ ...g, saved: 1000 }, '2026-12-27').perMonth).toBe(200);
    expect(goalStatus(g, '2027-02-01').state).toBe('late');
    expect(goalStatus({ ...g, saved: 1300 }, '2027-02-01').state).toBe('done');
    expect(monthsUntil('2026-05-01', '2026-01-01')).toBe(0);
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28');
  });
});

describe('sqlite', async () => {
  const sqlite3 = await sqlite3InitModule();
  const data: StoredData = {
    transactions: [tx('2026-01-02', 'out', 12.34, { note: "Esi's bar" }), tx('2026-01-01', 'in', 5)],
    rules: [{ id: 'z', field: 'party', contains: 'a', category: 'A' }, { id: 'a', field: 'any', contains: 'b', category: 'B', group: 'own', direction: 'out' }],
    settings: { ...DEFAULT_SETTINGS, lowBalance: 9 },
    expenses: [ex('2026-01-03', 4)],
    goals: [{ id: 'g', name: 'Laptop', target: 10, saved: 1, startSaved: 0, startDate: '2026-01-01', targetDate: '2026-02-01' }],
    budgets: [{ category: 'Food', bucket: 'needs', limit: null }, { category: 'Fun', bucket: 'wants', limit: 50 }],
    plan: { ...DEFAULT_PLAN, income: 800 },
  };
  const fresh = () => {
    const db = new sqlite3.oo1.DB(':memory:');
    migrate(db);
    return db;
  };

  it('starts empty, round-trips everything and restores from a backup', () => {
    const db = fresh();
    expect(load(db)).toEqual({ transactions: [], rules: [], settings: DEFAULT_SETTINGS, expenses: [], goals: [], budgets: [], plan: DEFAULT_PLAN });
    saveAll(db, data);
    migrate(db);
    expect(load(db)).toEqual(data);
    expect(readBackup(sqlite3, sqlite3.capi.sqlite3_js_db_export(db.pointer!))).toEqual(data);
  });

  it('keeps the old rows when a save fails', () => {
    const db = fresh();
    saveAll(db, data);
    expect(() => save(db, 'transactions', [data.transactions[0], data.transactions[0]])).toThrow();
    expect(load(db)).toEqual(data);
  });

  it('refuses files that are not backups', () => {
    expect(() => readBackup(sqlite3, new TextEncoder().encode('hello'))).toThrow(/backup/);
    const other = new sqlite3.oo1.DB(':memory:');
    other.exec('CREATE TABLE t (x)');
    expect(() => readBackup(sqlite3, sqlite3.capi.sqlite3_js_db_export(other.pointer!))).toThrow(/backup/);
  });
});
