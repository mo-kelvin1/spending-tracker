import { useMemo, useState } from 'react';
import type { Expense, Transaction } from '../types';
import { categoryColor } from '../lib/categorize';
import { cedi, today } from '../lib/format';
import { newId } from '../lib/ids';
import { Card, Empty, Kpi, Table } from '../components/ui';

interface Props {
  all: Transaction[];
  expenses: Expense[];
  setExpenses: (e: Expense[]) => void;
}

const COMMON = ['Food', 'Transport', 'Rent', 'School', 'Health', 'Family', 'Clothes', 'Fun', 'Savings'];
const blank = () => ({ date: today(), direction: 'out' as Expense['direction'], category: '', amount: '', note: '', paidWith: 'momo-cash' as Expense['paidWith'] });

export default function Expenses({ all, expenses, setExpenses }: Props) {
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const cats = useMemo(() => [...new Set([...COMMON, ...expenses.map((e) => e.category), ...all.map((t) => t.category)])].sort(), [all, expenses]);
  const rows = useMemo(() => [...expenses].reverse().sort((a, b) => b.date.localeCompare(a.date)), [expenses]);
  const month = today().slice(0, 7);
  const total = (f: (e: Expense) => boolean) => expenses.filter(f).reduce((a, e) => a + e.amount, 0);

  function submit() {
    const amount = Number(draft.amount);
    if (!(amount > 0) || !draft.date) return;
    const e: Expense = {
      ...draft,
      id: editing ?? newId(),
      amount,
      category: draft.category.trim() || (draft.direction === 'in' ? 'Other income' : 'Other'),
      note: draft.note.trim(),
      paidWith: draft.direction === 'in' ? 'other' : draft.paidWith,
    };
    setExpenses(editing ? expenses.map((x) => (x.id === editing ? e : x)) : [...expenses, e]);
    setEditing(null);
    // Keep the date and source: several expenses are often logged in one go.
    setDraft({ ...blank(), date: draft.date, direction: draft.direction, paidWith: draft.paidWith });
  }

  return (
    <div className="grid">
      <Card
        title={editing ? 'Edit entry' : 'Log an expense'}
        sub="For money your MoMo statement can't explain: what you bought with cash, and bank or card payments. Don't log MoMo payments here; they arrive when you import a statement. Entries count on the Plan tab; the other tabs show statements only."
        className="wide"
      >
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="field">
            Type
            <select value={draft.direction} onChange={(e) => setDraft({ ...draft, direction: e.target.value as Expense['direction'] })}>
              <option value="out">Money spent</option>
              <option value="in">Money received</option>
            </select>
          </label>
          <label className="field">
            Amount (GHS)
            <input type="number" inputMode="decimal" min="0.01" step="0.01" required value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
          </label>
          <label className="field">
            Category
            <input list="expense-cats" value={draft.category} placeholder="e.g. Food" onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
          </label>
          <datalist id="expense-cats">
            {cats.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {draft.direction === 'out' && (
            <label className="field">
              Paid with
              <select value={draft.paidWith} onChange={(e) => setDraft({ ...draft, paidWith: e.target.value as Expense['paidWith'] })}>
                <option value="momo-cash">Cash withdrawn from MoMo</option>
                <option value="other">Bank, card or other cash</option>
              </select>
            </label>
          )}
          <label className="field">
            Date
            <input type="date" required value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
          </label>
          <label className="field">
            Note
            <input value={draft.note} placeholder="optional" onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          </label>
          <button className="primary" type="submit">
            {editing ? 'Save' : 'Add'}
          </button>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setDraft(blank());
              }}
            >
              Cancel
            </button>
          )}
        </form>
      </Card>

      <div className="kpis">
        <Kpi label="Spent today" value={cedi(total((e) => e.direction === 'out' && e.date === today()))} />
        <Kpi label="Spent this month" value={cedi(total((e) => e.direction === 'out' && e.date.startsWith(month)))} />
        <Kpi label="Received this month" value={cedi(total((e) => e.direction === 'in' && e.date.startsWith(month)))} />
      </div>

      <Card title="Logged entries" className="wide">
        {rows.length ? (
          <Table
            rows={rows}
            rowKey={(e) => e.id}
            limit={100}
            cols={[
              { key: 'd', label: 'Date', render: (e) => e.date, sort: (e) => e.date },
              {
                key: 'c',
                label: 'Category',
                render: (e) => (
                  <span className="cat">
                    <i style={{ background: categoryColor(e.category) }} />
                    {e.category}
                  </span>
                ),
                sort: (e) => e.category,
              },
              { key: 'n', label: 'Note', render: (e) => e.note },
              { key: 'p', label: 'Paid with', render: (e) => (e.direction === 'in' ? '' : e.paidWith === 'momo-cash' ? 'MoMo cash' : 'Other') },
              {
                key: 'a',
                label: 'Amount',
                align: 'right',
                render: (e) => (
                  <span className={e.direction === 'in' ? 'up' : ''}>
                    {e.direction === 'in' ? '+' : '−'}
                    {cedi(e.amount)}
                  </span>
                ),
                sort: (e) => (e.direction === 'in' ? e.amount : -e.amount),
              },
              {
                key: 'x',
                label: '',
                render: (e) => (
                  <>
                    <button
                      className="link"
                      onClick={() => {
                        setEditing(e.id);
                        setDraft({ ...e, amount: String(e.amount) });
                        window.scrollTo({ top: 0 });
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="link danger"
                      onClick={() => {
                        if (!window.confirm(`Delete ${e.category}, ${cedi(e.amount)}?`)) return;
                        setExpenses(expenses.filter((x) => x.id !== e.id));
                        if (editing === e.id) {
                          setEditing(null);
                          setDraft(blank());
                        }
                      }}
                    >
                      Delete
                    </button>
                  </>
                ),
              },
            ]}
          />
        ) : (
          <Empty>Nothing logged yet.</Empty>
        )}
      </Card>
    </div>
  );
}
