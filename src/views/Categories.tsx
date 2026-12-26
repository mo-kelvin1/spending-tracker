import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ViewProps } from '../App';
import { categories, categoryByMonth, categoryTrend } from '../lib/analysis';
import { categoryColor } from '../lib/categorize';
import { cedi, cedi0, monthShort, num, pct } from '../lib/format';
import { Card, Empty, Table, tooltipStyle } from '../components/ui';

export default function Categories({ txs, settings, goTo }: ViewProps) {
  const [dir, setDir] = useState<'out' | 'in'>('out');
  const cats = useMemo(() => categories(txs, settings, dir), [txs, settings, dir]);
  const stacked = useMemo(() => categoryByMonth(txs, settings), [txs, settings]);
  const trend = useMemo(() => categoryTrend(txs, settings), [txs, settings]);
  if (!cats.length && dir === 'out') return <Empty>No spending in this range.</Empty>;

  return (
    <div className="grid">
      <Card
        title={dir === 'out' ? 'Spending by category' : 'Income by category'}
        sub="Before fees. Click a row to see its transactions. To split “Sent to people & shops” into real categories (food, transport, rent…), add rules from the Transactions or People tab."
        className="wide"
        actions={
          <div className="seg">
            <button className={dir === 'out' ? 'active' : ''} onClick={() => setDir('out')}>
              Out
            </button>
            <button className={dir === 'in' ? 'active' : ''} onClick={() => setDir('in')}>
              In
            </button>
          </div>
        }
      >
        <Table
          rows={cats}
          rowKey={(r) => r.category}
          initialSort="total"
          onRow={(r) => goTo('Transactions', { categories: [r.category] })}
          cols={[
            {
              key: 'category',
              label: 'Category',
              render: (r) => (
                <span className="cat">
                  <i style={{ background: categoryColor(r.category) }} />
                  {r.category}
                </span>
              ),
              sort: (r) => r.category,
            },
            { key: 'total', label: 'Total', render: (r) => cedi0(r.total), sort: (r) => r.total, align: 'right' },
            {
              key: 'share',
              label: 'Share',
              render: (r) => (
                <span className="bar-cell">
                  <span style={{ width: `${r.share * 100}%`, background: categoryColor(r.category) }} />
                  {pct(r.share)}
                </span>
              ),
              sort: (r) => r.share,
            },
            { key: 'pm', label: 'Per month', render: (r) => cedi0(r.perMonth), sort: (r) => r.perMonth, align: 'right' },
            { key: 'count', label: 'Times', render: (r) => num(r.count), sort: (r) => r.count, align: 'right' },
            { key: 'avg', label: 'Average', render: (r) => cedi(r.average), sort: (r) => r.average, align: 'right' },
            { key: 'med', label: 'Typical', render: (r) => cedi(r.median), sort: (r) => r.median, align: 'right' },
            { key: 'max', label: 'Largest', render: (r) => cedi(r.max), sort: (r) => r.max, align: 'right' },
          ]}
        />
      </Card>

      <Card title="Spending mix by month" className="wide">
        <ResponsiveContainer width="100%" height={340}>
          <BarChart data={stacked.rows}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthShort} stroke="var(--muted)" fontSize={12} />
            <YAxis stroke="var(--muted)" fontSize={12} tickFormatter={(v) => num(v)} />
            <Tooltip {...tooltipStyle} formatter={(v) => cedi(Number(v))} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {stacked.cats.map((c) => (
              <Bar key={c} dataKey={c} stackId="a" fill={categoryColor(c)} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card title="What's changing" sub="Average per month in the latest months compared with the same number of months before." className="wide">
        {trend.length ? (
          <Table
            rows={trend}
            rowKey={(r) => r.category}
            cols={[
              { key: 'c', label: 'Category', render: (r) => r.category },
              { key: 'b', label: 'Before', render: (r) => cedi0(r.before), align: 'right', sort: (r) => r.before },
              { key: 'a', label: 'Lately', render: (r) => cedi0(r.after), align: 'right', sort: (r) => r.after },
              {
                key: 'ch',
                label: 'Change',
                align: 'right',
                sort: (r) => r.after - r.before,
                render: (r) => (
                  <span className={r.after > r.before ? 'up' : 'down'}>
                    {r.after > r.before ? '▲' : '▼'} {cedi0(Math.abs(r.after - r.before))}
                    {Number.isFinite(r.change) && ` (${r.change > 0 ? '+' : ''}${(r.change * 100).toFixed(0)}%)`}
                  </span>
                ),
              },
            ]}
          />
        ) : (
          <Empty>Need at least two months.</Empty>
        )}
      </Card>
    </div>
  );
}
