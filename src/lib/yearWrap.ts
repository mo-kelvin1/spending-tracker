// "Year wrap": a yearly review built from the same calculations as the other tabs.
import type { Settings, Transaction } from '../types';
import { byHour, byWeekday, categories, feeAnalysis, hiddenCharges, inScope, loans, median, monthly, parties, summarize, type MonthRow } from './analysis';
import { addDays, daysBetween, round2 } from './format';

export function yearsIn(txs: Transaction[]): string[] {
  return [...new Set(txs.map((t) => t.date.slice(0, 4)))].sort().reverse();
}

export interface Streak {
  days: number;
  from: string;
  to: string;
}

function longestRun(dates: string[], first: string, last: string, wantIn: boolean): Streak | null {
  const set = new Set(dates);
  let best: Streak | null = null;
  let start: string | null = null;
  for (let d = first; d <= last; d = addDays(d, 1)) {
    if (set.has(d) === wantIn) {
      start ??= d;
      const days = daysBetween(start, d) + 1;
      if (!best || days > best.days) best = { days, from: start, to: d };
    } else start = null;
  }
  return best;
}

export interface YearWrap {
  year: string;
  first: string;
  last: string;
  partial: boolean; // data doesn't cover the whole calendar year
  months: MonthRow[];
  monthCount: number;
  moneyIn: number;
  moneyOut: number;
  net: number;
  fees: number;
  avgOut: number; // per month
  avgIn: number;
  medianMonthOut: number;
  avgPerDay: number;
  highestOut: MonthRow;
  lowestOut: MonthRow;
  highestIn: MonthRow;
  bestNet: MonthRow;
  worstNet: MonthRow;
  monthsOverBudget: number; // months where out > in
  quarters: { q: string; moneyIn: number; moneyOut: number }[];
  halves: { h: string; moneyOut: number; perMonth: number }[];
  txCount: number;
  payments: number;
  biggestPayment?: Transaction;
  biggestIncome?: Transaction;
  priciestDay: { date: string; total: number; count: number } | null;
  busiestDay: { date: string; count: number } | null;
  activeDays: number;
  noSpendDays: number;
  longestNoSpend: Streak | null;
  longestSpendStreak: Streak | null;
  topCategories: ReturnType<typeof categories>;
  topPaid: { party: string; total: number; count: number }[];
  topPayers: { party: string; total: number; count: number }[];
  mostFrequent: { party: string; count: number } | null;
  favouriteDay: { day: number; total: number; count: number };
  favouriteHour: { hour: number; total: number; count: number };
  people: number; // distinct people/shops paid
  loans: ReturnType<typeof loans>;
  feeTotal: number;
  hidden: number;
  overdraft: number;
  endBalance: number;
  previous: { year: string; moneyIn: number; moneyOut: number; avgOut: number } | null;
}

export function yearWrap(all: Transaction[], s: Settings, year: string): YearWrap | null {
  const txs = all.filter((t) => t.date.startsWith(year));
  const sm = summarize(txs, s);
  if (!sm) return null;
  const months = monthly(txs, s);
  const n = months.length;
  const pick = (cmp: (a: MonthRow, b: MonthRow) => boolean) => months.reduce((a, b) => (cmp(b, a) ? b : a));
  const outs = txs.filter((t) => t.direction === 'out' && inScope(t, s));
  const ins = txs.filter((t) => t.direction === 'in' && inScope(t, s));

  const byDay = new Map<string, { total: number; count: number }>();
  for (const t of outs) {
    const d = byDay.get(t.date) ?? { total: 0, count: 0 };
    d.total += t.amount;
    d.count++;
    byDay.set(t.date, d);
  }
  const txPerDay = new Map<string, number>();
  for (const t of txs) txPerDay.set(t.date, (txPerDay.get(t.date) ?? 0) + 1);
  const priciest = [...byDay].reduce<[string, { total: number; count: number }] | null>((a, b) => (!a || b[1].total > a[1].total ? b : a), null);
  const busiest = [...txPerDay].reduce<[string, number] | null>((a, b) => (!a || b[1] > a[1] ? b : a), null);
  const totalDays = daysBetween(sm.first, sm.last) + 1;

  const ppl = parties(txs);
  const freq = [...ppl].sort((a, b) => b.countOut - a.countOut)[0];
  const quarter = (m: string) => `Q${Math.ceil(Number(m.slice(5, 7)) / 3)}`;
  const quarters = ['Q1', 'Q2', 'Q3', 'Q4']
    .map((q) => {
      const ms = months.filter((m) => quarter(m.month) === q);
      return { q, moneyIn: round2(ms.reduce((a, m) => a + m.moneyIn, 0)), moneyOut: round2(ms.reduce((a, m) => a + m.moneyOut, 0)), has: ms.length > 0 };
    })
    .filter((q) => q.has)
    .map(({ q, moneyIn, moneyOut }) => ({ q, moneyIn, moneyOut }));
  const halves = [
    ['Jan–Jun', (m: string) => Number(m.slice(5, 7)) <= 6],
    ['Jul–Dec', (m: string) => Number(m.slice(5, 7)) > 6],
  ]
    .map(([h, f]) => {
      const ms = months.filter((m) => (f as (m: string) => boolean)(m.month));
      const out = ms.reduce((a, m) => a + m.moneyOut, 0);
      return { h: h as string, moneyOut: round2(out), perMonth: ms.length ? out / ms.length : 0, count: ms.length };
    })
    .filter((x) => x.count)
    .map(({ h, moneyOut, perMonth }) => ({ h, moneyOut, perMonth }));

  const wd = byWeekday(txs, s).reduce((a, b) => (b.total > a.total ? b : a));
  const hr = byHour(txs, s).reduce((a, b) => (b.total > a.total ? b : a));
  const h = hiddenCharges(txs);

  const prevYear = String(Number(year) - 1);
  const prevSm = summarize(all.filter((t) => t.date.startsWith(prevYear)), s);
  const prevMonths = prevSm ? new Set(all.filter((t) => t.date.startsWith(prevYear)).map((t) => t.date.slice(0, 7))).size : 0;

  return {
    year,
    first: sm.first,
    last: sm.last,
    partial: sm.first > `${year}-01-01` || sm.last < `${year}-12-31`,
    months,
    monthCount: n,
    moneyIn: sm.moneyIn,
    moneyOut: sm.moneyOut,
    net: sm.net,
    fees: sm.fees,
    avgOut: sm.moneyOut / n,
    avgIn: sm.moneyIn / n,
    medianMonthOut: median(months.map((m) => m.moneyOut)),
    avgPerDay: sm.moneyOut / totalDays,
    highestOut: pick((a, b) => a.moneyOut > b.moneyOut),
    lowestOut: pick((a, b) => a.moneyOut < b.moneyOut),
    highestIn: pick((a, b) => a.moneyIn > b.moneyIn),
    bestNet: pick((a, b) => a.net > b.net),
    worstNet: pick((a, b) => a.net < b.net),
    monthsOverBudget: months.filter((m) => m.moneyOut > m.moneyIn).length,
    quarters,
    halves,
    txCount: txs.length,
    payments: outs.length,
    biggestPayment: sm.largest,
    biggestIncome: ins.reduce<Transaction | undefined>((a, b) => (!a || b.amount > a.amount ? b : a), undefined),
    priciestDay: priciest ? { date: priciest[0], total: round2(priciest[1].total), count: priciest[1].count } : null,
    busiestDay: busiest ? { date: busiest[0], count: busiest[1] } : null,
    activeDays: txPerDay.size,
    noSpendDays: totalDays - byDay.size,
    longestNoSpend: longestRun([...byDay.keys()], sm.first, sm.last, false),
    longestSpendStreak: longestRun([...byDay.keys()], sm.first, sm.last, true),
    topCategories: categories(txs, s).slice(0, 6),
    topPaid: [...ppl].filter((p) => p.sent > 0).sort((a, b) => b.sent - a.sent).slice(0, 5).map((p) => ({ party: p.party, total: p.sent, count: p.countOut })),
    topPayers: [...ppl].filter((p) => p.received > 0).sort((a, b) => b.received - a.received).slice(0, 5).map((p) => ({ party: p.party, total: p.received, count: p.countIn })),
    mostFrequent: freq && freq.countOut ? { party: freq.party, count: freq.countOut } : null,
    favouriteDay: wd,
    favouriteHour: hr,
    people: ppl.filter((p) => p.countOut > 0).length,
    loans: loans(txs),
    feeTotal: feeAnalysis(txs).total,
    hidden: h.deducted,
    overdraft: h.overdraftTotal,
    endBalance: sm.endBalance,
    previous: prevSm ? { year: prevYear, moneyIn: prevSm.moneyIn, moneyOut: prevSm.moneyOut, avgOut: prevSm.moneyOut / prevMonths } : null,
  };
}
