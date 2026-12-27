// Budgeting and saving calculations (pure functions).
import type { Bucket, Budget, Expense, Goal, Settings, Transaction } from '../types';
import { inScope } from './analysis';
import { addDays, daysBetween, round2 } from './format';

export const BUCKETS: Bucket[] = ['needs', 'wants', 'savings'];
export const FEES = 'MoMo fees';
const CASH_OUT = 'Cash withdrawal';
const DAYS_PER_MONTH = 365.25 / 12;

// Plans are about money earned and spent, so loans and own-account moves never count.
const SCOPE: Settings = { lowBalance: 0, includeLoans: false, includeOwn: false };

const NEEDS = /airtime|data|electric|water|bill|knust|school|fees|tuition|rent|food|grocer|market|transport|fuel|trotro|health|hospital|pharmac|medic|family|tithe|insurance|debit|sent to|cash withdrawal/i;
const SAVINGS = /saving|susu|invest|t-?bill|pension|mutual fund/i;

/** A starting guess, which the owner can change on the Plan tab. */
export function defaultBucket(category: string): Bucket {
  if (SAVINGS.test(category)) return 'savings';
  return NEEDS.test(category) ? 'needs' : 'wants';
}

// ---------- what was earned and spent ----------

export interface MonthMoney {
  income: number;
  spent: Map<string, number>; // by category, fees included as their own category
}

/** Statement transactions and hand-logged expenses together, by month (YYYY-MM). */
export function moneyByMonth(txs: Transaction[], expenses: Expense[]): Map<string, MonthMoney> {
  const months = new Map<string, MonthMoney>();
  const at = (date: string) => {
    const k = date.slice(0, 7);
    let m = months.get(k);
    if (!m) months.set(k, (m = { income: 0, spent: new Map() }));
    return m;
  };
  const add = (m: MonthMoney, cat: string, x: number) => x && m.spent.set(cat, round2((m.spent.get(cat) ?? 0) + x));
  for (const t of txs) {
    const m = at(t.date);
    add(m, FEES, t.fee);
    if (!inScope(t, SCOPE)) continue;
    if (t.direction === 'in') m.income = round2(m.income + t.amount);
    else add(m, t.category, t.amount);
  }
  for (const e of expenses) {
    const m = at(e.date);
    if (e.direction === 'in') {
      m.income = round2(m.income + e.amount);
      continue;
    }
    // Cash taken out of MoMo was already counted as a withdrawal: move it to its real category.
    if (e.paidWith === 'momo-cash') add(m, CASH_OUT, -Math.min(e.amount, m.spent.get(CASH_OUT) ?? 0));
    add(m, e.category, e.amount);
  }
  return months;
}

export interface Baseline {
  income: number; // per month
  spent: Map<string, number>; // per month, by category
  /** What the averages are based on, for display. */
  basis: string;
}

/**
 * Typical monthly income and spending: the average of the last `n` complete months.
 * With no complete month yet, a shorter stretch (two weeks or more) is scaled up to a month.
 */
export function baseline(txs: Transaction[], expenses: Expense[], today: string, n = 3): Baseline | null {
  const dates = (txs.length ? txs : expenses).map((x) => x.date).sort();
  if (!dates.length) return null;
  const first = dates[0];
  // Statements end where they end; hand-logged expenses run up to today.
  const last = txs.length ? dates[dates.length - 1] : today;
  const byMonth = moneyByMonth(txs, expenses);

  // A month is complete if the data starts by about its first days and runs to about its end.
  const complete: string[] = [];
  for (let m = first.slice(0, 7); m <= last.slice(0, 7) && m < today.slice(0, 7); m = addDays(`${m}-28`, 7).slice(0, 7)) {
    const next = `${addDays(`${m}-28`, 7).slice(0, 7)}-01`;
    if (daysBetween(`${m}-01`, first) <= 3 && daysBetween(last, addDays(next, -1)) <= 3) complete.push(m);
  }
  let used = complete.slice(-n);
  let divide = used.length;
  let basis = used.length === 1 ? `your last full month (${used[0]})` : `your last ${used.length} full months`;
  if (!used.length) {
    const days = daysBetween(first, last) + 1;
    if (days < 14) return null;
    used = [...byMonth.keys()].filter((m) => m >= first.slice(0, 7) && m <= last.slice(0, 7));
    divide = days / DAYS_PER_MONTH;
    basis = `${days} days of data, scaled to a month`;
  }
  let income = 0;
  const spent = new Map<string, number>();
  for (const m of used) {
    const row = byMonth.get(m);
    if (!row) continue;
    income += row.income;
    for (const [c, x] of row.spent) spent.set(c, (spent.get(c) ?? 0) + x);
  }
  for (const [c, x] of spent) spent.set(c, round2(x / divide));
  return { income: round2(income / divide), spent, basis };
}

// ---------- dividing the money ----------

export interface CategoryPlan {
  category: string;
  bucket: Bucket;
  average: number; // per month
  limit: number | null;
  /** The average, scaled down if its bucket is over its share of income. */
  suggested: number;
}

export function categoryPlans(base: Baseline | null, extra: Iterable<string>, budgets: Budget[], allowance: Record<Bucket, number>): CategoryPlan[] {
  const chosen = new Map(budgets.map((b) => [b.category, b]));
  const cats = new Set([...(base?.spent.keys() ?? []), ...extra, ...chosen.keys()]);
  const rows = [...cats].map((category) => ({
    category,
    bucket: chosen.get(category)?.bucket ?? defaultBucket(category),
    average: base?.spent.get(category) ?? 0,
    limit: chosen.get(category)?.limit ?? null,
  }));
  const totals = bucketTotals(rows.map((r) => [r.bucket, r.average]));
  return rows
    .map((r) => {
      const fits = r.bucket === 'savings' || totals[r.bucket] <= allowance[r.bucket];
      return { ...r, suggested: Math.floor(fits ? r.average : (r.average * allowance[r.bucket]) / totals[r.bucket]) };
    })
    .sort((a, b) => b.average - a.average || a.category.localeCompare(b.category));
}

export function bucketTotals(rows: [Bucket, number][]): Record<Bucket, number> {
  const out = { needs: 0, wants: 0, savings: 0 };
  for (const [b, x] of rows) out[b] = round2(out[b] + x);
  return out;
}

// ---------- saving towards a date ----------

export const monthsUntil = (from: string, to: string) => Math.max(0, daysBetween(from, to)) / DAYS_PER_MONTH;

export interface GoalStatus {
  left: number;
  daysLeft: number;
  /** Needed from now on. In the final month or week, all that's left. */
  perMonth: number;
  perWeek: number;
  state: 'done' | 'late' | 'behind' | 'on track';
}

export function goalStatus(g: Goal, today: string): GoalStatus {
  const left = round2(Math.max(0, g.target - g.saved));
  const daysLeft = Math.max(0, daysBetween(today, g.targetDate));
  const span = daysBetween(g.startDate, g.targetDate);
  const elapsed = span > 0 ? Math.min(1, Math.max(0, daysBetween(g.startDate, today) / span)) : 1;
  const expected = g.startSaved + (g.target - g.startSaved) * elapsed;
  return {
    left,
    daysLeft,
    perMonth: left / Math.max(1, daysLeft / DAYS_PER_MONTH),
    perWeek: left / Math.max(1, daysLeft / 7),
    state: !left ? 'done' : g.targetDate < today ? 'late' : g.saved < expected - 0.01 ? 'behind' : 'on track',
  };
}
