import type { Settings, Transaction } from '../types';
import { addDays, daysBetween, round2, weekdayIndex } from './format';

// ---------- helpers ----------

export const inScope = (t: Transaction, s: Settings) => t.group === 'main' || (t.group === 'loan' && s.includeLoans) || (t.group === 'own' && s.includeOwn);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const ym = (t: Transaction) => t.date.slice(0, 7);
const minutes = (t: Transaction) => Date.parse(`${t.date}T${t.time}:00Z`) / 60000;

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
}

function stdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = sum(xs) / xs.length;
  return Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / (xs.length - 1));
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    const arr = m.get(k);
    if (arr) arr.push(x);
    else m.set(k, [x]);
  }
  return m;
}

// ---------- filters ----------

export function applyFilters(txs: Transaction[], f: { from: string; to: string; categories: string[]; search: string }): Transaction[] {
  const q = f.search.trim().toLowerCase();
  return txs.filter(
    (t) =>
      (!f.from || t.date >= f.from) &&
      (!f.to || t.date <= f.to) &&
      (!f.categories.length || f.categories.includes(t.category)) &&
      (!q || `${t.party} ${t.category} ${t.note ?? ''} ${t.type ?? ''}`.toLowerCase().includes(q)),
  );
}

// ---------- summary ----------

export interface Summary {
  first: string;
  last: string;
  days: number;
  months: number;
  moneyIn: number;
  moneyOut: number; // spending incl. fees
  spend: number; // spending excl. fees
  fees: number;
  net: number;
  payments: number;
  txCount: number;
  perDay: number;
  perMonthOut: number;
  perMonthIn: number;
  medianPayment: number;
  largest?: Transaction;
  startBalance: number;
  endBalance: number;
  savingsRate: number; // net / in
}

export function summarize(txs: Transaction[], s: Settings): Summary | null {
  if (!txs.length) return null;
  const first = txs[0].date;
  const last = txs[txs.length - 1].date;
  const days = daysBetween(first, last) + 1;
  const months = new Set(txs.map(ym)).size;
  const scoped = txs.filter((t) => inScope(t, s));
  const ins = scoped.filter((t) => t.direction === 'in');
  const outs = scoped.filter((t) => t.direction === 'out');
  const fees = round2(sum(txs.map((t) => t.fee)));
  const spend = round2(sum(outs.map((t) => t.amount)));
  const moneyIn = round2(sum(ins.map((t) => t.amount)));
  const moneyOut = round2(spend + fees);
  const largest = outs.reduce<Transaction | undefined>((a, b) => (!a || b.amount > a.amount ? b : a), undefined);
  return {
    first,
    last,
    days,
    months,
    moneyIn,
    moneyOut,
    spend,
    fees,
    net: round2(moneyIn - moneyOut),
    payments: outs.length,
    txCount: txs.length,
    perDay: moneyOut / days,
    perMonthOut: moneyOut / months,
    perMonthIn: moneyIn / months,
    medianPayment: median(outs.map((t) => t.amount)),
    largest,
    startBalance: txs[0].balanceBefore,
    endBalance: txs[txs.length - 1].balanceAfter,
    savingsRate: moneyIn ? (moneyIn - moneyOut) / moneyIn : 0,
  };
}

// ---------- monthly ----------

export interface MonthRow {
  month: string;
  moneyIn: number;
  moneyOut: number;
  fees: number;
  net: number;
  payments: number;
  avgPayment: number;
  closing: number;
  loanIn: number;
  loanOut: number;
  toOwn: number;
  fromOwn: number;
}

export function monthly(txs: Transaction[], s: Settings): MonthRow[] {
  return [...groupBy(txs, ym)].map(([month, m]) => {
    const scoped = m.filter((t) => inScope(t, s));
    const outs = scoped.filter((t) => t.direction === 'out');
    const fees = round2(sum(m.map((t) => t.fee)));
    const spend = sum(outs.map((t) => t.amount));
    const moneyIn = round2(sum(scoped.filter((t) => t.direction === 'in').map((t) => t.amount)));
    const moneyOut = round2(spend + fees);
    const by = (g: string, d: string) => round2(sum(m.filter((t) => t.group === g && t.direction === d).map((t) => t.amount)));
    return {
      month,
      moneyIn,
      moneyOut,
      fees,
      net: round2(moneyIn - moneyOut),
      payments: outs.length,
      avgPayment: outs.length ? spend / outs.length : 0,
      closing: m[m.length - 1].balanceAfter,
      loanIn: by('loan', 'in'),
      loanOut: by('loan', 'out'),
      toOwn: by('own', 'out'),
      fromOwn: by('own', 'in'),
    };
  });
}

// ---------- categories ----------

export interface CategoryRow {
  category: string;
  total: number;
  count: number;
  average: number;
  median: number;
  max: number;
  share: number;
  perMonth: number;
}

export function categories(txs: Transaction[], s: Settings, direction: 'in' | 'out' = 'out'): CategoryRow[] {
  const rows = txs.filter((t) => t.direction === direction && inScope(t, s));
  const all = sum(rows.map((t) => t.amount));
  const months = Math.max(1, new Set(txs.map(ym)).size);
  return [...groupBy(rows, (t) => t.category)]
    .map(([category, r]) => {
      const amounts = r.map((t) => t.amount);
      const total = sum(amounts);
      return {
        category,
        total: round2(total),
        count: r.length,
        average: total / r.length,
        median: median(amounts),
        max: Math.max(...amounts),
        share: all ? total / all : 0,
        perMonth: total / months,
      };
    })
    .sort((a, b) => b.total - a.total);
}

/** Rows of {month, [category]: total} for stacked charts. */
export function categoryByMonth(txs: Transaction[], s: Settings): { rows: Record<string, number | string>[]; cats: string[] } {
  const outs = txs.filter((t) => t.direction === 'out' && inScope(t, s));
  const cats = categories(txs, s).map((c) => c.category);
  const rows = [...groupBy(txs, ym).keys()].map((month) => {
    const row: Record<string, number | string> = { month };
    for (const c of cats) row[c] = 0;
    for (const t of outs) if (ym(t) === month) row[t.category] = round2((row[t.category] as number) + t.amount);
    return row;
  });
  return { rows, cats };
}

export interface TrendRow {
  category: string;
  before: number; // per month
  after: number; // per month
  change: number; // relative
}

/** Compares the last `n` months with the `n` before them, per category (monthly average). */
export function categoryTrend(txs: Transaction[], s: Settings, n = 3): TrendRow[] {
  const months = [...new Set(txs.map(ym))].sort();
  if (months.length < 2) return [];
  const k = Math.min(n, Math.floor(months.length / 2));
  const recent = new Set(months.slice(-k));
  const prior = new Set(months.slice(-2 * k, -k));
  const outs = txs.filter((t) => t.direction === 'out' && inScope(t, s));
  return [...groupBy(outs, (t) => t.category)]
    .map(([category, r]) => {
      const before = sum(r.filter((t) => prior.has(ym(t))).map((t) => t.amount)) / k;
      const after = sum(r.filter((t) => recent.has(ym(t))).map((t) => t.amount)) / k;
      return { category, before, after, change: before ? (after - before) / before : after ? Infinity : 0 };
    })
    .filter((r) => r.before + r.after > 0)
    .sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
}

// ---------- people ----------

export interface PartyRow {
  party: string;
  sent: number;
  received: number;
  net: number; // received - sent
  countOut: number;
  countIn: number;
  first: string;
  last: string;
  avgGapDays: number | null; // between payments to them
  categories: string[];
}

const GENERIC = new Set(['MTN airtime', 'MTN bundle', 'One4all', 'Betting', 'Electricity', 'Agent cash-out', 'Other bills', 'QwikLoan', 'QwikLoan repayment', 'MyOwn mandate', 'Other data', 'SwiftData', 'TransFlow internet package', 'Datagod', 'BestDealsGh', 'School', 'MTN', 'To own other MoMo', 'Own other MoMo wallet', 'GCB bank', 'Unnamed']);

export function parties(txs: Transaction[], includeGeneric = false): PartyRow[] {
  const rows = txs.filter((t) => t.group === 'main' && (includeGeneric || !GENERIC.has(t.party)));
  return [...groupBy(rows, (t) => t.party)]
    .map(([party, r]) => {
      const outs = r.filter((t) => t.direction === 'out');
      const ins = r.filter((t) => t.direction === 'in');
      const days = [...new Set(outs.map((t) => t.date))];
      const sent = round2(sum(outs.map((t) => t.amount)));
      const received = round2(sum(ins.map((t) => t.amount)));
      return {
        party,
        sent,
        received,
        net: round2(received - sent),
        countOut: outs.length,
        countIn: ins.length,
        first: r[0].date,
        last: r[r.length - 1].date,
        avgGapDays: days.length > 1 ? daysBetween(days[0], days[days.length - 1]) / (days.length - 1) : null,
        categories: [...new Set(r.map((t) => t.category))],
      };
    })
    .sort((a, b) => b.sent + b.received - (a.sent + a.received));
}

// ---------- time patterns ----------

export function heatmap(txs: Transaction[], s: Settings): { total: number[][]; count: number[][] } {
  const total = Array.from({ length: 7 }, () => Array(24).fill(0));
  const count = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const t of txs) {
    if (t.direction !== 'out' || !inScope(t, s)) continue;
    const d = weekdayIndex(t.date);
    const h = Number(t.time.slice(0, 2));
    total[d][h] += t.amount;
    count[d][h]++;
  }
  return { total, count };
}

export function byWeekday(txs: Transaction[], s: Settings) {
  const { total, count } = heatmap(txs, s);
  return total.map((row, i) => ({ day: i, total: round2(sum(row)), count: sum(count[i]) }));
}

export function byHour(txs: Transaction[], s: Settings) {
  const { total, count } = heatmap(txs, s);
  return Array.from({ length: 24 }, (_, h) => ({ hour: h, total: round2(sum(total.map((r) => r[h]))), count: sum(count.map((r) => r[h])) }));
}

export function byDayOfMonth(txs: Transaction[], s: Settings) {
  const out = Array.from({ length: 31 }, (_, i) => ({ day: i + 1, total: 0, count: 0 }));
  for (const t of txs) {
    if (t.direction !== 'out' || !inScope(t, s)) continue;
    const d = out[Number(t.date.slice(8, 10)) - 1];
    d.total = round2(d.total + t.amount);
    d.count++;
  }
  return out;
}

// ---------- balance ----------

export interface BalancePoint {
  date: string;
  balance: number;
  low: number; // lowest balance seen that day
}

export function balanceSeries(txs: Transaction[]): BalancePoint[] {
  if (!txs.length) return [];
  const byDay = groupBy(txs, (t) => t.date);
  const out: BalancePoint[] = [];
  let prev = txs[0].balanceBefore;
  for (let d = txs[0].date; d <= txs[txs.length - 1].date; d = addDays(d, 1)) {
    const day = byDay.get(d);
    if (day) {
      const low = Math.min(...day.map((t) => Math.min(t.balanceBefore, t.balanceAfter)));
      prev = day[day.length - 1].balanceAfter;
      out.push({ date: d, balance: prev, low });
    } else out.push({ date: d, balance: prev, low: prev });
  }
  return out;
}

export function balanceStats(series: BalancePoint[], lowLimit: number) {
  if (!series.length) return null;
  const lowDays = series.filter((p) => p.balance < lowLimit).length;
  let streak = 0;
  let longest = 0;
  for (const p of series) {
    streak = p.balance < lowLimit ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  }
  return {
    average: sum(series.map((p) => p.balance)) / series.length,
    median: median(series.map((p) => p.balance)),
    lowDays,
    lowShare: lowDays / series.length,
    longestLowStreak: longest,
    peak: series.reduce((a, b) => (b.balance > a.balance ? b : a)),
  };
}

// ---------- loans ----------

export interface LoanCycle {
  date: string;
  amount: number;
  repaid: number;
  cost: number;
  costPct: number;
  repaidOn: string | null;
  days: number | null;
  /** Repaid within an hour before this loan, i.e. paid one loan to take the next. */
  rollover: boolean;
  open: boolean;
}

export interface LoanSummary {
  cycles: LoanCycle[];
  borrowed: number;
  repaid: number;
  cost: number;
  costPct: number;
  olderRepaid: number;
  avgDays: number;
  annualisedRate: number;
  rollovers: number;
  outstanding: number;
  growth: number; // last loan / first loan
}

export function loans(txs: Transaction[]): LoanSummary | null {
  const l = txs.filter((t) => t.group === 'loan');
  const first = l.findIndex((t) => t.direction === 'in');
  if (first < 0) return null;
  const olderRepaid = round2(sum(l.slice(0, first).filter((t) => t.direction === 'out').map((t) => t.amount)));
  const cycles: LoanCycle[] = [];
  for (let i = first; i < l.length; i++) {
    const t = l[i];
    if (t.direction !== 'in') continue;
    let j = i + 1;
    const reps: Transaction[] = [];
    while (j < l.length && l[j].direction !== 'in') reps.push(l[j++]);
    const prev = l[i - 1];
    const rollover = !!prev && prev.direction === 'out' && minutes(t) - minutes(prev) <= 60;
    const repaid = round2(sum(reps.map((r) => r.amount)));
    const done = repaid >= t.amount;
    const last = reps[reps.length - 1];
    cycles.push({
      date: t.date,
      amount: t.amount,
      repaid,
      cost: done ? round2(repaid - t.amount) : 0,
      costPct: done ? (repaid - t.amount) / t.amount : 0,
      repaidOn: done && last ? last.date : null,
      days: done && last ? daysBetween(t.date, last.date) : null,
      rollover,
      open: !done,
    });
  }
  const closed = cycles.filter((c) => !c.open);
  const borrowed = sum(closed.map((c) => c.amount));
  const repaid = sum(closed.map((c) => c.repaid));
  const avgDays = closed.length ? sum(closed.map((c) => c.days ?? 0)) / closed.length : 0;
  const costPct = borrowed ? (repaid - borrowed) / borrowed : 0;
  return {
    cycles,
    borrowed: round2(sum(cycles.map((c) => c.amount))),
    repaid: round2(sum(cycles.map((c) => c.repaid))),
    cost: round2(repaid - borrowed),
    costPct,
    olderRepaid,
    avgDays,
    annualisedRate: avgDays ? (costPct * 365) / avgDays : 0,
    rollovers: cycles.filter((c) => c.rollover).length,
    outstanding: round2(sum(cycles.filter((c) => c.open).map((c) => c.amount - c.repaid))),
    growth: cycles.length > 1 ? cycles[cycles.length - 1].amount / cycles[0].amount : 1,
  };
}

// ---------- fees ----------

export function feeAnalysis(txs: Transaction[]) {
  const charged = txs.filter((t) => t.fee > 0);
  const byCat = [...groupBy(charged, (t) => t.category)]
    .map(([category, r]) => ({ category, fees: round2(sum(r.map((t) => t.fee))), count: r.length, sent: round2(sum(r.map((t) => t.amount))) }))
    .sort((a, b) => b.fees - a.fees);
  const bands = [
    [0, 50],
    [50, 100],
    [100, 300],
    [300, 1000],
    [1000, Infinity],
  ].map(([lo, hi]) => {
    const r = txs.filter((t) => t.direction === 'out' && t.amount > lo && t.amount <= hi);
    const f = sum(r.map((t) => t.fee));
    const amt = sum(r.map((t) => t.amount));
    return { band: hi === Infinity ? `> ${lo}` : `${lo}–${hi}`, count: r.length, charged: r.filter((t) => t.fee > 0).length, fees: round2(f), rate: amt ? f / amt : 0 };
  });
  return { total: round2(sum(charged.map((t) => t.fee))), count: charged.length, byCat, bands };
}

// ---------- recurring ----------

export interface Recurring {
  party: string;
  category: string;
  direction: 'in' | 'out';
  count: number;
  total: number;
  typical: number; // median amount
  everyDays: number; // median gap
  regularity: number; // 0..1, higher = more regular gaps
  amountStable: boolean;
  last: string;
  next: string; // projected
}

export function recurring(txs: Transaction[]): Recurring[] {
  const res: Recurring[] = [];
  for (const [key, r] of groupBy(
    txs.filter((t) => t.group !== 'own'),
    (t) => `${t.direction}|${t.party}`,
  )) {
    const days = [...new Set(r.map((t) => t.date))];
    if (days.length < 4) continue;
    const gaps = days.slice(1).map((d, i) => daysBetween(days[i], d));
    const g = median(gaps);
    if (g < 1) continue;
    const mad = median(gaps.map((x) => Math.abs(x - g)));
    const regularity = Math.max(0, 1 - mad / g);
    const amounts = r.map((t) => t.amount);
    const typical = median(amounts);
    const amountStable = median(amounts.map((a) => Math.abs(a - typical))) <= typical * 0.1;
    if (regularity < 0.5 && !amountStable) continue;
    const [direction, party] = key.split('|') as ['in' | 'out', string];
    const last = days[days.length - 1];
    res.push({
      party,
      category: r[r.length - 1].category,
      direction,
      count: r.length,
      total: round2(sum(amounts)),
      typical,
      everyDays: g,
      regularity,
      amountStable,
      last,
      next: addDays(last, Math.round(g)),
    });
  }
  return res.sort((a, b) => b.total - a.total);
}

// ---------- pass-through money ----------

export interface PassThrough {
  from: string;
  to: string;
  times: number;
  received: number;
  forwarded: number;
  avgLagMin: number;
}

/** Money that arrives and is largely sent on soon after: e.g. funds you receive on someone else's behalf. */
export function passThrough(txs: Transaction[], windowHours = 6, minShare = 0.3): PassThrough[] {
  const main = txs.filter((t) => t.group === 'main');
  const pairs = new Map<string, { from: string; to: string; times: number; received: number; forwarded: number; lag: number }>();
  for (let i = 0; i < main.length; i++) {
    const inc = main[i];
    if (inc.direction !== 'in' || inc.amount < 50 || GENERIC.has(inc.party)) continue;
    const t0 = minutes(inc);
    let best: Transaction | null = null;
    for (let j = i + 1; j < main.length && minutes(main[j]) - t0 <= windowHours * 60; j++) {
      const o = main[j];
      if (o.direction === 'out' && !GENERIC.has(o.party) && o.party !== inc.party && o.amount >= inc.amount * minShare && (!best || o.amount > best.amount)) best = o;
    }
    if (!best) continue;
    const k = `${inc.party}→${best.party}`;
    const p = pairs.get(k) ?? { from: inc.party, to: best.party, times: 0, received: 0, forwarded: 0, lag: 0 };
    p.times++;
    p.received += inc.amount;
    p.forwarded += best.amount;
    p.lag += minutes(best) - t0;
    pairs.set(k, p);
  }
  return [...pairs.values()]
    .filter((p) => p.times >= 2)
    .map((p) => ({ from: p.from, to: p.to, times: p.times, received: round2(p.received), forwarded: round2(p.forwarded), avgLagMin: p.lag / p.times }))
    .sort((a, b) => b.forwarded - a.forwarded);
}

// ---------- anomalies ----------

export interface Anomaly {
  tx: Transaction;
  ratio: number; // amount / category median
  reason: string;
}

export function anomalies(txs: Transaction[], s: Settings, factor = 5, floor = 100): Anomaly[] {
  const outs = txs.filter((t) => t.direction === 'out' && inScope(t, s));
  const med = new Map([...groupBy(outs, (t) => t.category)].map(([c, r]) => [c, median(r.map((t) => t.amount))]));
  return outs
    .filter((t) => t.amount >= floor && t.amount >= factor * (med.get(t.category) ?? Infinity))
    .map((t) => {
      const ratio = t.amount / (med.get(t.category) || 1);
      return { tx: t, ratio, reason: `${ratio.toFixed(0)}× your typical ${t.category.toLowerCase()} payment` };
    })
    .sort((a, b) => b.tx.amount - a.tx.amount);
}

export function spikeDays(txs: Transaction[], s: Settings) {
  const outs = txs.filter((t) => t.direction === 'out' && inScope(t, s));
  const days = [...groupBy(outs, (t) => t.date)].map(([date, r]) => ({ date, total: round2(sum(r.map((t) => t.amount))), count: r.length }));
  const totals = days.map((d) => d.total);
  const m = sum(totals) / (totals.length || 1);
  const sd = stdev(totals);
  return days.filter((d) => d.total > m + 2.5 * sd).sort((a, b) => b.total - a.total);
}

// ---------- hidden charges ----------

export interface Gap {
  date: string;
  time: string;
  amount: number; // positive = money taken that the statement doesn't list
  after: string; // what came just before
}

/** Compares each row's opening balance with the previous row's closing balance. */
export function hiddenCharges(txs: Transaction[]) {
  const gaps: Gap[] = [];
  for (let i = 1; i < txs.length; i++) {
    const d = round2(txs[i - 1].balanceAfter - txs[i].balanceBefore);
    if (Math.abs(d) >= 0.01) gaps.push({ date: txs[i].date, time: txs[i].time, amount: d, after: `${txs[i - 1].category} (${txs[i - 1].party})` });
  }
  // Paid partly or wholly with overdraft (XtraBalance / MoMoBoost): the balance fell by less than the payment.
  const shortfall = (t: Transaction) => round2(t.amount + t.fee - (t.balanceBefore - t.balanceAfter));
  const overdraftFunded = txs.filter((t) => t.direction === 'out' && t.amount > 0 && (t.balanceAfter < 0.01 || Math.abs(t.balanceAfter - t.balanceBefore) < 0.01) && shortfall(t) >= 0.01);
  return {
    gaps,
    deducted: round2(sum(gaps.filter((g) => g.amount > 0).map((g) => g.amount))),
    credited: round2(-sum(gaps.filter((g) => g.amount < 0).map((g) => g.amount))) || 0,
    overdraftFunded,
    overdraftTotal: round2(sum(overdraftFunded.map(shortfall))),
    byMonth: [...groupBy(gaps, (g) => g.date.slice(0, 7))].map(([month, g]) => ({ month, deducted: round2(sum(g.filter((x) => x.amount > 0).map((x) => x.amount))) })),
  };
}

// ---------- small spending ----------

export function microSpend(txs: Transaction[], s: Settings, limit = 5) {
  const outs = txs.filter((t) => t.direction === 'out' && inScope(t, s));
  const small = outs.filter((t) => t.amount < limit);
  return { count: small.length, total: round2(sum(small.map((t) => t.amount))), share: outs.length ? small.length / outs.length : 0, byCat: categories(small, s) };
}

// ---------- insights ----------

export interface Insight {
  tone: 'good' | 'warn' | 'info';
  title: string;
  detail: string;
}

export function insights(txs: Transaction[], s: Settings): Insight[] {
  const out: Insight[] = [];
  const sm = summarize(txs, s);
  if (!sm) return out;
  const fmt = (x: number) => `GHS ${x.toLocaleString('en-GH', { maximumFractionDigits: 0 })}`;
  const cats = categories(txs, s);

  if (sm.net < 0) out.push({ tone: 'warn', title: 'You spent more than you received', detail: `Over the period, money out beat money in by ${fmt(-sm.net)} (loans and own-account moves left out).` });
  else out.push({ tone: 'good', title: 'Money in covered money out', detail: `You kept ${fmt(sm.net)} more than you spent, ${(sm.savingsRate * 100).toFixed(0)}% of what came in.` });

  if (cats[0]) out.push({ tone: 'info', title: `Biggest outflow: ${cats[0].category}`, detail: `${fmt(cats[0].total)} across ${cats[0].count} payments, ${(cats[0].share * 100).toFixed(0)}% of all spending.` });

  const l = loans(txs);
  if (l && l.cycles.length >= 2) {
    out.push({
      tone: 'warn',
      title: `${l.cycles.length} QwikLoans, ${l.rollovers} rolled straight into the next`,
      detail: `Each loan cost about ${(l.costPct * 100).toFixed(1)}% and was repaid after ~${l.avgDays.toFixed(0)} days (≈${(l.annualisedRate * 100).toFixed(0)}% a year). Loan size grew ${l.growth.toFixed(1)}× from first to last. Total paid in loan charges: ${fmt(l.cost)}.`,
    });
  }

  const bet = cats.find((c) => c.category === 'Betting');
  if (bet) out.push({ tone: 'warn', title: 'Betting', detail: `${fmt(bet.total)} on ${bet.count} bets, about ${fmt(bet.perMonth)} a month.` });

  const f = feeAnalysis(txs);
  if (f.total > 0) out.push({ tone: 'info', title: `Fees: ${fmt(f.total)}`, detail: `Charged on ${f.count} transactions. Most came from ${f.byCat[0]?.category ?? '—'}.` });

  const h = hiddenCharges(txs);
  if (h.deducted > 1) out.push({ tone: 'warn', title: `${fmt(h.deducted)} taken without a statement line`, detail: `Balances drop between transactions ${h.gaps.filter((g) => g.amount > 0).length} times. These usually follow overdraft (XtraBalance/MoMoBoost) use, so they're probably its charges.` });

  const micro = microSpend(txs, s);
  if (micro.share > 0.3) out.push({ tone: 'info', title: `${(micro.share * 100).toFixed(0)}% of payments are under GHS 5`, detail: `${micro.count} small payments added up to ${fmt(micro.total)}. Mostly ${micro.byCat[0]?.category ?? ''}; a monthly bundle may be cheaper.` });

  const { total } = heatmap(txs, s);
  const night = sum(total.map((r) => sum(r.slice(22)) + sum(r.slice(0, 5))));
  if (sm.spend && night / sm.spend > 0.15) out.push({ tone: 'info', title: `${((night / sm.spend) * 100).toFixed(0)}% of spending happens between 10pm and 5am`, detail: 'Late-night payments are often impulse spending.' });

  const bal = balanceStats(balanceSeries(txs), s.lowBalance);
  if (bal && bal.lowShare > 0.3) out.push({ tone: 'warn', title: `Balance under GHS ${s.lowBalance} on ${(bal.lowShare * 100).toFixed(0)}% of days`, detail: `The longest run was ${bal.longestLowStreak} days in a row.` });

  const pt = passThrough(txs);
  if (pt[0]) out.push({ tone: 'info', title: `Money passing through: ${pt[0].from} → ${pt[0].to}`, detail: `${pt[0].times} times you received from ${pt[0].from} and sent ${fmt(pt[0].forwarded)} on to ${pt[0].to}, on average ${(pt[0].avgLagMin / 60).toFixed(1)} h later. Count that as someone else's money when you budget.` });

  const tr = categoryTrend(txs, s).filter((t) => t.before > 20 && Number.isFinite(t.change));
  const up = tr.find((t) => t.change > 0.3);
  if (up) out.push({ tone: 'info', title: `${up.category} is rising`, detail: `${fmt(up.after)} a month lately, up from ${fmt(up.before)} (+${(up.change * 100).toFixed(0)}%).` });

  return out;
}
