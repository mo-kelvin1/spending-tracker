import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ViewProps } from '../App';
import { byDayOfMonth, byHour, byWeekday, heatmap, microSpend } from '../lib/analysis';
import { cedi, cedi0, num, pct, WEEKDAYS } from '../lib/format';
import { Card, Kpi, Table, tooltipStyle } from '../components/ui';

export default function Patterns({ txs, settings }: ViewProps) {
  const [metric, setMetric] = useState<'total' | 'count'>('total');
  const hm = useMemo(() => heatmap(txs, settings), [txs, settings]);
  const wd = useMemo(() => byWeekday(txs, settings).map((d) => ({ ...d, label: WEEKDAYS[d.day] })), [txs, settings]);
  const hr = useMemo(() => byHour(txs, settings), [txs, settings]);
  const dom = useMemo(() => byDayOfMonth(txs, settings), [txs, settings]);
  const micro = useMemo(() => microSpend(txs, settings), [txs, settings]);
  const grid = hm[metric];
  const max = Math.max(1, ...grid.flat());

  return (
    <div className="grid">
      <Card
        title="When you spend"
        sub="Day of the week against hour of the day. Darker means more."
        className="wide"
        actions={
          <div className="seg">
            <button className={metric === 'total' ? 'active' : ''} onClick={() => setMetric('total')}>
              Amount
            </button>
            <button className={metric === 'count' ? 'active' : ''} onClick={() => setMetric('count')}>
              Number
            </button>
          </div>
        }
      >
        <div className="heatmap">
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="hm-h">
              {h % 3 === 0 ? h : ''}
            </span>
          ))}
          {grid.map((row, d) => (
            <Row key={d} label={WEEKDAYS[d]} row={row} max={max} metric={metric} count={hm.count[d]} total={hm.total[d]} />
          ))}
        </div>
      </Card>

      <Card title="By day of the week">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={wd}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="label" stroke="var(--muted)" fontSize={12} />
            <YAxis stroke="var(--muted)" fontSize={11} tickFormatter={(v) => num(v)} />
            <Tooltip {...tooltipStyle} formatter={(v, n) => (n === 'Payments' ? v : cedi(Number(v)))} />
            <Bar dataKey={metric} name={metric === 'total' ? 'Spent' : 'Payments'} fill="#3b82f6" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card title="By hour of the day">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={hr}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="hour" stroke="var(--muted)" fontSize={11} />
            <YAxis stroke="var(--muted)" fontSize={11} tickFormatter={(v) => num(v)} />
            <Tooltip {...tooltipStyle} labelFormatter={(h) => `${h}:00–${h}:59`} formatter={(v, n) => (n === 'Payments' ? v : cedi(Number(v)))} />
            <Bar dataKey={metric} name={metric === 'total' ? 'Spent' : 'Payments'} fill="#6366f1" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card title="By day of the month" sub="Shows whether spending bunches up after money comes in." className="wide">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={dom}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="day" stroke="var(--muted)" fontSize={11} />
            <YAxis stroke="var(--muted)" fontSize={11} tickFormatter={(v) => num(v)} />
            <Tooltip {...tooltipStyle} labelFormatter={(d) => `Day ${d}`} formatter={(v, n) => (n === 'Payments' ? v : cedi(Number(v)))} />
            <Bar dataKey={metric} name={metric === 'total' ? 'Spent' : 'Payments'} fill="#14b8a6" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <h2 className="section wide">Small payments</h2>
      <div className="kpis wide">
        <Kpi label="Payments under GHS 5" value={num(micro.count)} hint={`${pct(micro.share)} of all payments`} />
        <Kpi label="They add up to" value={cedi0(micro.total)} />
      </div>
      <Card title="Small payments by category" className="wide">
        <Table
          rows={micro.byCat}
          rowKey={(r) => r.category}
          cols={[
            { key: 'c', label: 'Category', render: (r) => r.category },
            { key: 'n', label: 'Times', render: (r) => r.count, align: 'right', sort: (r) => r.count },
            { key: 't', label: 'Total', render: (r) => cedi(r.total), align: 'right', sort: (r) => r.total },
            { key: 'a', label: 'Average', render: (r) => cedi(r.average), align: 'right' },
          ]}
        />
      </Card>
    </div>
  );
}

function Row({ label, row, max, metric, count, total }: { label: string; row: number[]; max: number; metric: string; count: number[]; total: number[] }) {
  return (
    <>
      <span className="hm-d">{label}</span>
      {row.map((v, h) => (
        <span
          key={h}
          className="hm-c"
          style={{ background: v ? `rgba(59,130,246,${0.12 + 0.88 * Math.sqrt(v / max)})` : undefined }}
          title={`${label} ${h}:00 · ${count[h]} payments · ${cedi(total[h])}`}
          data-metric={metric}
        />
      ))}
    </>
  );
}
