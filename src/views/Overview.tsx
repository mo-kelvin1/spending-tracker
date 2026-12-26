import { useMemo } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ViewProps } from '../App';
import { categories, insights, monthly, summarize } from '../lib/analysis';
import { categoryColor } from '../lib/categorize';
import { cedi, cedi0, monthShort, num, pct } from '../lib/format';
import { Card, Empty, Kpi, tooltipStyle } from '../components/ui';

export default function Overview({ txs, settings, goTo }: ViewProps) {
  const sm = useMemo(() => summarize(txs, settings), [txs, settings]);
  const months = useMemo(() => monthly(txs, settings), [txs, settings]);
  const cats = useMemo(() => categories(txs, settings), [txs, settings]);
  const ins = useMemo(() => insights(txs, settings).slice(0, 4), [txs, settings]);
  if (!sm) return <Empty>No transactions match the filters.</Empty>;

  const top = cats.slice(0, 7);
  const rest = cats.slice(7).reduce((a, c) => a + c.total, 0);
  const pie = rest > 0 ? [...top, { category: 'Everything else', total: rest }] : top;

  return (
    <div className="grid">
      <div className="kpis">
        <Kpi label="Money in" value={cedi0(sm.moneyIn)} hint={`${cedi0(sm.perMonthIn)} / month`} />
        <Kpi label="Money out (incl. fees)" value={cedi0(sm.moneyOut)} hint={`${cedi0(sm.perMonthOut)} / month`} />
        <Kpi label="Net" value={cedi0(sm.net)} tone={sm.net >= 0 ? 'good' : 'warn'} hint={sm.moneyIn ? (sm.net >= 0 ? `${pct(sm.savingsRate)} of income kept` : `spent ${pct(-sm.savingsRate)} more than came in`) : undefined} />
        <Kpi label="Spent per day" value={cedi(sm.perDay)} hint={`over ${sm.days} days`} />
        <Kpi label="Typical payment" value={cedi(sm.medianPayment)} hint={`${num(sm.payments)} payments`} />
        <Kpi label="Fees paid" value={cedi0(sm.fees)} />
        <Kpi label="Biggest payment" value={sm.largest ? cedi0(sm.largest.amount) : '—'} hint={sm.largest ? `${sm.largest.party}, ${sm.largest.date}` : undefined} />
        <Kpi label="Balance now" value={cedi(sm.endBalance)} hint={`started at ${cedi(sm.startBalance)}`} />
      </div>

      <Card title="Money in and out by month" sub="Bars are totals; the line is what was left over (net)." className="wide">
        <ResponsiveContainer width="100%" height={300}>
          <ComposedChart data={months}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthShort} stroke="var(--muted)" fontSize={12} />
            <YAxis stroke="var(--muted)" fontSize={12} tickFormatter={(v) => num(v)} />
            <Tooltip {...tooltipStyle} formatter={(v) => cedi(Number(v))} />
            <Legend />
            <Bar dataKey="moneyIn" name="In" fill="#22c55e" radius={[3, 3, 0, 0]} />
            <Bar dataKey="moneyOut" name="Out" fill="#3b82f6" radius={[3, 3, 0, 0]} />
            <Line dataKey="net" name="Net" stroke="#f59e0b" strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </Card>

      <Card title="Where the money went" sub="Click a slice to see its transactions.">
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie data={pie} dataKey="total" nameKey="category" innerRadius={60} outerRadius={105} paddingAngle={1} onClick={(d) => d.payload.category !== 'Everything else' && goTo('Transactions', { categories: [d.payload.category] })}>
              {pie.map((c) => (
                <Cell key={c.category} fill={c.category === 'Everything else' ? '#94a3b8' : categoryColor(c.category)} cursor="pointer" />
              ))}
            </Pie>
            <Tooltip {...tooltipStyle} formatter={(v) => cedi(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
        <ul className="legend">
          {pie.map((c) => (
            <li key={c.category}>
              <i style={{ background: c.category === 'Everything else' ? '#94a3b8' : categoryColor(c.category) }} />
              {c.category}
              <span className="muted">{cedi0(c.total)}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Headlines" actions={<button className="link" onClick={() => goTo('Insights')}>All insights →</button>}>
        <ul className="insights">
          {ins.map((i) => (
            <li key={i.title} className={i.tone}>
              <b>{i.title}</b>
              <p className="muted small">{i.detail}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
