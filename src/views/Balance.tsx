import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ViewProps } from '../App';
import { balanceSeries, balanceStats, monthly } from '../lib/analysis';
import { cedi, monthLabel, num, pct } from '../lib/format';
import { Card, Empty, Kpi, Table, tooltipStyle } from '../components/ui';

export default function Balance({ txs, settings }: ViewProps) {
  const series = useMemo(() => balanceSeries(txs), [txs]);
  const stats = useMemo(() => balanceStats(series, settings.lowBalance), [series, settings.lowBalance]);
  const months = useMemo(() => monthly(txs, settings), [txs, settings]);
  if (!stats) return <Empty>No data.</Empty>;

  return (
    <div className="grid">
      <div className="kpis wide">
        <Kpi label="Average daily balance" value={cedi(stats.average)} />
        <Kpi label="Typical daily balance" value={cedi(stats.median)} hint="median" />
        <Kpi label={`Days under GHS ${settings.lowBalance}`} value={num(stats.lowDays)} hint={`${pct(stats.lowShare)} of days`} tone={stats.lowShare > 0.3 ? 'warn' : undefined} />
        <Kpi label="Longest low stretch" value={`${stats.longestLowStreak} days`} />
        <Kpi label="Highest" value={cedi(stats.peak.balance)} hint={stats.peak.date} />
      </div>
      <Card title="Balance at the end of each day" sub={`The dashed line is your low-balance mark (GHS ${settings.lowBalance}, change it under Rules).`} className="wide">
        <ResponsiveContainer width="100%" height={320}>
          <AreaChart data={series}>
            <defs>
              <linearGradient id="bal" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#3b82f6" stopOpacity={0.5} />
                <stop offset="1" stopColor="#3b82f6" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="date" stroke="var(--muted)" fontSize={11} minTickGap={40} />
            <YAxis stroke="var(--muted)" fontSize={11} tickFormatter={(v) => num(v)} />
            <Tooltip {...tooltipStyle} formatter={(v) => cedi(Number(v))} />
            <ReferenceLine y={settings.lowBalance} stroke="#ef4444" strokeDasharray="4 4" />
            <Area type="stepAfter" dataKey="balance" name="Balance" stroke="#3b82f6" fill="url(#bal)" />
          </AreaChart>
        </ResponsiveContainer>
      </Card>
      <Card title="Month by month" className="wide">
        <Table
          rows={months}
          rowKey={(r) => r.month}
          cols={[
            { key: 'm', label: 'Month', render: (r) => monthLabel(r.month), sort: (r) => r.month },
            { key: 'in', label: 'In', render: (r) => cedi(r.moneyIn), align: 'right', sort: (r) => r.moneyIn },
            { key: 'out', label: 'Out', render: (r) => cedi(r.moneyOut), align: 'right', sort: (r) => r.moneyOut },
            { key: 'net', label: 'Net', render: (r) => <span className={r.net >= 0 ? 'up' : 'down'}>{cedi(r.net)}</span>, align: 'right', sort: (r) => r.net },
            { key: 'p', label: 'Payments', render: (r) => r.payments, align: 'right', sort: (r) => r.payments },
            { key: 'avg', label: 'Avg payment', render: (r) => cedi(r.avgPayment), align: 'right' },
            { key: 'f', label: 'Fees', render: (r) => cedi(r.fees), align: 'right' },
            { key: 'li', label: 'Loans in', render: (r) => (r.loanIn ? cedi(r.loanIn) : ''), align: 'right' },
            { key: 'lo', label: 'Loans repaid', render: (r) => (r.loanOut ? cedi(r.loanOut) : ''), align: 'right' },
            { key: 'own', label: 'To own accts', render: (r) => (r.toOwn ? cedi(r.toOwn) : ''), align: 'right' },
            { key: 'c', label: 'End balance', render: (r) => cedi(r.closing), align: 'right' },
          ]}
        />
      </Card>
    </div>
  );
}
