import { useMemo, useState, type ReactNode } from 'react';
import type { Bucket, Budget, Expense, Goal, Plan as PlanData, Transaction } from '../types';
import { categoryColor } from '../lib/categorize';
import { addMonths, cedi, cedi0, monthLabel, today } from '../lib/format';
import { newId } from '../lib/ids';
import { baseline, BUCKETS, bucketTotals, categoryPlans, goalStatus, moneyByMonth, monthsUntil } from '../lib/plan';
import { Card, Empty, Kpi, Table } from '../components/ui';

interface Props {
  all: Transaction[];
  expenses: Expense[];
  goals: Goal[];
  setGoals: (g: Goal[]) => void;
  budgets: Budget[];
  setBudgets: (b: Budget[]) => void;
  plan: PlanData;
  setPlan: (p: PlanData) => void;
}

const BUCKET_LABEL: Record<Bucket, string> = { needs: 'Needs', wants: 'Wants', savings: 'Savings' };

function Meter({ value, max, full, goal }: { value: number; max: number; full?: boolean; goal?: boolean }) {
  const share = max > 0 ? value / max : value > 0 ? 1 : 0;
  const over = !goal && value > max;
  return (
    <span className={`meter ${full ? 'full' : ''} ${over ? 'over' : ''}`}>
      <span style={{ width: `${Math.min(100, share * 100)}%` }} />
    </span>
  );
}

export default function Plan({ all, expenses, goals, setGoals, budgets, setBudgets, plan, setPlan }: Props) {
  const now = today();
  const base = useMemo(() => baseline(all, expenses, now), [all, expenses, now]);
  const byMonth = useMemo(() => moneyByMonth(all, expenses), [all, expenses]);
  const months = useMemo(() => [...new Set([now.slice(0, 7), ...byMonth.keys()])].sort().reverse(), [byMonth, now]);
  const [picked, setPicked] = useState('');
  // This month if anything is recorded in it, otherwise the latest month that has data.
  const month = picked || (byMonth.has(months[0]) ? months[0] : (months[1] ?? months[0]));
  const spent = byMonth.get(month)?.spent ?? new Map<string, number>();

  // ---------- dividing income ----------
  const income = plan.income ?? base?.income ?? 0;
  const splitTotal = BUCKETS.reduce((a, b) => a + plan.split[b], 0);
  const allowance = { needs: (income * plan.split.needs) / 100, wants: (income * plan.split.wants) / 100, savings: (income * plan.split.savings) / 100 };
  const cats = categoryPlans(base, spent.keys(), budgets, allowance);
  const usual = bucketTotals(cats.map((c) => [c.bucket, c.average]));
  const actual = bucketTotals(cats.map((c) => [c.bucket, spent.get(c.category) ?? 0]));

  const setBudget = (category: string, change: Partial<Budget>) => {
    const c = cats.find((x) => x.category === category)!;
    setBudgets([...budgets.filter((b) => b.category !== category), { category, bucket: c.bucket, limit: c.limit, ...change }]);
  };

  // ---------- saving towards a date ----------
  const until = plan.until || addMonths(now, 12);
  const span = monthsUntil(now, until);
  const presets: [string, string][] = [
    ['End of this year', `${now.slice(0, 4)}-12-31`],
    ['3 months', addMonths(now, 3)],
    ['6 months', addMonths(now, 6)],
    ['1 year', addMonths(now, 12)],
    ['End of next year', `${Number(now.slice(0, 4)) + 1}-12-31`],
  ];
  const canSave = allowance.savings;
  const habit = income - usual.needs - usual.wants;
  const statuses = goals.map((g) => ({ g, st: goalStatus(g, now) })).sort((a, b) => a.g.targetDate.localeCompare(b.g.targetDate));
  const needed = statuses.reduce((a, { st }) => a + st.perMonth, 0);

  return (
    <div className="grid">
      <Card
        title="How much to save"
        sub={base ? `Based on ${base.basis}, using statements and logged expenses. Loans and moves between your own accounts are left out.` : 'Enter the income you expect, or import a statement to work it out from your history.'}
        className="wide"
      >
        <div className="form">
          <label className="field">
            Income per month (GHS)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={plan.income ?? ''}
              placeholder={base ? base.income.toFixed(0) : 'e.g. 2000'}
              onChange={(e) => setPlan({ ...plan, income: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })}
            />
          </label>
          <label className="field">
            Save until
            <input type="date" min={now} value={until} onChange={(e) => setPlan({ ...plan, until: e.target.value })} />
          </label>
          {presets.map(([label, date]) => (
            <button key={label} className="chip" onClick={() => setPlan({ ...plan, until: date })}>
              {label}
            </button>
          ))}
        </div>
        {income > 0 ? (
          <>
            <div className="kpis">
              <Kpi label={`Save by ${until}`} value={cedi0(canSave * span)} tone="good" hint={`${plan.split.savings}% of income for ${span.toFixed(1)} months`} />
              <Kpi label="That means each month" value={cedi0(canSave)} hint={`${cedi0((canSave * 12) / 52)} a week`} />
              <Kpi label="Left to spend each month" value={cedi0(income - canSave)} hint={`${cedi0(((income - canSave) * 12) / 365)} a day`} />
              {base && <Kpi label="If nothing changes" value={cedi0(habit * span)} tone={habit < 0 ? 'warn' : undefined} hint={habit < 0 ? `you'd overspend by ${cedi0(-habit)} a month` : `${cedi0(habit)} a month left over`} />}
            </div>
            {base && (
              <p className={`verdict ${habit < canSave ? 'warn' : ''}`}>
                {habit < canSave ? (
                  <>
                    To save {cedi0(canSave)} a month, spend <b>{cedi0(canSave - habit)} less each month</b> than you usually do.
                  </>
                ) : (
                  <>Your usual spending already leaves enough to save {cedi0(canSave)} a month. Move it out of your wallet when income arrives.</>
                )}
              </p>
            )}
          </>
        ) : (
          <Empty>Enter your monthly income to see how much you can save.</Empty>
        )}
      </Card>

      <Card title="Divide your income" sub="50/30/20 is a common starting point. Change the percentages to suit you.">
        <Table
          rows={BUCKETS}
          rowKey={(b) => b}
          cols={[
            { key: 'b', label: '', render: (b) => <b>{BUCKET_LABEL[b]}</b> },
            {
              key: 's',
              label: 'Share %',
              align: 'right',
              render: (b) => (
                <input
                  type="number"
                  min={0}
                  max={100}
                  aria-label={`${BUCKET_LABEL[b]} share`}
                  value={plan.split[b]}
                  onChange={(e) => setPlan({ ...plan, split: { ...plan.split, [b]: Math.min(100, Math.max(0, Number(e.target.value))) } })}
                />
              ),
            },
            { key: 'a', label: 'Per month', align: 'right', render: (b) => cedi0(allowance[b]) },
            { key: 'u', label: 'Usually', align: 'right', render: (b) => <span className={b !== 'savings' && base && usual[b] > allowance[b] ? 'down' : ''}>{base ? cedi0(b === 'savings' ? Math.max(0, habit) : usual[b]) : '—'}</span> },
          ]}
        />
        {splitTotal !== 100 && <p className="small down">The shares add up to {splitTotal}%. They should add up to 100%.</p>}
      </Card>

      <Goals statuses={statuses} goals={goals} setGoals={setGoals} now={now} until={until}>
        {goals.length > 0 && needed > 0 && (
          <p className={`verdict ${income > 0 && needed > canSave ? 'warn' : ''}`}>
            Your goals need <b>{cedi0(needed)} a month</b> now.{' '}
            {income > 0 && (needed > canSave ? `That's ${cedi0(needed - canSave)} more than the ${cedi0(canSave)} you plan to save. Raise your savings share, or give a goal more time.` : `That fits in the ${cedi0(canSave)} you plan to save, with ${cedi0(canSave - needed)} to spare.`)}
          </p>
        )}
      </Goals>

      <Card
        title="Monthly limits"
        sub="Put each category under needs, wants or savings, and set a limit if you want one. The groups start as guesses. “Suggested” is your usual spending, reduced where a group is over its share."
        className="wide"
        actions={
          <div className="row wrap">
            <select value={month} aria-label="Month" onChange={(e) => setPicked(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            {base && income > 0 && (
              <button
                onClick={() => {
                  if (budgets.some((b) => b.limit !== null) && !window.confirm('Replace the limits you have set with the suggested ones?')) return;
                  setBudgets(cats.map((c) => ({ category: c.category, bucket: c.bucket, limit: c.bucket !== 'savings' && c.suggested > 0 ? c.suggested : null })));
                }}
              >
                Use suggested limits
              </button>
            )}
          </div>
        }
      >
        <div className="row wrap small muted">
          {(['needs', 'wants'] as const).map((b) => (
            <span key={b}>
              {BUCKET_LABEL[b]}: {cedi0(actual[b])} of {cedi0(allowance[b])} <Meter value={actual[b]} max={allowance[b]} />
            </span>
          ))}
        </div>
        {cats.length ? (
          <Table
            rows={cats}
            rowKey={(c) => c.category}
            cols={[
              {
                key: 'c',
                label: 'Category',
                render: (c) => (
                  <span className="cat">
                    <i style={{ background: categoryColor(c.category) }} />
                    {c.category}
                  </span>
                ),
                sort: (c) => c.category,
              },
              {
                key: 'b',
                label: 'Group',
                render: (c) => (
                  <select value={c.bucket} aria-label={`Group for ${c.category}`} onChange={(e) => setBudget(c.category, { bucket: e.target.value as Bucket })}>
                    {BUCKETS.map((b) => (
                      <option key={b} value={b}>
                        {BUCKET_LABEL[b]}
                      </option>
                    ))}
                  </select>
                ),
                sort: (c) => c.bucket,
              },
              { key: 'u', label: 'Usually', align: 'right', render: (c) => cedi0(c.average), sort: (c) => c.average },
              { key: 's', label: 'Suggested', align: 'right', render: (c) => (c.bucket === 'savings' || !base ? '' : cedi0(c.suggested)) },
              {
                key: 'l',
                label: 'Limit',
                align: 'right',
                render: (c) => (
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    placeholder="none"
                    aria-label={`Limit for ${c.category}`}
                    value={c.limit ?? ''}
                    onChange={(e) => setBudget(c.category, { limit: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })}
                  />
                ),
              },
              { key: 'm', label: `Spent, ${monthLabel(month)}`, align: 'right', render: (c) => cedi0(spent.get(c.category) ?? 0), sort: (c) => spent.get(c.category) ?? 0 },
              {
                key: 'r',
                label: 'Left',
                render: (c) => {
                  if (c.limit === null) return '';
                  const used = spent.get(c.category) ?? 0;
                  return (
                    <span className="row">
                      <Meter value={used} max={c.limit} />
                      <span className={used > c.limit ? 'down' : ''}>{used > c.limit ? `${cedi0(used - c.limit)} over` : cedi0(c.limit - used)}</span>
                    </span>
                  );
                },
              },
            ]}
          />
        ) : (
          <Empty>Categories appear here once you import a statement or log an expense.</Empty>
        )}
      </Card>
    </div>
  );
}

function Goals({ statuses, goals, setGoals, now, until, children }: { statuses: { g: Goal; st: ReturnType<typeof goalStatus> }[]; goals: Goal[]; setGoals: (g: Goal[]) => void; now: string; until: string; children: ReactNode }) {
  const [draft, setDraft] = useState({ name: '', target: '', saved: '', date: '' });
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  function move(g: Goal, sign: 1 | -1) {
    const x = Number(amounts[g.id]);
    if (!(x > 0)) return;
    setGoals(goals.map((o) => (o.id === g.id ? { ...o, saved: Math.max(0, Math.round((o.saved + sign * x) * 100) / 100) } : o)));
    setAmounts({ ...amounts, [g.id]: '' });
  }

  return (
    <Card title="Savings goals" sub="For a yearly target, laptop, rent, fees… Record what you put aside; the app doesn't move money itself.">
      {children}
      {statuses.length > 0 && (
        <ul className="goals">
          {statuses.map(({ g, st }) => (
            <li key={g.id}>
              <div className="spread">
                <span>
                  <b>{g.name}</b>
                  <span className={`tag ${st.state === 'done' || st.state === 'on track' ? 'in' : 'warn'}`}>{st.state}</span>
                </span>
                <span>
                  {cedi(g.saved)} <span className="muted">of {cedi(g.target)}</span>
                </span>
              </div>
              <Meter value={g.saved} max={g.target} full goal />
              <p className="muted small">
                {st.state === 'done'
                  ? 'Target reached.'
                  : st.state === 'late'
                    ? `${cedi(st.left)} short when the date passed on ${g.targetDate}.`
                    : `Save ${cedi(st.perMonth)} a month or ${cedi(st.perWeek)} a week to get there by ${g.targetDate} (${st.daysLeft} days left).`}
              </p>
              <form
                className="row wrap"
                onSubmit={(e) => {
                  e.preventDefault();
                  move(g, 1);
                }}
              >
                <input type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="Amount" aria-label={`Amount for ${g.name}`} style={{ width: 110 }} value={amounts[g.id] ?? ''} onChange={(e) => setAmounts({ ...amounts, [g.id]: e.target.value })} />
                <button type="submit">Add</button>
                <button type="button" onClick={() => move(g, -1)}>
                  Take out
                </button>
                <button type="button" className="link danger" onClick={() => window.confirm(`Delete the goal “${g.name}”?`) && setGoals(goals.filter((o) => o.id !== g.id))}>
                  Delete
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const target = Number(draft.target);
          const saved = Number(draft.saved) || 0;
          if (!draft.name.trim() || !(target > 0)) return;
          setGoals([...goals, { id: newId(), name: draft.name.trim(), target, saved, startSaved: saved, startDate: now, targetDate: draft.date || until }]);
          setDraft({ name: '', target: '', saved: '', date: '' });
        }}
      >
        <label className="field">
          New goal
          <input required value={draft.name} placeholder="e.g. Savings for 2027" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <label className="field">
          Target (GHS)
          <input required type="number" inputMode="decimal" min="0.01" step="0.01" value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })} />
        </label>
        <label className="field">
          Already saved
          <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" value={draft.saved} onChange={(e) => setDraft({ ...draft, saved: e.target.value })} />
        </label>
        <label className="field">
          By
          <input type="date" min={now} value={draft.date || until} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        </label>
        <button className="primary" type="submit">
          Add goal
        </button>
      </form>
    </Card>
  );
}
