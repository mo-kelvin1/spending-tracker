import { useEffect, useMemo, useRef, useState } from 'react';
import type { Filters, Rule, Settings, StoredData, Transaction } from './types';
import { applyRules } from './lib/categorize';
import { applyFilters } from './lib/analysis';
import { saveData } from './lib/db';
import { chrono } from './lib/store';
import { InstallButton } from './components/pwa';
import Overview from './views/Overview';
import Insights from './views/Insights';
import YearWrap from './views/YearWrap';
import Categories from './views/Categories';
import People from './views/People';
import Loans from './views/Loans';
import Patterns from './views/Patterns';
import Balance from './views/Balance';
import Transactions from './views/Transactions';
import Rules from './views/Rules';
import Plan from './views/Plan';
import Expenses from './views/Expenses';
import Import from './views/Import';

export interface ViewProps {
  txs: Transaction[]; // filtered
  all: Transaction[]; // categorised, unfiltered
  settings: Settings;
  filters: Filters;
  setFilters: (f: Filters) => void;
  goTo: (tab: Tab, f?: Partial<Filters>) => void;
  addRule: (r: Rule) => void;
}

const TABS = ['Overview', 'Plan', 'Expenses', 'Year wrap', 'Insights', 'Categories', 'People', 'Loans & fees', 'Patterns', 'Balance', 'Transactions', 'Rules', 'Import'] as const;
export type Tab = (typeof TABS)[number];

const EMPTY_FILTERS: Filters = { from: '', to: '', categories: [], search: '' };

/** These work without any statements, and always use all the data rather than the filtered part. */
const STANDALONE: Tab[] = ['Plan', 'Expenses', 'Rules', 'Import'];

/** State that is written to the database whenever it changes. */
function useStored<K extends keyof StoredData>(key: K, initial: StoredData[K]) {
  const [value, setValue] = useState(initial);
  const saved = useRef(initial);
  useEffect(() => {
    if (saved.current === value) return;
    saved.current = value;
    saveData(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}

export default function App({ data }: { data: StoredData }) {
  const [raw, setRaw] = useStored('transactions', data.transactions);
  const [rules, setRules] = useStored('rules', data.rules);
  const [settings, setSettings] = useStored('settings', data.settings);
  const [expenses, setExpenses] = useStored('expenses', data.expenses);
  const [goals, setGoals] = useStored('goals', data.goals);
  const [budgets, setBudgets] = useStored('budgets', data.budgets);
  const [plan, setPlan] = useStored('plan', data.plan);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [tab, setTab] = useState<Tab>(() => (data.transactions.length ? 'Overview' : data.expenses.length || data.goals.length ? 'Plan' : 'Import'));

  const all = useMemo(() => applyRules([...raw].sort(chrono), rules), [raw, rules]);
  const txs = useMemo(() => applyFilters(all, filters), [all, filters]);
  const months = useMemo(() => [...new Set(all.map((t) => t.date.slice(0, 7)))], [all]);

  const goTo = (t: Tab, f?: Partial<Filters>) => {
    if (f) setFilters({ ...filters, ...f });
    setTab(t);
    window.scrollTo({ top: 0 });
  };
  const props: ViewProps = { txs, all, settings, filters, setFilters, goTo, addRule: (r) => setRules((rs) => [...rs, r]) };
  const filtered = filters.from || filters.to || filters.categories.length || filters.search;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="logo">₵</span>
          <div>
            <h1>MoMo Spending Tracker</h1>
            <p className="muted small">{all.length ? `${all.length.toLocaleString()} transactions · ${all[0].date} to ${all[all.length - 1].date}` : 'No statements imported yet'}</p>
          </div>
          <InstallButton />
        </div>
        {all.length > 0 && !STANDALONE.includes(tab) && (
          <div className="filters">
            <label>
              From
              <input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
            </label>
            <label>
              To
              <input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
            </label>
            <select
              value=""
              onChange={(e) => {
                const [y, m] = e.target.value.split('-').map(Number);
                if (!y) return;
                const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
                setFilters({ ...filters, from: `${e.target.value}-01`, to: last });
              }}
            >
              <option value="">Jump to month…</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <label className="check">
              <input type="checkbox" checked={settings.includeLoans} onChange={(e) => setSettings({ ...settings, includeLoans: e.target.checked })} />
              Count loans
            </label>
            <label className="check">
              <input type="checkbox" checked={settings.includeOwn} onChange={(e) => setSettings({ ...settings, includeOwn: e.target.checked })} />
              Count own-account moves
            </label>
            {filtered && (
              <button className="chip" onClick={() => setFilters(EMPTY_FILTERS)}>
                Clear filters ✕
              </button>
            )}
          </div>
        )}
        {(filters.categories.length > 0 || filters.search) && !STANDALONE.includes(tab) && (
          <p className="small notice">
            Every tab is filtered to
            {filters.categories.length > 0 && (
              <>
                {' '}
                <b>{filters.categories.join(', ')}</b>
              </>
            )}
            {filters.search && (
              <>
                {' '}
                transactions matching “<b>{filters.search}</b>”
              </>
            )}
            .
          </p>
        )}
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)} disabled={!all.length && !STANDALONE.includes(t)}>
              {t}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {tab === 'Overview' && <Overview {...props} />}
        {tab === 'Plan' && <Plan all={all} expenses={expenses} goals={goals} setGoals={setGoals} budgets={budgets} setBudgets={setBudgets} plan={plan} setPlan={setPlan} />}
        {tab === 'Expenses' && <Expenses all={all} expenses={expenses} setExpenses={setExpenses} />}
        {tab === 'Year wrap' && <YearWrap {...props} />}
        {tab === 'Insights' && <Insights {...props} />}
        {tab === 'Categories' && <Categories {...props} />}
        {tab === 'People' && <People {...props} />}
        {tab === 'Loans & fees' && <Loans {...props} />}
        {tab === 'Patterns' && <Patterns {...props} />}
        {tab === 'Balance' && <Balance {...props} />}
        {tab === 'Transactions' && <Transactions {...props} />}
        {tab === 'Rules' && <Rules rules={rules} setRules={setRules} all={all} settings={settings} setSettings={setSettings} />}
        {tab === 'Import' && <Import raw={raw} setRaw={setRaw} onDone={() => setTab('Overview')} />}
      </main>
      <footer className="muted small">All data stays on this device. Nothing is uploaded.</footer>
    </div>
  );
}
