import type { Direction, Group, Rule, Transaction } from '../types';

export const CATEGORY_COLORS: Record<string, string> = {
  'Sent to people & shops (MoMo)': '#3b82f6',
  'Sent to Telecel & bank accounts': '#6366f1',
  'Airtime & data': '#f59e0b',
  'Cash withdrawal': '#10b981',
  Electricity: '#eab308',
  Betting: '#ef4444',
  'KNUST payments': '#8b5cf6',
  'Other bills': '#64748b',
  'MyOwn automatic debit': '#14b8a6',
  'QwikLoan repayment': '#dc2626',
  'QwikLoan received': '#f97316',
  'Received from people & organisations': '#22c55e',
  'Cash deposit': '#16a34a',
  'Interest/adjustment': '#a3a3a3',
};

const PALETTE = ['#0ea5e9', '#d946ef', '#84cc16', '#f43f5e', '#06b6d4', '#a855f7', '#fb923c', '#4ade80', '#facc15', '#2dd4bf'];

export function categoryColor(cat: string): string {
  if (CATEGORY_COLORS[cat]) return CATEGORY_COLORS[cat];
  let h = 0;
  for (let i = 0; i < cat.length; i++) h = (h * 31 + cat.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

interface Base {
  category: string;
  group: Group;
  party?: string;
}

/**
 * First-pass categorisation for a row read from a statement PDF.
 * `type` is the statement's transaction type, `party` the counterparty name.
 */
export function baseCategory(direction: Direction, type: string, party: string, note = ''): Base {
  const all = `${type} ${party} ${note}`.toLowerCase();
  const has = (...words: string[]) => words.some((w) => all.includes(w));

  if (has('qwikloan', 'qwik loan')) {
    return direction === 'in'
      ? { category: 'QwikLoan received', group: 'loan', party: 'QwikLoan' }
      : { category: 'QwikLoan repayment', group: 'loan', party: 'QwikLoan repayment' };
  }
  if (has('gcb')) {
    return { category: direction === 'in' ? 'From GCB bank' : 'To GCB bank', group: 'own', party: 'GCB bank' };
  }
  if (has('cash_out', 'cash out', 'cashout', 'withdrawal')) return { category: 'Cash withdrawal', group: 'main', party: 'Agent cash-out' };
  if (has('cash_in', 'cash in', 'cashin', 'deposit')) return { category: 'Cash deposit', group: 'main' };
  if (has('interest', 'adjustment')) return { category: 'Interest/adjustment', group: 'main' };
  if (direction === 'out') {
    if (has('airtime', 'bundle', 'data', 'one4all', 'swiftdata', 'transflow', 'datagod')) return { category: 'Airtime & data', group: 'main' };
    if (has('ecg', 'electricity', 'prepaid', 'nedco', 'power')) return { category: 'Electricity', group: 'main', party: 'Electricity' };
    if (has('bet', 'sporty', 'betway', 'soccerbet', '1xbet', 'msport')) return { category: 'Betting', group: 'main', party: 'Betting' };
    if (has('knust')) return { category: 'KNUST payments', group: 'main', party: 'School' };
    if (has('myown', 'mandate')) return { category: 'MyOwn automatic debit', group: 'main' };
    if (has('telecel', 'vodafone', 'airteltigo', 'at money', 'bank', 'ghipss', 'gip')) return { category: 'Sent to Telecel & bank accounts', group: 'main' };
    if (has('payment', 'bill', 'merchant', 'hubtel', 'expresspay')) return { category: 'Other bills', group: 'main' };
    return { category: 'Sent to people & shops (MoMo)', group: 'main' };
  }
  return { category: 'Received from people & organisations', group: 'main' };
}

function ruleMatches(r: Rule, t: Transaction): boolean {
  if (r.direction && r.direction !== t.direction) return false;
  const needle = r.contains.trim().toLowerCase();
  if (!needle) return false;
  const fields =
    r.field === 'any' ? [t.party, t.note ?? '', t.type ?? '', t.category] : r.field === 'party' ? [t.party] : r.field === 'note' ? [t.note ?? ''] : [t.type ?? ''];
  return fields.some((f) => f.toLowerCase().includes(needle));
}

/** Applies user rules on top of imported categories. Later rules win. Returns new objects. */
export function applyRules(txs: Transaction[], rules: Rule[]): Transaction[] {
  if (!rules.length) return txs;
  return txs.map((t) => {
    let out = t;
    for (const r of rules) {
      if (ruleMatches(r, t)) out = { ...out, category: r.category, group: r.group ?? out.group };
    }
    return out;
  });
}
