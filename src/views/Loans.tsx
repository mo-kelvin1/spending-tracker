import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ViewProps } from '../App';
import { feeAnalysis, hiddenCharges, loans } from '../lib/analysis';
import { cedi, cedi0, monthShort, num, pct } from '../lib/format';
import { Card, Empty, Kpi, Table, tooltipStyle } from '../components/ui';

export default function Loans({ txs }: ViewProps) {
  const l = useMemo(() => loans(txs), [txs]);
  const f = useMemo(() => feeAnalysis(txs), [txs]);
  const h = useMemo(() => hiddenCharges(txs), [txs]);

  return (
    <div className="grid">
      <h2 className="section wide">QwikLoan</h2>
      {l ? (
        <>
          <div className="kpis wide">
            <Kpi label="Loans taken" value={l.cycles.length} hint={`${l.rollovers} paid off just to borrow again`} tone={l.rollovers > 2 ? 'warn' : undefined} />
            <Kpi label="Borrowed" value={cedi0(l.borrowed)} />
            <Kpi label="Repaid" value={cedi0(l.repaid)} />
            <Kpi label="Cost of borrowing" value={cedi0(l.cost)} hint={`${pct(l.costPct)} per loan`} tone="warn" />
            <Kpi label="Repaid after" value={`${l.avgDays.toFixed(0)} days`} hint="on average" />
            <Kpi label="Yearly rate" value={pct(l.annualisedRate)} hint="if borrowed all year" tone="warn" />
            <Kpi label="Loan size growth" value={`${l.growth.toFixed(1)}×`} hint="first loan → latest" tone={l.growth > 1.5 ? 'warn' : undefined} />
            <Kpi label="Still owed" value={cedi0(l.outstanding)} hint="on the latest loan" />
          </div>
          <Card title="Each loan" sub="Bars are what you borrowed and repaid; the line is the cost as a share of the loan." className="wide">
            <ResponsiveContainer width="100%" height={280}>
              <ComposedChart data={l.cycles}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="date" stroke="var(--muted)" fontSize={11} />
                <YAxis yAxisId="a" stroke="var(--muted)" fontSize={11} tickFormatter={(v) => num(v)} />
                <YAxis yAxisId="p" orientation="right" stroke="var(--muted)" fontSize={11} tickFormatter={(v) => pct(v)} />
                <Tooltip {...tooltipStyle} formatter={(v, n) => (n === 'Cost %' ? pct(Number(v)) : cedi(Number(v)))} />
                <Legend />
                <Bar yAxisId="a" dataKey="amount" name="Borrowed" fill="#f97316" />
                <Bar yAxisId="a" dataKey="repaid" name="Repaid" fill="#dc2626" />
                <Line yAxisId="p" dataKey="costPct" name="Cost %" stroke="#a855f7" strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
            <Table
              rows={l.cycles}
              rowKey={(r) => r.date + r.amount}
              cols={[
                { key: 'd', label: 'Taken', render: (r) => r.date, sort: (r) => r.date },
                { key: 'a', label: 'Borrowed', render: (r) => cedi(r.amount), align: 'right', sort: (r) => r.amount },
                { key: 'r', label: 'Repaid', render: (r) => cedi(r.repaid), align: 'right' },
                { key: 'c', label: 'Cost', render: (r) => (r.open ? '' : `${cedi(r.cost)} (${pct(r.costPct)})`), align: 'right', sort: (r) => r.cost },
                { key: 'on', label: 'Cleared', render: (r) => (r.open ? <span className="tag out">open</span> : `${r.repaidOn} · ${r.days} d`) },
                { key: 'ro', label: '', render: (r) => (r.rollover ? <span className="tag warn" title="The previous loan was repaid less than an hour before this one">rollover</span> : '') },
              ]}
            />
            {l.olderRepaid > 0 && <p className="muted small">{cedi(l.olderRepaid)} repaid before the first loan shown belongs to an older loan and isn't counted.</p>}
          </Card>
        </>
      ) : (
        <Empty>No loans found.</Empty>
      )}

      <h2 className="section wide">Fees</h2>
      <div className="kpis wide">
        <Kpi label="Total fees" value={cedi(f.total)} hint={`on ${f.count} transactions`} />
        {f.byCat.slice(0, 3).map((c) => (
          <Kpi key={c.category} label={c.category} value={cedi(c.fees)} hint={`${c.count} charged · ${pct(c.sent ? c.fees / c.sent : 0)} of amount`} />
        ))}
      </div>
      <Card title="Fees by payment size" sub="How often each size of payment gets charged, and what fraction of the amount the fee is.">
        <Table
          rows={f.bands}
          rowKey={(r) => r.band}
          cols={[
            { key: 'b', label: 'Amount (GHS)', render: (r) => r.band },
            { key: 'n', label: 'Payments', render: (r) => r.count, align: 'right' },
            { key: 'c', label: 'Charged', render: (r) => `${r.charged} (${pct(r.count ? r.charged / r.count : 0)})`, align: 'right' },
            { key: 'f', label: 'Fees', render: (r) => cedi(r.fees), align: 'right' },
            { key: 'r', label: 'Rate', render: (r) => pct(r.rate), align: 'right' },
          ]}
        />
      </Card>
      <Card title="Fees by category">
        <Table
          rows={f.byCat}
          rowKey={(r) => r.category}
          cols={[
            { key: 'c', label: 'Category', render: (r) => r.category },
            { key: 'n', label: 'Charged', render: (r) => r.count, align: 'right' },
            { key: 'f', label: 'Fees', render: (r) => cedi(r.fees), align: 'right', sort: (r) => r.fees },
          ]}
        />
      </Card>

      <h2 className="section wide">Charges the statement doesn't list</h2>
      <div className="kpis wide">
        <Kpi label="Taken between transactions" value={cedi(h.deducted)} tone={h.deducted > 0 ? 'warn' : undefined} hint={`${h.gaps.filter((g) => g.amount > 0).length} times`} />
        <Kpi label="Added between transactions" value={cedi(h.credited)} />
        <Kpi label="Paid with overdraft" value={cedi0(h.overdraftTotal)} hint={`borrowed on ${h.overdraftFunded.length} payments bigger than the balance`} />
      </div>
      <Card title="Unlisted deductions by month" sub="Each transaction's opening balance should equal the previous one's closing balance. When it's lower, money went somewhere the statement doesn't show, usually overdraft (XtraBalance / MoMoBoost) repayment and interest.">
        {h.byMonth.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={h.byMonth}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
              <XAxis dataKey="month" tickFormatter={monthShort} stroke="var(--muted)" fontSize={11} />
              <YAxis stroke="var(--muted)" fontSize={11} />
              <Tooltip {...tooltipStyle} formatter={(v) => cedi(Number(v))} />
              <Bar dataKey="deducted" name="Unlisted" fill="#ef4444" />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <Empty>Balances line up everywhere.</Empty>
        )}
      </Card>
      <Card title="Every gap">
        <Table
          rows={h.gaps}
          rowKey={(r, i) => r.date + r.time + i}
          limit={12}
          cols={[
            { key: 'd', label: 'When', render: (r) => `${r.date} ${r.time}`, sort: (r) => r.date + r.time },
            { key: 'a', label: 'Amount', render: (r) => <span className={r.amount > 0 ? 'down' : 'up'}>{r.amount > 0 ? '−' : '+'}{cedi(Math.abs(r.amount))}</span>, align: 'right', sort: (r) => r.amount },
            { key: 'p', label: 'Right after', render: (r) => <span className="muted small">{r.after}</span> },
          ]}
        />
      </Card>
    </div>
  );
}
