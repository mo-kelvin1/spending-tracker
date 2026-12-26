import { useState, type ReactNode } from 'react';

export function Card({ title, sub, children, actions, className = '' }: { title?: ReactNode; sub?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h2>{title}</h2>}
            {sub && <p className="muted small">{sub}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'good' | 'warn' }) {
  return (
    <div className={`kpi ${tone ?? ''}`}>
      <span className="muted small">{label}</span>
      <strong>{value}</strong>
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty muted">{children}</p>;
}

export type Col<T> = {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sort?: (row: T) => number | string;
  align?: 'left' | 'right';
};

/** A sortable table. Click a header to sort; click again to flip. */
export function Table<T>({ rows, cols, initialSort, limit, onRow, rowKey }: { rows: T[]; cols: Col<T>[]; initialSort?: string; limit?: number; onRow?: (r: T) => void; rowKey: (r: T, i: number) => string }) {
  const [sortKey, setSortKey] = useState(initialSort ?? '');
  const [asc, setAsc] = useState(false);
  const [shown, setShown] = useState(limit ?? Infinity);
  const col = cols.find((c) => c.key === sortKey);
  const sorted = col?.sort
    ? [...rows].sort((a, b) => {
        const x = col.sort!(a);
        const y = col.sort!(b);
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return asc ? c : -c;
      })
    : rows;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {cols.map((c) => (
              <th
                key={c.key}
                className={`${c.align === 'right' ? 'r' : ''} ${c.sort ? 'sortable' : ''}`}
                onClick={() => {
                  if (!c.sort) return;
                  if (sortKey === c.key) setAsc(!asc);
                  else {
                    setSortKey(c.key);
                    setAsc(false);
                  }
                }}
              >
                {c.label}
                {sortKey === c.key ? (asc ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.slice(0, shown).map((r, i) => (
            <tr key={rowKey(r, i)} onClick={onRow ? () => onRow(r) : undefined} className={onRow ? 'clickable' : ''}>
              {cols.map((c) => (
                <td key={c.key} className={c.align === 'right' ? 'r' : ''}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {sorted.length > shown && (
        <button className="link" onClick={() => setShown(shown + (limit ?? 50))}>
          Show more ({sorted.length - shown} left)
        </button>
      )}
    </div>
  );
}

export const tooltipStyle = {
  contentStyle: { background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 12 },
  labelStyle: { color: 'var(--fg)' },
  itemStyle: { color: 'var(--fg)' },
};
