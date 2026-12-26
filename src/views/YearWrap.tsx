import { useMemo, useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ViewProps } from '../App';
import { yearsIn, yearWrap } from '../lib/yearWrap';
import { categoryColor } from '../lib/categorize';
import { cedi, cedi0, monthLabel, monthShort, num, pct, WEEKDAYS } from '../lib/format';
import { Card, Empty, tooltipStyle } from '../components/ui';

const longDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function YearWrap({ all, settings, goTo }: ViewProps) {
  const years = useMemo(() => yearsIn(all), [all]);
  const [year, setYear] = useState(years[0] ?? '');
  const w = useMemo(() => (year ? yearWrap(all, settings, year) : null), [all, settings, year]);
  if (!w) return <Empty>No data for this year.</Empty>;

  const change = (now: number, before: number) => (before ? (now - before) / before : 0);
  const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

  return (
    <div className="grid wrap-page">
      <section className="wrap-hero wide">
        <div className="row wrap" style={{ justifyContent: 'space-between' }}>
          <div>
            <p className="eyebrow">Your year in MoMo</p>
            <h2 className="wrap-year">{w.year}</h2>
            <p className="muted small">
              {longDate(w.first)} – {longDate(w.last)} · {w.monthCount} months{w.partial && ' (part of the year)'}
            </p>
          </div>
          {years.length > 1 && (
            <select value={year} onChange={(e) => setYear(e.target.value)}>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          )}
        </div>
        <div className="wrap-big">
          <Big label="came in" value={cedi0(w.moneyIn)} />
          <Big label="went out" value={cedi0(w.moneyOut)} />
          <Big label={w.net >= 0 ? 'kept' : 'overspent'} value={cedi0(Math.abs(w.net))} tone={w.net >= 0 ? 'good' : 'warn'} />
          <Big label="spent per month on average" value={cedi0(w.avgOut)} accent />
        </div>
        <p className="muted small">Loans and moves between your own accounts are left out (switch them on at the top). This tab always shows the whole year and ignores the date filter.</p>
      </section>

      <Story title="Average month" emoji="📅">
        <p>
          A typical month: <b>{cedi0(w.avgIn)}</b> in and <b>{cedi0(w.avgOut)}</b> out, about <b>{cedi(w.avgPerDay)}</b> a day.
        </p>
        <p className="muted small">
          The middle month (median) was {cedi0(w.medianMonthOut)}. You spent more than came in during {w.monthsOverBudget} of {w.monthCount} months.
        </p>
      </Story>
      <Story title="Highest spending month" emoji="🔥" onClick={() => goTo('Transactions', monthRange(w.highestOut.month))}>
        <p>
          <b className="wrap-stat">{monthLabel(w.highestOut.month)}</b>
        </p>
        <p>
          {cedi0(w.highestOut.moneyOut)} went out, {pct(w.highestOut.moneyOut / w.avgOut - 1)} above your average, across {w.highestOut.payments} payments.
        </p>
      </Story>
      <Story title="Lightest month" emoji="🌱" onClick={() => goTo('Transactions', monthRange(w.lowestOut.month))}>
        <p>
          <b className="wrap-stat">{monthLabel(w.lowestOut.month)}</b>
        </p>
        <p>Only {cedi0(w.lowestOut.moneyOut)} went out, {pct(1 - w.lowestOut.moneyOut / w.avgOut)} below average.</p>
      </Story>
      <Story title="Biggest income month" emoji="💰">
        <p>
          <b className="wrap-stat">{monthLabel(w.highestIn.month)}</b>
        </p>
        <p>{cedi0(w.highestIn.moneyIn)} came in.</p>
      </Story>
      <Story title="Best and worst month for saving" emoji="⚖️">
        <p>
          Best: <b>{monthLabel(w.bestNet.month)}</b>, <span className={w.bestNet.net >= 0 ? 'up' : 'down'}>{signed(w.bestNet.net)}</span>
        </p>
        <p>
          Worst: <b>{monthLabel(w.worstNet.month)}</b>, <span className={w.worstNet.net >= 0 ? 'up' : 'down'}>{signed(w.worstNet.net)}</span>
        </p>
      </Story>
      {w.previous && (
        <Story title={`Compared with ${w.previous.year}`} emoji="↔️">
          <p>
            Spending per month {arrow(change(w.avgOut, w.previous.avgOut))} from {cedi0(w.previous.avgOut)} to {cedi0(w.avgOut)}.
          </p>
          <p className="muted small">
            Money in: {cedi0(w.previous.moneyIn)} → {cedi0(w.moneyIn)}
          </p>
        </Story>
      )}

      <Card title="Every month against your average" sub="The dashed line is your average month. The highest month is red, the lightest green." className="wide">
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={w.months}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthShort} stroke="var(--muted)" fontSize={12} />
            <YAxis stroke="var(--muted)" fontSize={11} tickFormatter={(v) => num(v)} />
            <Tooltip {...tooltipStyle} labelFormatter={(m) => monthLabel(String(m))} formatter={(v) => cedi(Number(v))} />
            <Legend />
            <ReferenceLine y={w.avgOut} stroke="#f59e0b" strokeDasharray="5 4" label={{ value: `avg ${cedi0(w.avgOut)}`, fill: 'var(--muted)', fontSize: 11, position: 'insideTopRight' }} />
            <Bar dataKey="moneyIn" name="In" fill="#22c55e" fillOpacity={0.35} radius={[3, 3, 0, 0]} />
            <Bar dataKey="moneyOut" name="Out" radius={[3, 3, 0, 0]} fill="#3b82f6">
              {w.months.map((m) => (
                <Cell key={m.month} fill={m.month === w.highestOut.month ? '#ef4444' : m.month === w.lowestOut.month ? '#22c55e' : '#3b82f6'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card title="Quarter by quarter">
        <table>
          <thead>
            <tr>
              <th></th>
              <th className="r">In</th>
              <th className="r">Out</th>
              <th className="r">Net</th>
            </tr>
          </thead>
          <tbody>
            {w.quarters.map((q) => (
              <tr key={q.q}>
                <td>{q.q}</td>
                <td className="r">{cedi0(q.moneyIn)}</td>
                <td className="r">{cedi0(q.moneyOut)}</td>
                <td className={`r ${q.moneyIn - q.moneyOut >= 0 ? 'up' : 'down'}`}>{signed(q.moneyIn - q.moneyOut)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {w.halves.length === 2 && (
          <p className="small">
            You spent <b>{cedi0(w.halves[1].perMonth)}</b> a month in the second half, against {cedi0(w.halves[0].perMonth)} in the first ({arrow(change(w.halves[1].perMonth, w.halves[0].perMonth))}).
          </p>
        )}
      </Card>

      <Card title="Where it went">
        <ul className="rank">
          {w.topCategories.map((c, i) => (
            <li key={c.category} onClick={() => goTo('Transactions', { categories: [c.category], from: `${w.year}-01-01`, to: `${w.year}-12-31` })}>
              <span className="rank-n">{i + 1}</span>
              <span className="cat">
                <i style={{ background: categoryColor(c.category) }} />
                {c.category}
              </span>
              <span className="rank-v">
                {cedi0(c.total)} <span className="muted small">{pct(c.share)}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="People you paid most">
        <Ranked rows={w.topPaid} />
        <p className="muted small">
          You paid {w.people} different people and shops.
          {w.mostFrequent && (
            <>
              {' '}
              The one you paid most often was <b>{w.mostFrequent.party}</b> ({w.mostFrequent.count} times).
            </>
          )}
        </p>
      </Card>
      <Card title="Who paid you most">
        <Ranked rows={w.topPayers} />
      </Card>

      <Story title="Biggest moments" emoji="⭐">
        {w.biggestPayment && (
          <p>
            Biggest payment: <b>{cedi0(w.biggestPayment.amount)}</b> to {w.biggestPayment.party} on {longDate(w.biggestPayment.date)}.
          </p>
        )}
        {w.biggestIncome && (
          <p>
            Biggest income: <b>{cedi0(w.biggestIncome.amount)}</b> from {w.biggestIncome.party} on {longDate(w.biggestIncome.date)}.
          </p>
        )}
        {w.priciestDay && (
          <p>
            Most expensive day: <b>{longDate(w.priciestDay.date)}</b>, {cedi0(w.priciestDay.total)} in {w.priciestDay.count} payments.
          </p>
        )}
      </Story>
      <Story title="Your habits" emoji="🕒">
        <p>
          You spend most on <b>{WEEKDAYS[w.favouriteDay.day]}s</b> ({cedi0(w.favouriteDay.total)} in the year), and most around <b>{hourLabel(w.favouriteHour.hour)}</b>.
        </p>
        <p>
          {num(w.txCount)} transactions, about {(w.txCount / w.activeDays).toFixed(1)} on each day you used MoMo.
          {w.busiestDay && ` Busiest day: ${longDate(w.busiestDay.date)} with ${w.busiestDay.count}.`}
        </p>
      </Story>
      <Story title="Streaks" emoji="🔁">
        <p>
          <b>{w.noSpendDays}</b> days with no spending at all.
        </p>
        {w.longestNoSpend && (
          <p>
            Longest break: <b>{w.longestNoSpend.days} days</b> ({longDate(w.longestNoSpend.from)} – {longDate(w.longestNoSpend.to)}).
          </p>
        )}
        {w.longestSpendStreak && (
          <p>
            Longest run of spending every day: <b>{w.longestSpendStreak.days} days</b> ({longDate(w.longestSpendStreak.from)} – {longDate(w.longestSpendStreak.to)}).
          </p>
        )}
      </Story>
      <Story title="What it cost you" emoji="🧾" tone="warn">
        {w.loans && (
          <p>
            <b>{w.loans.cycles.length} QwikLoans</b> (GHS {num(w.loans.borrowed)} borrowed) cost <b>{cedi0(w.loans.cost)}</b> in charges.
          </p>
        )}
        <p>
          MoMo fees: <b>{cedi0(w.feeTotal)}</b>
        </p>
        {w.hidden > 0 && (
          <p>
            Charges the statement doesn't list: <b>{cedi0(w.hidden)}</b>
          </p>
        )}
        {w.overdraft > 0 && <p className="muted small">You also borrowed {cedi0(w.overdraft)} on overdraft to cover payments bigger than your balance.</p>}
        <p className="muted small">
          Together: {cedi0((w.loans?.cost ?? 0) + w.feeTotal + w.hidden)}, about {cedi0(((w.loans?.cost ?? 0) + w.feeTotal + w.hidden) / w.monthCount)} a month.
        </p>
      </Story>
    </div>
  );
}

function monthRange(m: string) {
  const [y, mo] = m.split('-').map(Number);
  return { from: `${m}-01`, to: new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10), categories: [], search: '' };
}

const signed = (x: number) => `${x >= 0 ? '+' : '−'}${cedi0(Math.abs(x))}`;
const arrow = (c: number) => (c >= 0 ? <span className="down">▲ up {pct(c)}</span> : <span className="up">▼ down {pct(-c)}</span>);

function Big({ label, value, tone, accent }: { label: string; value: string; tone?: 'good' | 'warn'; accent?: boolean }) {
  return (
    <div className={`big ${tone ?? ''} ${accent ? 'accent' : ''}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function Story({ title, emoji, children, onClick, tone }: { title: string; emoji: string; children: ReactNode; onClick?: () => void; tone?: 'warn' }) {
  return (
    <section className={`card story ${onClick ? 'clickable' : ''} ${tone ?? ''}`} onClick={onClick}>
      <h2>
        <span aria-hidden>{emoji}</span> {title}
      </h2>
      {children}
    </section>
  );
}

function Ranked({ rows }: { rows: { party: string; total: number; count: number }[] }) {
  if (!rows.length) return <p className="muted small">Nobody yet.</p>;
  const max = rows[0].total;
  return (
    <ul className="rank">
      {rows.map((r, i) => (
        <li key={r.party}>
          <span className="rank-n">{i + 1}</span>
          <span className="rank-name">
            {r.party}
            <span className="rank-bar" style={{ width: `${(r.total / max) * 100}%` }} />
          </span>
          <span className="rank-v">
            {cedi0(r.total)} <span className="muted small">×{r.count}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
