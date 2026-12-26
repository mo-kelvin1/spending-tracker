import type { Direction, Group, Transaction } from '../types';
import { txId } from './ids';

/** RFC 4180 CSV parser: quoted fields, doubled quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

const HEADER_ALIASES: Record<string, string[]> = {
  date: ['date'],
  time: ['time'],
  direction: ['direction'],
  group: ['group'],
  category: ['category'],
  party: ['party', 'name'],
  amount: ['amount'],
  fee: ['fee', 'fees'],
  balanceBefore: ['balance_before', 'balancebefore', 'bal_before'],
  balanceAfter: ['balance_after', 'balanceafter', 'bal_after'],
  type: ['type'],
  note: ['note'],
};

/**
 * Reads the tracker's own CSV format (also the format of the earlier MoMo dashboard's export):
 * date,time,direction,group,category,party,amount,fee,balance_before,balance_after[,type,note]
 */
export function transactionsFromCsv(text: string, source: string): Transaction[] {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col: Record<string, number> = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    col[key] = header.findIndex((h) => aliases.includes(h));
  }
  for (const req of ['date', 'direction', 'amount']) {
    if (col[req] < 0) throw new Error(`CSV is missing the "${req}" column`);
  }
  const get = (r: string[], k: string) => (col[k] >= 0 ? (r[col[k]] ?? '').trim() : '');
  const n = (s: string) => (s === '' ? 0 : Number(s.replace(/,/g, '')));

  return rows.slice(1).map((r, i) => {
    const direction = get(r, 'direction') as Direction;
    const group = (get(r, 'group') || 'main') as Group;
    const t: Transaction = {
      id: '',
      date: get(r, 'date'),
      time: get(r, 'time') || '00:00',
      direction: direction === 'in' ? 'in' : 'out',
      group: group === 'loan' || group === 'own' ? group : 'main',
      category: get(r, 'category') || 'Uncategorised',
      party: get(r, 'party') || 'Unknown',
      amount: n(get(r, 'amount')),
      fee: n(get(r, 'fee')),
      balanceBefore: n(get(r, 'balanceBefore')),
      balanceAfter: n(get(r, 'balanceAfter')),
      type: get(r, 'type') || undefined,
      note: get(r, 'note') || undefined,
      source,
    };
    t.id = txId(t, i);
    return t;
  });
}

const esc = (v: string | number | undefined) => {
  const s = v === undefined ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function transactionsToCsv(txs: Transaction[]): string {
  const head = 'date,time,direction,group,category,party,amount,fee,balance_before,balance_after,type,note,source';
  const lines = txs.map((t) =>
    [t.date, t.time, t.direction, t.group, t.category, t.party, t.amount, t.fee, t.balanceBefore, t.balanceAfter, t.type, t.note, t.source]
      .map(esc)
      .join(','),
  );
  return [head, ...lines].join('\n') + '\n';
}
