import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ViewProps } from '../App';
import { parties, type PartyRow } from '../lib/analysis';
import { cedi0, num } from '../lib/format';
import { newId } from '../lib/ids';
import { Card, Empty, Table, tooltipStyle } from '../components/ui';
import type { Group } from '../types';

export default function People({ txs, all, goTo, addRule }: ViewProps) {
  const [q, setQ] = useState('');
  const [generic, setGeneric] = useState(false);
  const [tagging, setTagging] = useState<PartyRow | null>(null);
  const rows = useMemo(() => parties(txs, generic), [txs, generic]);
  const shown = rows.filter((r) => r.party.toLowerCase().includes(q.toLowerCase()));
  const topSent = [...rows].sort((a, b) => b.sent - a.sent).slice(0, 12);
  const topRecv = [...rows].sort((a, b) => b.received - a.received).slice(0, 12);
  const knownCats = useMemo(() => [...new Set(all.map((t) => t.category))].sort(), [all]);
  if (!rows.length) return <Empty>No people or shops in this range.</Empty>;

  return (
    <div className="grid">
      <Card title="Who you pay most">
        <ResponsiveContainer width="100%" height={340}>
          <BarChart data={topSent} layout="vertical" margin={{ left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" horizontal={false} />
            <XAxis type="number" stroke="var(--muted)" fontSize={11} tickFormatter={(v) => num(v)} />
            <YAxis type="category" dataKey="party" width={150} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => cedi0(Number(v))} />
            <Bar dataKey="sent" name="Sent" fill="#3b82f6" radius={[0, 3, 3, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card title="Who pays you most">
        <ResponsiveContainer width="100%" height={340}>
          <BarChart data={topRecv} layout="vertical" margin={{ left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" horizontal={false} />
            <XAxis type="number" stroke="var(--muted)" fontSize={11} tickFormatter={(v) => num(v)} />
            <YAxis type="category" dataKey="party" width={150} stroke="var(--muted)" fontSize={11} />
            <Tooltip {...tooltipStyle} formatter={(v) => cedi0(Number(v))} />
            <Bar dataKey="received" name="Received" fill="#22c55e" radius={[0, 3, 3, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card
        title="Everyone you deal with"
        sub="Net is what they sent you minus what you sent them. Use “Tag” to give a person a real category, like Food or Rent, so it's split out of “Sent to people & shops”."
        className="wide"
        actions={
          <div className="row">
            <label className="check small">
              <input type="checkbox" checked={generic} onChange={(e) => setGeneric(e.target.checked)} /> Include airtime, bills, cash-out…
            </label>
            <input placeholder="Search name…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        }
      >
        {tagging && <TagForm party={tagging} cats={knownCats} onCancel={() => setTagging(null)} onSave={(r) => (addRule(r), setTagging(null))} />}
        <Table
          rows={shown}
          rowKey={(r) => r.party}
          initialSort="sent"
          limit={40}
          cols={[
            { key: 'party', label: 'Name', render: (r) => r.party, sort: (r) => r.party },
            { key: 'sent', label: 'You sent', render: (r) => (r.sent ? cedi0(r.sent) : ''), sort: (r) => r.sent, align: 'right' },
            { key: 'co', label: '×', render: (r) => r.countOut || '', sort: (r) => r.countOut, align: 'right' },
            { key: 'received', label: 'You received', render: (r) => (r.received ? cedi0(r.received) : ''), sort: (r) => r.received, align: 'right' },
            { key: 'ci', label: '×', render: (r) => r.countIn || '', sort: (r) => r.countIn, align: 'right' },
            { key: 'net', label: 'Net', render: (r) => <span className={r.net >= 0 ? 'up' : 'down'}>{cedi0(r.net)}</span>, sort: (r) => r.net, align: 'right' },
            { key: 'gap', label: 'Pay every', render: (r) => (r.avgGapDays ? `${r.avgGapDays.toFixed(1)} d` : ''), sort: (r) => r.avgGapDays ?? 1e9, align: 'right' },
            { key: 'span', label: 'First – last', render: (r) => <span className="muted small">{r.first} – {r.last}</span>, sort: (r) => r.last },
            {
              key: 'act',
              label: '',
              render: (r) => (
                <span className="row">
                  <button className="link" onClick={() => goTo('Transactions', { search: r.party })}>
                    View
                  </button>
                  <button className="link" onClick={() => setTagging(r)}>
                    Tag
                  </button>
                </span>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}

export function TagForm({ party, cats, onSave, onCancel }: { party: { party: string }; cats: string[]; onSave: (r: import('../types').Rule) => void; onCancel: () => void }) {
  const [category, setCategory] = useState('');
  const [group, setGroup] = useState<Group | ''>('');
  return (
    <form
      className="tagform"
      onSubmit={(e) => {
        e.preventDefault();
        if (!category.trim()) return;
        onSave({ id: newId(), field: 'party', contains: party.party, category: category.trim(), group: group || undefined });
      }}
    >
      <span>
        Put everything with <b>{party.party}</b> under
      </span>
      <input list="cats" autoFocus placeholder="e.g. Food, Rent, Transport, Family" value={category} onChange={(e) => setCategory(e.target.value)} />
      <datalist id="cats">
        {cats.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <select value={group} onChange={(e) => setGroup(e.target.value as Group | '')}>
        <option value="">counted as normal spending/income</option>
        <option value="own">my own account (don't count)</option>
        <option value="loan">a loan</option>
      </select>
      <button type="submit" className="primary">
        Save rule
      </button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </form>
  );
}
