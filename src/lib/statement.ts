// Turns the positioned text of an MTN MoMo statement into transactions.
// Pure functions only, so it runs (and is tested) outside the browser too.
import type { Transaction } from '../types';
import { baseCategory } from './categorize';
import { txId } from './ids';

export interface TextItem {
  str: string;
  x: number;
  y: number;
  w: number;
  page: number;
}

export interface Line {
  page: number;
  y: number;
  items: TextItem[];
  text: string;
}

/** Groups text fragments into visual lines, top of each page first. */
export function groupLines(items: TextItem[]): Line[] {
  const sorted = [...items].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const it of sorted) {
    const line = lines[lines.length - 1];
    if (line && line.page === it.page && Math.abs(line.y - it.y) < 2.5) line.items.push(it);
    else lines.push({ page: it.page, y: it.y, items: [it], text: '' });
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    l.text = l.items.map((i) => i.str).join(' ');
  }
  return lines;
}

// Column labels as they may appear in the header, lower case without dots.
const COLUMNS: Record<string, string[]> = {
  date: ['transaction date', 'trans date', 'date', 'date/time', 'date time'],
  fromAcct: ['from acct', 'from account'],
  fromName: ['from name', 'sender', 'sender name'],
  fromNo: ['from no', 'from number', 'sender no'],
  type: ['trans type', 'transaction type', 'type', 'description'],
  amount: ['amount', 'amount (ghs)', 'amt'],
  fees: ['fees', 'fee', 'charges'],
  elevy: ['e-levy', 'elevy', 'e levy', 'levy'],
  balBefore: ['bal before', 'balance before', 'opening balance'],
  balAfter: ['bal after', 'balance after', 'closing balance', 'balance'],
  toNo: ['to no', 'to number', 'receiver no'],
  toName: ['to name', 'receiver', 'receiver name', 'recipient'],
  toAcct: ['to acct', 'to account'],
  fid: ['f_id', 'fid', 'transaction id', 'trans id', 'id'],
  ref: ['ref', 'reference', 'note', 'message'],
  ova: ['ova'],
};

const norm = (s: string) => s.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();

interface ColumnPos {
  key: string;
  center: number;
}

const center = (it: TextItem) => it.x + it.w / 2;

function matchHeader(line: Line): ColumnPos[] | null {
  const found: ColumnPos[] = [];
  const used = new Set<string>();
  // A label may be split over 1-3 fragments ("BAL" "BEFORE").
  for (let i = 0; i < line.items.length; i++) {
    for (let n = 3; n >= 1; n--) {
      if (i + n > line.items.length) continue;
      const parts = line.items.slice(i, i + n);
      const label = norm(parts.map((it) => it.str).join(' '));
      const key = Object.keys(COLUMNS).find((k) => !used.has(k) && COLUMNS[k].includes(label));
      if (key) {
        const last = parts[parts.length - 1];
        found.push({ key, center: (parts[0].x + last.x + last.w) / 2 });
        used.add(key);
        i += n - 1;
        break;
      }
    }
  }
  const ok = used.has('date') && used.has('amount') && (used.has('balAfter') || used.has('balBefore'));
  return ok ? found.sort((a, b) => a.center - b.center) : null;
}

/** Values sit centred under their header, so each fragment goes to the header whose centre is nearest. */
function nearestColumn(cols: ColumnPos[], it: TextItem): string {
  const c = center(it);
  let best = cols[0];
  for (const col of cols) if (Math.abs(col.center - c) < Math.abs(best.center - c)) best = col;
  return best.key;
}

const MONTHS: Record<string, string> = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };

/** Accepts 2026-01-12 16:36[:22], 12/01/2026 16:36, 12-Jan-2026 04:36:22 PM. Returns null if there's no date. */
export function parseDateTime(s: string): { date: string; time: string } | null {
  const t = s.trim();
  const time = (() => {
    const tm = t.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i);
    if (!tm) return '00:00';
    let h = Number(tm[1]);
    const ap = tm[3]?.toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${tm[2]}`;
  })();
  let m = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, time };
  m = t.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return { date: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, time };
  m = t.match(/(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s-](\d{2,4})/);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return { date: `${y}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, '0')}`, time };
  }
  return null;
}

const money = (s: string | undefined) => {
  if (!s) return 0;
  const n = Number(s.replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export type RawRow = Record<string, string>;

export interface ParseResult {
  transactions: Transaction[];
  rows: RawRow[];
  skipped: string[];
  headerFound: boolean;
  owner: string | null;
}

/** Reconstructs table rows: each line with a date starts a row; wrapped text above or below joins the nearest row. */
export function parseRows(lines: Line[]): { rows: RawRow[]; skipped: string[]; headerFound: boolean; owner: string | null } {
  let cols: ColumnPos[] | null = null;
  let owner: string | null = null;
  const skipped: string[] = [];
  const anchors: { page: number; y: number; frags: { key: string; y: number; x: number; str: string }[] }[] = [];
  const loose: { line: Line; cols: ColumnPos[] }[] = [];
  const headerY = new Map<number, number>();

  for (const line of lines) {
    const holder = line.text.match(/HOLDER NAME:\s*(.+)$/i);
    if (holder) owner = holder[1].trim();
    const h = matchHeader(line);
    if (h) {
      cols = h; // repeated on every page
      headerY.set(line.page, line.y);
      continue;
    }
    if (!cols) continue;
    const dateCol = cols[0];
    const first = line.items[0];
    const isRow = nearestColumn(cols, first) === dateCol.key && parseDateTime(line.text.slice(0, 40));
    if (isRow) anchors.push({ page: line.page, y: line.y, frags: line.items.map((it) => ({ key: nearestColumn(cols!, it), y: it.y, x: it.x, str: it.str })) });
    else loose.push({ line, cols });
  }

  // Cells are centred on their row, so wrapped text above or below belongs to the nearest row on the page.
  // Page titles (above the header) and footers are left out.
  for (const { line, cols: c } of loose) {
    const furniture = /^(powered by|page \d|mobile money transaction history)/i.test(line.text) || line.y >= (headerY.get(line.page) ?? Infinity);
    let best: (typeof anchors)[number] | null = null;
    if (!furniture) for (const a of anchors) if (a.page === line.page && (!best || Math.abs(a.y - line.y) < Math.abs(best.y - line.y))) best = a;
    if (best && Math.abs(best.y - line.y) <= 30) best.frags.push(...line.items.map((it) => ({ key: nearestColumn(c, it), y: it.y, x: it.x, str: it.str })));
    else skipped.push(line.text);
  }

  const rows = anchors.map((a) => {
    const row: RawRow = {};
    a.frags.sort((p, q) => q.y - p.y || p.x - q.x);
    for (const f of a.frags) row[f.key] = row[f.key] ? `${row[f.key]} ${f.str}` : f.str;
    return row;
  });
  return { rows, skipped, headerFound: cols !== null, owner };
}

const tidy = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** "SAMUEL AMOH OWUSU" -> "Samuel Amoh Owusu"; leaves mixed-case names alone. */
export function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-'(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
}

interface Classified {
  category: string;
  group: Transaction['group'];
  party: string;
  note?: string;
}

/** Merchants paid through Paystack/Hubtel etc., named in the REF column. */
const DATA_SELLERS: [RegExp, string][] = [
  [/swiftdata/i, 'SwiftData'],
  [/datagod/i, 'Datagod'],
  [/bestdeals/i, 'BestDealsGh'],
  [/one4all/i, 'One4all'],
  [/transflow|internet package|evoucher/i, 'TransFlow internet package'],
  [/uniflow/i, 'Uniflow'],
  [/\d+\s?(mb|gb)/i, 'Data bundle'],
];

/**
 * Categorises a row using what MTN MoMo statements actually print:
 * TRANS. TYPE (TRANSFER, PAYMENT, DEBIT, CASH_OUT…), TO/FROM NAME, REF and the OVA (provider code).
 * Returns null for rows it doesn't recognise, which then fall back to keyword rules.
 */
export function classifyMomo(r: {
  direction: 'in' | 'out';
  type: string;
  toName: string;
  fromName: string;
  fromAcct?: string;
  ref: string;
  ova: string;
  owner: string | null;
  /** Accounts that QwikLoan repayments go to; money from them is a loan disbursement. */
  loanAccounts?: Set<string>;
}): Classified | null {
  const type = r.type.replace(/\s+/g, '').toUpperCase();
  const ova = r.ova.replace(/\s+/g, '').toUpperCase();
  const all = `${r.toName} ${r.fromName} ${r.ref} ${r.ova}`;
  const own = (name: string) => !!r.owner && name.toUpperCase() === r.owner.toUpperCase();

  if (r.direction === 'in' && r.fromAcct && r.loanAccounts?.has(r.fromAcct) && !r.fromName) return { category: 'QwikLoan received', group: 'loan', party: 'QwikLoan' };
  if (/QWIKLOAN/i.test(all)) return r.direction === 'in' ? { category: 'QwikLoan received', group: 'loan', party: 'QwikLoan' } : { category: 'QwikLoan repayment', group: 'loan', party: 'QwikLoan repayment' };
  // Money pulled into or pushed out to the owner's GCB account through the GCB app.
  if (r.direction === 'out' && /GCB/i.test(all)) return { category: 'To GCB bank', group: 'own', party: 'GCB bank', note: r.ref.replace(/^GCBMOBILEA:/i, '') || undefined };
  if (r.direction === 'in' && /GCB/i.test(r.fromName)) return { category: 'From GCB bank', group: 'own', party: 'GCB bank', note: r.ref || undefined };

  // Incoming from another network or a bank: the sender is "NAME ,NUMBER,note from BANK" in REF.
  if (r.direction === 'in' && (/INTEROPERABILITY/i.test(r.fromName) || /GIPS|\bfrom\b/i.test(r.ref)) && r.ref.includes(',')) {
    const [name, , ...rest] = r.ref.split(',');
    const via = r.ref.match(/from\s+(.+)$/i)?.[1];
    return { category: 'Received from people & organisations', group: 'main', party: titleCase(tidy(name) || 'Unnamed'), note: [tidy(rest.join(',')), via && `via ${via}`].filter(Boolean).join(' · ') || undefined };
  }
  // No sender name and no reference, from an account that isn't QwikLoan's: MoMo's periodic interest payouts.
  if (r.direction === 'in' && !r.fromName && !r.ref && type === 'TRANSFER') return { category: 'Interest/adjustment', group: 'main', party: 'MTN interest' };
  if (r.direction === 'in' && /^credit\.?inv/i.test(r.fromName)) return { category: 'Received from people & organisations', group: 'main', party: 'Hubtel credit' };

  switch (type) {
    case 'TRANSFER':
      if (r.direction === 'out') return own(r.toName) ? { category: 'To own other MoMo', group: 'own', party: 'Own other MoMo wallet' } : { category: 'Sent to people & shops (MoMo)', group: 'main', party: titleCase(r.toName || 'Unnamed'), note: r.ref || undefined };
      return own(r.fromName) ? { category: 'From own other MoMo', group: 'own', party: 'Own other MoMo wallet' } : { category: 'Received from people & organisations', group: 'main', party: titleCase(r.fromName || 'Unnamed'), note: r.ref || undefined };
    case 'PAYMENT_SEND':
      return { category: 'Sent to people & shops (MoMo)', group: 'main', party: titleCase(r.toName || 'Unnamed'), note: r.ref || undefined };
    case 'CASH_OUT':
      return { category: 'Cash withdrawal', group: 'main', party: 'Agent cash-out', note: titleCase(r.toName) || undefined };
    case 'CASH_IN':
      return { category: 'Cash deposit', group: 'main', party: titleCase(r.fromName || 'Agent'), note: undefined };
    case 'ADJUSTMENT':
    case 'INTEREST':
      return { category: 'Interest/adjustment', group: 'main', party: 'MTN' };
  }

  if (r.direction === 'out') {
    if (ova.includes('AIRTIME')) return { category: 'Airtime & data', group: 'main', party: 'MTN airtime', note: r.ref || undefined };
    if (ova === 'ECGPP' || /electricity company/i.test(all)) return { category: 'Electricity', group: 'main', party: 'Electricity' };
    if (ova.includes('CISNG')) return { category: 'Airtime & data', group: 'main', party: 'MTN bundle' };
    if (/sportybet|betway|soccerbet|1xbet|msport/i.test(all)) return { category: 'Betting', group: 'main', party: 'Betting' };
    if (/university of science|knust/i.test(all)) return { category: 'KNUST payments', group: 'main', party: 'School' };
    if (ova.includes('MYOWN') || /mandate/i.test(r.ref)) return { category: 'MyOwn automatic debit', group: 'main', party: 'MyOwn mandate' };
    for (const [re, name] of DATA_SELLERS) if (re.test(all)) return { category: 'Airtime & data', group: 'main', party: name };
    // Transfers to Telecel or bank accounts: the real recipient is "NAME,NUMBER,note" in REF.
    if (/PUSH ?OVA/i.test(r.toName) || ova.startsWith('MMI')) {
      const [name, , ...rest] = r.ref.split(',');
      return { category: 'Sent to Telecel & bank accounts', group: 'main', party: titleCase(tidy(name) || 'Unnamed'), note: tidy(rest.join(',')) || undefined };
    }
    if (type === 'DEBIT' || type === 'PAYMENT') {
      const merchant = [r.ref, r.toName].map((s) => s.replace(/\bpayment\b/i, '').trim()).find((s) => s && !/paystack|^bills\.inv|^debit\.?inv|^-$/i.test(s));
      return { category: 'Other bills', group: 'main', party: merchant ? titleCase(merchant) : 'Other bills' };
    }
  }
  return null;
}

/** Full pipeline: lines → rows → transactions, oldest first. */
export function parseStatement(lines: Line[], source: string): ParseResult {
  const { rows, skipped, headerFound, owner: holder } = parseRows(lines);

  let owner = holder;
  if (!owner) {
    const freq = new Map<string, number>();
    for (const r of rows) for (const k of ['fromName', 'toName']) if (r[k]) freq.set(tidy(r[k]), (freq.get(tidy(r[k])) ?? 0) + 1);
    owner = [...freq].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }

  const parsed = rows.map((r) => ({ r, dt: parseDateTime(r.date)! }));
  // Statements list newest first; put them oldest first so same-minute rows keep their real order.
  const first = parsed[0]?.dt;
  const last = parsed[parsed.length - 1]?.dt;
  if (first && last && `${first.date}${first.time}` > `${last.date}${last.time}`) parsed.reverse();

  const loanAccounts = new Set(rows.filter((r) => /QWIKLOAN/i.test(`${r.ova ?? ''} ${r.toName ?? ''}`) && r.toAcct).map((r) => tidy(r.toAcct)));
  const transactions: Transaction[] = [];
  parsed.forEach(({ r, dt }, i) => {
    const amount = Math.abs(money(r.amount));
    const before = money(r.balBefore);
    const after = money(r.balAfter);
    const fee = money(r.fees) + money(r.elevy);
    if (!amount && !fee) {
      skipped.push(Object.values(r).join(' | '));
      return;
    }
    const fromName = tidy(r.fromName);
    const toName = tidy(r.toName);
    let direction: 'in' | 'out';
    if (r.balBefore !== undefined && r.balAfter !== undefined && Math.abs(after - before) > 0.001) direction = after > before ? 'in' : 'out';
    else if (owner && toName === owner) direction = 'in';
    else if (owner && fromName === owner) direction = 'out';
    else direction = 'out';
    const type = tidy(r.type);
    const ref = tidy(r.ref);
    const ova = tidy(r.ova);
    const counterpart = direction === 'out' ? toName || tidy(r.toAcct) || tidy(r.toNo) : fromName || tidy(r.fromAcct) || tidy(r.fromNo);
    const c: Classified = classifyMomo({ direction, type, toName, fromName, fromAcct: tidy(r.fromAcct), ref, ova, owner, loanAccounts }) ?? (() => {
      const b = baseCategory(direction, type, counterpart, `${ref} ${ova}`);
      return { ...b, party: b.party ?? titleCase(counterpart || 'Unnamed') };
    })();
    const t: Omit<Transaction, 'id'> = {
      date: dt.date,
      time: dt.time,
      direction,
      group: c.group,
      category: c.category,
      party: c.party,
      amount,
      fee,
      balanceBefore: before,
      balanceAfter: after,
      type: type || undefined,
      note: c.note ?? ([ref, ova].filter(Boolean).join(' · ') || undefined),
      source,
    };
    transactions.push({ ...t, id: txId(t, i) });
  });

  return { transactions, rows, skipped, headerFound, owner };
}
