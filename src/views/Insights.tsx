import { useMemo } from 'react';
import type { ViewProps } from '../App';
import { anomalies, insights, passThrough, recurring, spikeDays } from '../lib/analysis';
import { cedi, cedi0 } from '../lib/format';
import { Card, Empty, Table } from '../components/ui';

export default function Insights({ txs, settings, goTo }: ViewProps) {
  const ins = useMemo(() => insights(txs, settings), [txs, settings]);
  const rec = useMemo(() => recurring(txs), [txs]);
  const pt = useMemo(() => passThrough(txs), [txs]);
  const an = useMemo(() => anomalies(txs, settings), [txs, settings]);
  const spikes = useMemo(() => spikeDays(txs, settings), [txs, settings]);

  return (
    <div className="grid">
      <Card title="What stands out" className="wide">
        {ins.length ? (
          <ul className="insights cols">
            {ins.map((i) => (
              <li key={i.title} className={i.tone}>
                <b>{i.title}</b>
                <p className="muted small">{i.detail}</p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Not enough data.</Empty>
        )}
      </Card>

      <Card title="Regular payments and income" sub="People or services you pay (or who pay you) on a steady rhythm or for a steady amount. “Next” is a projection." className="wide">
        {rec.length ? (
          <Table
            rows={rec}
            rowKey={(r) => r.direction + r.party}
            initialSort="total"
            limit={15}
            onRow={(r) => goTo('Transactions', { search: r.party })}
            cols={[
              { key: 'party', label: 'Who', render: (r) => r.party, sort: (r) => r.party },
              { key: 'dir', label: '', render: (r) => <span className={`tag ${r.direction}`}>{r.direction === 'in' ? 'income' : 'payment'}</span> },
              { key: 'count', label: 'Times', render: (r) => r.count, sort: (r) => r.count, align: 'right' },
              { key: 'typical', label: 'Usually', render: (r) => cedi(r.typical), sort: (r) => r.typical, align: 'right' },
              { key: 'every', label: 'Every', render: (r) => `${r.everyDays.toFixed(0)} days`, sort: (r) => r.everyDays, align: 'right' },
              { key: 'reg', label: 'Regularity', render: (r) => <Meter v={r.regularity} />, sort: (r) => r.regularity },
              { key: 'total', label: 'Total', render: (r) => cedi0(r.total), sort: (r) => r.total, align: 'right' },
              { key: 'next', label: 'Next', render: (r) => r.next, sort: (r) => r.next },
            ]}
          />
        ) : (
          <Empty>No regular patterns yet.</Empty>
        )}
      </Card>

      <Card title="Money passing through you" sub="Money that arrives and is mostly sent on within 6 hours. It's worth separating from your own spending.">
        {pt.length ? (
          <Table
            rows={pt}
            rowKey={(r) => r.from + r.to}
            cols={[
              { key: 'from', label: 'From', render: (r) => r.from },
              { key: 'to', label: 'Sent on to', render: (r) => r.to },
              { key: 'times', label: 'Times', render: (r) => r.times, align: 'right', sort: (r) => r.times },
              { key: 'fw', label: 'Forwarded', render: (r) => cedi0(r.forwarded), align: 'right', sort: (r) => r.forwarded },
              { key: 'lag', label: 'After', render: (r) => (r.avgLagMin < 60 ? `${r.avgLagMin.toFixed(0)} min` : `${(r.avgLagMin / 60).toFixed(1)} h`), align: 'right' },
            ]}
          />
        ) : (
          <Empty>None found.</Empty>
        )}
      </Card>

      <Card title="Unusually large payments" sub="At least 5× the usual payment in the same category, and GHS 100 or more.">
        {an.length ? (
          <Table
            rows={an}
            rowKey={(r) => r.tx.id}
            limit={10}
            cols={[
              { key: 'date', label: 'Date', render: (r) => r.tx.date, sort: (r) => r.tx.date },
              { key: 'party', label: 'To', render: (r) => r.tx.party },
              { key: 'amt', label: 'Amount', render: (r) => cedi(r.tx.amount), sort: (r) => r.tx.amount, align: 'right' },
              { key: 'why', label: 'Why', render: (r) => <span className="muted small">{r.reason}</span> },
            ]}
          />
        ) : (
          <Empty>Nothing unusual.</Empty>
        )}
      </Card>

      <Card title="Heaviest spending days" sub="Days far above your daily average. Click one to see it.">
        {spikes.length ? (
          <Table
            rows={spikes}
            rowKey={(r) => r.date}
            limit={10}
            onRow={(r) => goTo('Transactions', { from: r.date, to: r.date })}
            cols={[
              { key: 'date', label: 'Date', render: (r) => r.date, sort: (r) => r.date },
              { key: 'n', label: 'Payments', render: (r) => r.count, align: 'right' },
              { key: 't', label: 'Spent', render: (r) => cedi(r.total), sort: (r) => r.total, align: 'right' },
            ]}
          />
        ) : (
          <Empty>No spikes.</Empty>
        )}
      </Card>
    </div>
  );
}

function Meter({ v }: { v: number }) {
  return (
    <span className="meter" title={`${(v * 100).toFixed(0)}%`}>
      <span style={{ width: `${v * 100}%` }} />
    </span>
  );
}
