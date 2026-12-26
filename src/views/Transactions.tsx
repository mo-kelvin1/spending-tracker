import { useMemo, useState } from 'react';
import type { ViewProps } from '../App';
import { categoryColor } from '../lib/categorize';
import { transactionsToCsv } from '../lib/csv';
import { cedi } from '../lib/format';
import { downloadText } from '../lib/store';
import { Card, Kpi, Table } from '../components/ui';
import { TagForm } from './People';
import type { Transaction } from '../types';

export default function Transactions({ txs, all, filters, setFilters, addRule }: ViewProps) {
  const [dir, setDir] = useState<'' | 'in' | 'out'>('');
  const [tagging, setTagging] = useState<Transaction | null>(null);
  const cats = useMemo(() => [...new Set(all.map((t) => t.category))].sort(), [all]);
  const rows = useMemo(() => [...txs].filter((t) => !dir || t.direction === dir).reverse(), [txs, dir]);
  const totIn = rows.filter((t) => t.direction === 'in').reduce((a, t) => a + t.amount, 0);
  const totOut = rows.filter((t) => t.direction === 'out').reduce((a, t) => a + t.amount, 0);
  const fees = rows.reduce((a, t) => a + t.fee, 0);

  return (
    <div className="grid">
      <div className="kpis wide">
        <Kpi label="Rows" value={rows.length.toLocaleString()} />
        <Kpi label="In" value={cedi(totIn)} />
        <Kpi label="Out" value={cedi(totOut)} />
        <Kpi label="Fees" value={cedi(fees)} />
      </div>
      <Card
        title="Transactions"
        sub="Newest first. These totals include loans and own-account moves. Click Tag to give a name a category."
        className="wide"
        actions={
          <div className="row wrap">
            <input placeholder="Search name, category, note…" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} />
            <select value={filters.categories[0] ?? ''} onChange={(e) => setFilters({ ...filters, categories: e.target.value ? [e.target.value] : [] })}>
              <option value="">All categories</option>
              {cats.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select value={dir} onChange={(e) => setDir(e.target.value as '' | 'in' | 'out')}>
              <option value="">In and out</option>
              <option value="in">Money in</option>
              <option value="out">Money out</option>
            </select>
            <button onClick={() => downloadText('momo-transactions.csv', transactionsToCsv(rows))}>Export CSV</button>
          </div>
        }
      >
        {tagging && <TagForm party={tagging} cats={cats} onCancel={() => setTagging(null)} onSave={(r) => (addRule(r), setTagging(null))} />}
        <Table
          rows={rows}
          rowKey={(t) => t.id}
          limit={100}
          cols={[
            { key: 'd', label: 'Date', render: (t) => `${t.date} ${t.time}`, sort: (t) => t.date + t.time },
            {
              key: 'c',
              label: 'Category',
              render: (t) => (
                <span className="cat">
                  <i style={{ background: categoryColor(t.category) }} />
                  {t.category}
                  {t.group !== 'main' && <span className="tag">{t.group}</span>}
                </span>
              ),
              sort: (t) => t.category,
            },
            { key: 'p', label: 'Who', render: (t) => t.party, sort: (t) => t.party },
            {
              key: 'a',
              label: 'Amount',
              render: (t) => <span className={t.direction === 'in' ? 'up' : ''}>{t.direction === 'in' ? '+' : '−'}{cedi(t.amount)}</span>,
              sort: (t) => (t.direction === 'in' ? t.amount : -t.amount),
              align: 'right',
            },
            { key: 'f', label: 'Fee', render: (t) => (t.fee ? cedi(t.fee) : ''), sort: (t) => t.fee, align: 'right' },
            { key: 'b', label: 'Balance after', render: (t) => cedi(t.balanceAfter), align: 'right' },
            {
              key: 'x',
              label: '',
              render: (t) => (
                <button className="link" onClick={() => setTagging(t)}>
                  Tag
                </button>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
