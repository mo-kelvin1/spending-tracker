import { describe, expect, it } from 'vitest';
import { transactionsFromCsv, transactionsToCsv } from './csv';
import { categories, hiddenCharges, loans, monthly, passThrough, recurring, summarize } from './analysis';
import { applyRules, baseCategory } from './categorize';
import { mergeTransactions } from './store';
import { parseDateTime, parseStatement, type Line } from './statement';
import type { Settings } from '../types';

// Synthetic data in the tracker's CSV format. Names are made up.
const CSV = `date,time,direction,group,category,party,amount,fee,balance_before,balance_after
2026-01-01,09:00,in,main,Received from people & organisations,Ama Mensah,600.0,0.0,10.0,610.0
2026-01-01,09:30,out,main,Sent to Telecel & bank accounts,Kofi Boateng,300.0,2.25,610.0,307.75
2026-01-02,12:00,out,main,Airtime & data,MTN airtime,2.0,0.0,307.75,305.75
2026-01-03,08:00,out,loan,QwikLoan repayment,QwikLoan repayment,100.0,0.0,305.75,205.75
2026-01-05,10:00,in,loan,QwikLoan received,QwikLoan,200.0,0.0,205.75,405.75
2026-01-05,10:05,out,own,To GCB bank,GCB bank,100.0,0.0,405.75,305.75
2026-01-10,20:00,out,main,Sent to people & shops (MoMo),"Esi ""Chop"" Bar",50.0,0.38,305.75,255.37
2026-02-01,09:00,in,main,Received from people & organisations,Ama Mensah,600.0,0.0,250.0,850.0
2026-02-01,09:20,out,main,Sent to Telecel & bank accounts,Kofi Boateng,300.0,2.25,850.0,547.75
2026-02-04,10:00,out,loan,QwikLoan repayment,QwikLoan repayment,220.0,0.0,547.75,327.75
2026-02-04,10:10,in,loan,QwikLoan received,QwikLoan,300.0,0.0,327.75,627.75
2026-03-01,09:00,in,main,Received from people & organisations,Ama Mensah,600.0,0.0,627.75,1227.75
2026-03-01,09:10,out,main,Sent to Telecel & bank accounts,Kofi Boateng,300.0,2.25,1227.75,925.5
2026-04-01,09:00,in,main,Received from people & organisations,Ama Mensah,600.0,0.0,925.5,1525.5
`;

const S: Settings = { lowBalance: 5, includeLoans: false, includeOwn: false };
const txs = transactionsFromCsv(CSV, 'test.csv');

describe('csv', () => {
  it('reads quoted fields and round-trips', () => {
    expect(txs).toHaveLength(14);
    expect(txs[6].party).toBe('Esi "Chop" Bar');
    const again = transactionsFromCsv(transactionsToCsv(txs), 'test.csv');
    expect(again.map((t) => [t.id, t.party, t.amount])).toEqual(txs.map((t) => [t.id, t.party, t.amount]));
  });

  it('does not duplicate when the same file is imported twice', () => {
    const { merged, added } = mergeTransactions(txs, transactionsFromCsv(CSV, 'again.csv'));
    expect(added).toBe(0);
    expect(merged).toHaveLength(14);
  });
});

describe('summary', () => {
  it('leaves loans and own-account moves out by default', () => {
    const s = summarize(txs, S)!;
    expect(s.moneyIn).toBe(2400);
    // 300*3 + 2 + 50 spending, plus all fees 2.25*3 + 0.38
    expect(s.spend).toBe(952);
    expect(s.fees).toBe(7.13);
    expect(s.moneyOut).toBe(959.13);
  });

  it('counts loans when asked', () => {
    const s = summarize(txs, { ...S, includeLoans: true })!;
    expect(s.moneyIn).toBe(2900);
  });

  it('groups by month', () => {
    const m = monthly(txs, S);
    expect(m.map((r) => r.month)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04']);
    expect(m[0].loanIn).toBe(200);
    expect(m[0].toOwn).toBe(100);
  });

  it('ranks categories', () => {
    const c = categories(txs, S);
    expect(c[0].category).toBe('Sent to Telecel & bank accounts');
    expect(c[0].total).toBe(900);
  });
});

describe('loans', () => {
  it('pairs repayments with the loan before them and spots rollovers', () => {
    const l = loans(txs)!;
    expect(l.olderRepaid).toBe(100);
    expect(l.cycles).toHaveLength(2);
    expect(l.cycles[0]).toMatchObject({ amount: 200, repaid: 220, cost: 20, days: 30, open: false });
    expect(l.cycles[1]).toMatchObject({ amount: 300, open: true, rollover: true });
    expect(l.outstanding).toBe(300);
  });
});

describe('patterns', () => {
  it('finds money that passes straight through', () => {
    const p = passThrough(txs);
    expect(p[0]).toMatchObject({ from: 'Ama Mensah', to: 'Kofi Boateng', times: 3 });
  });

  it('finds regular income', () => {
    const r = recurring(txs);
    const ama = r.find((x) => x.party === 'Ama Mensah')!;
    expect(ama.direction).toBe('in');
    expect(ama.typical).toBe(600);
    expect(ama.amountStable).toBe(true);
  });

  it('finds balance gaps the statement does not explain', () => {
    const h = hiddenCharges(txs);
    // Jan 10 closes at 255.37, Feb 1 opens at 250.00
    expect(h.deducted).toBe(5.37);
  });
});

describe('rules', () => {
  it('re-labels by name and can move a party out of spending', () => {
    const out = applyRules(txs, [{ id: 'r', field: 'party', contains: 'kofi', category: 'Family', group: 'own' }]);
    expect(out[1].category).toBe('Family');
    expect(summarize(out, S)!.spend).toBe(52);
    expect(txs[1].category).toBe('Sent to Telecel & bank accounts'); // originals untouched
  });
});

describe('statement parsing', () => {
  it('reads common date formats', () => {
    expect(parseDateTime('2026-01-12 16:36:22')).toEqual({ date: '2026-01-12', time: '16:36' });
    expect(parseDateTime('12/01/2026 4:36 PM')).toEqual({ date: '2026-01-12', time: '16:36' });
    expect(parseDateTime('12-Jan-2026 09:05')).toEqual({ date: '2026-01-12', time: '09:05' });
    expect(parseDateTime('Amount')).toBeNull();
  });

  it('categorises by statement type and name', () => {
    expect(baseCategory('in', 'DEBIT', 'QWIKLOAN')).toMatchObject({ category: 'QwikLoan received', group: 'loan' });
    expect(baseCategory('out', 'CASH_OUT', 'Agent 123')).toMatchObject({ category: 'Cash withdrawal' });
    expect(baseCategory('out', 'TRANSFER', 'Esi Bar')).toMatchObject({ category: 'Sent to people & shops (MoMo)' });
  });

  it('rebuilds rows from positioned text, including wrapped names', () => {
    const L = (y: number, cells: [number, string][]): Line => ({
      page: 1,
      y,
      items: cells.map(([x, str]) => ({ x, y, w: str.length * 5, str, page: 1 })),
      text: cells.map((c) => c[1]).join(' '),
    });
    const lines: Line[] = [
      L(800, [[20, 'Statement of account']]),
      L(700, [[20, 'Transaction Date'], [120, 'From Name'], [220, 'Trans. Type'], [300, 'Amount'], [360, 'Fees'], [400, 'E-Levy'], [440, 'Bal'], [455, 'Before'], [510, 'Bal After'], [580, 'To Name']]),
      L(680, [[20, '2026-01-12 16:36:22'], [120, 'ME MYSELF'], [220, 'TRANSFER'], [300, '100.00'], [360, '0.75'], [400, '1.00'], [440, '500.00'], [510, '398.25'], [580, 'ESI']]),
      L(672, [[580, 'BOATENG']]),
      L(660, [[20, '2026-01-13 08:00:00'], [120, 'AMA MENSAH'], [220, 'TRANSFER'], [300, '50.00'], [360, '0.00'], [400, '0.00'], [440, '398.25'], [510, '448.25'], [580, 'ME MYSELF']]),
    ];
    const res = parseStatement(lines, 's.pdf');
    expect(res.headerFound).toBe(true);
    expect(res.transactions).toHaveLength(2);
    expect(res.transactions[0]).toMatchObject({ date: '2026-01-12', time: '16:36', direction: 'out', amount: 100, fee: 1.75, party: 'Esi Boateng', balanceAfter: 398.25 });
    expect(res.transactions[1]).toMatchObject({ direction: 'in', party: 'Ama Mensah', category: 'Received from people & organisations' });
  });
});

describe('year wrap', () => {
  it('summarises the year', async () => {
    const { yearWrap, yearsIn } = await import('./yearWrap');
    expect(yearsIn(txs)).toEqual(['2026']);
    const w = yearWrap(txs, S, '2026')!;
    expect(w.monthCount).toBe(4);
    expect(w.partial).toBe(true);
    expect(w.avgOut).toBeCloseTo(959.13 / 4, 2);
    expect(w.highestOut.month).toBe('2026-01');
    expect(w.lowestOut.month).toBe('2026-04');
    expect(w.monthsOverBudget).toBe(0);
    expect(w.quarters.map((q) => q.q)).toEqual(['Q1', 'Q2']);
    expect(w.topPaid[0]).toMatchObject({ party: 'Kofi Boateng', total: 900, count: 3 });
    expect(w.biggestIncome?.amount).toBe(600);
    expect(w.loans?.cycles).toHaveLength(2);
    // Spending happened on Jan 1, 2, 10, Feb 1, Mar 1 between Jan 1 and Apr 1
    expect(w.longestSpendStreak?.days).toBe(2);
    expect(w.noSpendDays).toBe(91 - 5);
  });
});
