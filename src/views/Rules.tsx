import { useMemo, useState } from 'react';
import type { Group, Rule, RuleField, Settings, Transaction } from '../types';
import { newId } from '../lib/ids';
import { Card, Empty } from '../components/ui';

interface Props {
  rules: Rule[];
  setRules: (r: Rule[]) => void;
  all: Transaction[];
  settings: Settings;
  setSettings: (s: Settings) => void;
}

const BLANK: Omit<Rule, 'id'> = { field: 'party', contains: '', category: '' };

export default function Rules({ rules, setRules, all, settings, setSettings }: Props) {
  const [draft, setDraft] = useState<Omit<Rule, 'id'>>(BLANK);
  const cats = useMemo(() => [...new Set(all.map((t) => t.category))].sort(), [all]);
  const matches = (r: Omit<Rule, 'id'>) => {
    const q = r.contains.trim().toLowerCase();
    if (!q) return 0;
    return all.filter((t) => {
      if (r.direction && t.direction !== r.direction) return false;
      const f = r.field === 'any' ? [t.party, t.note ?? '', t.type ?? '', t.category] : r.field === 'party' ? [t.party] : r.field === 'note' ? [t.note ?? ''] : [t.type ?? ''];
      return f.some((x) => x.toLowerCase().includes(q));
    }).length;
  };
  const move = (i: number, d: number) => {
    const r = [...rules];
    const [x] = r.splice(i, 1);
    r.splice(i + d, 0, x);
    setRules(r);
  };

  return (
    <div className="grid">
      <Card
        title="Category rules"
        sub="Rules re-label transactions, for example “anything sent to the chop bar owner is Food” or “my sister is Family”. Later rules win over earlier ones. Your imported data is never changed, so deleting a rule undoes it."
        className="wide"
      >
        <form
          className="rule-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.contains.trim() || !draft.category.trim()) return;
            setRules([...rules, { ...draft, id: newId(), contains: draft.contains.trim(), category: draft.category.trim() }]);
            setDraft(BLANK);
          }}
        >
          <span>When</span>
          <select value={draft.field} onChange={(e) => setDraft({ ...draft, field: e.target.value as RuleField })}>
            <option value="party">name</option>
            <option value="note">note / reference</option>
            <option value="type">statement type</option>
            <option value="any">anything</option>
          </select>
          <span>contains</span>
          <input value={draft.contains} placeholder="part of a name, e.g. Mensah" onChange={(e) => setDraft({ ...draft, contains: e.target.value })} />
          <select value={draft.direction ?? ''} onChange={(e) => setDraft({ ...draft, direction: (e.target.value || undefined) as Rule['direction'] })}>
            <option value="">in or out</option>
            <option value="out">money out only</option>
            <option value="in">money in only</option>
          </select>
          <span>→</span>
          <input list="rule-cats" value={draft.category} placeholder="Category, e.g. Food" onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
          <datalist id="rule-cats">
            {cats.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <select value={draft.group ?? ''} onChange={(e) => setDraft({ ...draft, group: (e.target.value || undefined) as Group | undefined })}>
            <option value="">keep its type</option>
            <option value="main">normal spending/income</option>
            <option value="own">own account (not counted)</option>
            <option value="loan">loan</option>
          </select>
          <button className="primary" type="submit">
            Add rule
          </button>
          {draft.contains && <span className="muted small">matches {matches(draft)} transactions</span>}
        </form>

        {rules.length ? (
          <ol className="rules">
            {rules.map((r, i) => (
              <li key={r.id}>
                <span>
                  {r.field === 'any' ? 'Anything' : r.field === 'party' ? 'Name' : r.field === 'note' ? 'Note' : 'Type'} contains <b>“{r.contains}”</b>
                  {r.direction && ` (money ${r.direction})`} → <b>{r.category}</b>
                  {r.group && <span className="tag">{r.group}</span>}
                  <span className="muted small"> · {matches(r)} transactions</span>
                </span>
                <span className="row">
                  <button className="link" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button className="link" disabled={i === rules.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                  <button className="link danger" onClick={() => setRules(rules.filter((x) => x.id !== r.id))}>
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <Empty>No rules yet. You can also add them with the “Tag” buttons on the People and Transactions tabs.</Empty>
        )}
      </Card>

      <Card title="Settings">
        <label className="field">
          Low-balance mark (GHS)
          <input type="number" min={0} step={1} value={settings.lowBalance} onChange={(e) => setSettings({ ...settings, lowBalance: Number(e.target.value) || 0 })} />
        </label>
      </Card>
    </div>
  );
}
