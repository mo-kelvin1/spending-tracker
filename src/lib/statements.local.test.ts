// Checks the PDF importer against real statements in ./statements (git-ignored).
// Skipped when that folder has no PDFs. Writes a report to ./data/report.txt (also git-ignored).
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { groupLines, parseStatement, type TextItem } from './statement';
import { mergeTransactions } from './store';
import { categories, hiddenCharges, monthly, summarize } from './analysis';
import type { Transaction } from '../types';

const DIR = 'statements/';
const pdfs = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.pdf')) : [];

async function items(file: string): Promise<TextItem[]> {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 }).promise;
  const out: TextItem[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const c = await (await doc.getPage(p)).getTextContent();
    for (const i of c.items) if ('str' in i && i.str.trim()) out.push({ str: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width, page: p });
  }
  return out;
}

describe.skipIf(!pdfs.length)('real statements', () => {
  it('parse consistently', async () => {
    let all: Transaction[] = [];
    const report: string[] = [];
    for (const f of pdfs) {
      const res = parseStatement(groupLines(await items(DIR + f)), f);
      expect(res.headerFound).toBe(true);
      const loose = res.skipped.filter((s) => !/MOBILE MONEY|^From:|TIME RUN|\|/i.test(s));
      report.push(`${f}: ${res.transactions.length} transactions, ${res.rows.length - res.transactions.length} zero-value rows dropped, ${loose.length} stray text lines${loose.length ? ': ' + loose.join(' / ') : ''}`);
      all = mergeTransactions(all, res.transactions).merged;
    }

    // Every row's own balance change should equal amount (+ fee when money goes out).
    const bad = all.filter((t) => {
      const change = Math.abs(t.balanceAfter - t.balanceBefore);
      if (t.direction === 'out' && (t.balanceAfter < 0.01 || change < 0.001) && change < t.amount + t.fee) return false; // part-paid with overdraft
      const expected = t.direction === 'in' ? t.amount : t.amount + t.fee;
      return Math.abs(change - expected) > 0.011;
    });
    report.push(`\n${all.length} transactions in total, ${bad.length} whose balance change doesn't match amount + fee`);
    report.push(...bad.slice(0, 30).map((t) => `  ${t.date} ${t.time} ${t.type} ${t.party} amt=${t.amount} fee=${t.fee} ${t.balanceBefore}→${t.balanceAfter}`));

    const S = { lowBalance: 5, includeLoans: false, includeOwn: false };
    const sm = summarize(all, S)!;
    report.push(`\nIn ${sm.moneyIn.toFixed(2)}  Out ${sm.moneyOut.toFixed(2)} (fees ${sm.fees.toFixed(2)})  Net ${sm.net.toFixed(2)}  ${sm.first}..${sm.last}`);
    report.push('\nMonth      in        out      fees  payments  closing');
    for (const m of monthly(all, S)) report.push(`${m.month}  ${m.moneyIn.toFixed(2).padStart(8)}  ${m.moneyOut.toFixed(2).padStart(8)}  ${m.fees.toFixed(2).padStart(6)}  ${String(m.payments).padStart(5)}  ${m.closing.toFixed(2).padStart(8)}`);
    report.push('\nOut by category');
    for (const c of categories(all, S)) report.push(`  ${c.category.padEnd(34)} ${c.total.toFixed(2).padStart(9)}  ×${c.count}`);
    report.push('\nIn by category');
    for (const c of categories(all, S, 'in')) report.push(`  ${c.category.padEnd(34)} ${c.total.toFixed(2).padStart(9)}  ×${c.count}`);
    const byGroup = (g: string) => all.filter((t) => t.group === g).map((t) => `${t.direction}:${t.category}`);
    for (const g of ['loan', 'own']) {
      const counts = new Map<string, number>();
      for (const k of byGroup(g)) counts.set(k, (counts.get(k) ?? 0) + 1);
      report.push(`\n${g}: ${[...counts].map(([k, n]) => `${k} ×${n}`).join(', ')}`);
    }
    const ins = new Map<string, number>();
    for (const t of all.filter((t) => t.direction === 'in')) { const k = `${t.type} | ${t.party} | ${t.note ?? ''}`.slice(0, 120); ins.set(k, (ins.get(k) ?? 0) + 1); }
    report.push('\nIncoming by type/party:', ...[...ins].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, n]) => `  ${n}\t${k}`));
    const other = all.filter((t) => t.category === 'Other bills');
    report.push(`\nOther bills parties: ${[...new Set(other.map((t) => t.party))].join(', ')}`);
    const h = hiddenCharges(all);
    report.push(`\nUnlisted balance changes: −${h.deducted} / +${h.credited} across ${h.gaps.length} gaps; ${h.overdraftFunded.length} overdraft-funded payments (${h.overdraftTotal})`);

    mkdirSync('data', { recursive: true });
    writeFileSync('data/report.txt', report.join('\n') + '\n');
    expect(bad.length).toBeLessThanOrEqual(all.length * 0.01);
  }, 120000);
});
