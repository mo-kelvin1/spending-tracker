export type Direction = 'in' | 'out';

/**
 * main: ordinary income and spending.
 * loan: QwikLoan (or similar) disbursements and repayments.
 * own:  moves between the owner's own accounts (other wallet, bank).
 */
export type Group = 'main' | 'loan' | 'own';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  direction: Direction;
  group: Group;
  category: string;
  party: string;
  amount: number;
  fee: number;
  balanceBefore: number;
  balanceAfter: number;
  /** Transaction type as printed on the statement, when imported from a PDF. */
  type?: string;
  /** Free text kept from the statement (reference, note) for rule matching. */
  note?: string;
  /** Which file it came from. */
  source: string;
}

export type RuleField = 'party' | 'note' | 'type' | 'any';

export interface Rule {
  id: string;
  field: RuleField;
  /** Case-insensitive substring. */
  contains: string;
  category: string;
  /** Optionally move the transaction into another group (e.g. mark a person as "own"). */
  group?: Group;
  /** Only apply to this direction. */
  direction?: Direction;
}

export interface Settings {
  /** Days shown as "low balance" when the end-of-day balance is under this. */
  lowBalance: number;
  /** Include loan money in totals. */
  includeLoans: boolean;
  /** Include moves between own accounts in totals. */
  includeOwn: boolean;
}

export interface Filters {
  from: string; // YYYY-MM-DD or ''
  to: string;
  categories: string[]; // empty = all
  search: string;
}
