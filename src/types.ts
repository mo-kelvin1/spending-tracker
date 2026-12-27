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

/** Something the owner logged by hand because no MoMo statement shows it. */
export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD
  direction: Direction;
  category: string;
  amount: number;
  note: string;
  /**
   * momo-cash: paid with cash withdrawn from MoMo. The withdrawal is already on the
   *            statement, so this only says what the cash was spent on.
   * other:     money MoMo never saw (bank, card, cash received by hand).
   */
  paidWith: 'momo-cash' | 'other';
}

export type Bucket = 'needs' | 'wants' | 'savings';

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  /** What was already saved when the goal was created. */
  startSaved: number;
  startDate: string;
  targetDate: string;
}

/** Per-category choices. A category without an entry uses the default bucket and no limit. */
export interface Budget {
  category: string;
  bucket: Bucket;
  /** GHS per month; null = no limit. */
  limit: number | null;
}

export interface Plan {
  /** Expected income per month; null = use the average from past months. */
  income: number | null;
  /** Percentages of income, adding up to 100. */
  split: Record<Bucket, number>;
  /** The date being saved towards. '' = a year from today. */
  until: string;
}

/** Everything the app keeps in its database. */
export interface StoredData {
  transactions: Transaction[];
  rules: Rule[];
  settings: Settings;
  expenses: Expense[];
  goals: Goal[];
  budgets: Budget[];
  plan: Plan;
}
