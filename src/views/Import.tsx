import { useState } from 'react';
import type { Transaction } from '../types';
import { transactionsFromCsv, transactionsToCsv } from '../lib/csv';
import type { Line } from '../lib/pdf';
import { downloadText, mergeTransactions } from '../lib/store';
import { Card } from '../components/ui';

interface Props {
  raw: Transaction[];
  setRaw: (t: Transaction[]) => void;
  onDone: () => void;
}

interface LogEntry {
  file: string;
  ok: boolean;
  message: string;
  skipped?: string[];
  lines?: Line[];
}

export default function Import({ raw, setRaw, onDone }: Props) {
  const [log, setLog] = useState<LogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [drag, setDrag] = useState(false);

  async function handle(files: FileList | File[]) {
    setBusy(true);
    let current = raw;
    const entries: LogEntry[] = [];
    for (const file of Array.from(files)) {
      try {
        if (file.name.toLowerCase().endsWith('.csv')) {
          const rows = transactionsFromCsv(await file.text(), file.name);
          const { merged, added } = mergeTransactions(current, rows);
          current = merged;
          entries.push({ file: file.name, ok: true, message: `${rows.length} rows read, ${added} new` });
        } else if (file.name.toLowerCase().endsWith('.pdf')) {
          const { importPdf } = await import('../lib/pdf');
          const res = await importPdf(file, password || undefined);
          if (!res.headerFound) {
            entries.push({ file: file.name, ok: false, message: "Couldn't find the transaction table's header row in this PDF. The text it found is below.", lines: res.lines });
            continue;
          }
          const { merged, added } = mergeTransactions(current, res.transactions);
          current = merged;
          entries.push({
            file: file.name,
            ok: true,
            message: `${res.transactions.length} transactions read, ${added} new${res.owner ? ` · account holder looks like ${res.owner}` : ''}`,
            skipped: res.skipped,
            lines: res.lines,
          });
        } else entries.push({ file: file.name, ok: false, message: 'Only .pdf and .csv files are supported.' });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        entries.push({ file: file.name, ok: false, message: /password/i.test(msg) ? 'This PDF is password-protected. Enter the password above and try again.' : msg });
      }
    }
    setRaw(current);
    setLog((l) => [...entries, ...l]);
    setBusy(false);
  }

  return (
    <div className="grid">
      <Card title="Import statements" sub="Drop MTN MoMo statement PDFs, or a CSV exported from this app or the earlier MoMo dashboard. You can import several files at once; overlapping statements won't create duplicates." className="wide">
        <label
          className={`drop ${drag ? 'over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            handle(e.dataTransfer.files);
          }}
        >
          <input type="file" accept=".pdf,.csv" multiple hidden onChange={(e) => e.target.files && handle(e.target.files)} />
          <strong>{busy ? 'Reading…' : 'Drop files here or click to choose'}</strong>
          <span className="muted small">PDF or CSV. Files are read in this browser and never uploaded.</span>
        </label>
        <label className="field">
          PDF password (if your statement has one)
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
        </label>

        {log.map((e, i) => (
          <div key={i} className={`log ${e.ok ? 'ok' : 'bad'}`}>
            <b>{e.file}</b>: {e.message}
            {!!e.skipped?.length && (
              <details>
                <summary>{e.skipped.length} lines weren't transactions (headers, totals, footers)</summary>
                <pre>{e.skipped.join('\n')}</pre>
              </details>
            )}
            {e.lines && (
              <details open={!e.ok}>
                <summary>Raw text from the PDF (for fixing the importer)</summary>
                <pre>{e.lines.slice(0, 120).map((l) => `p${l.page} y${l.y.toFixed(0)} | ${l.items.map((it) => `[${it.x.toFixed(0)}] ${it.str}`).join('  ')}`).join('\n')}</pre>
              </details>
            )}
          </div>
        ))}
        {raw.length > 0 && (
          <button className="primary" onClick={onDone}>
            See the analysis →
          </button>
        )}
      </Card>

      <Card title="Your data" sub={`${raw.length.toLocaleString()} transactions stored in this browser.`}>
        <div className="row wrap">
          <button disabled={!raw.length} onClick={() => downloadText('momo-all-transactions.csv', transactionsToCsv(raw))}>
            Back up as CSV
          </button>
          <button
            className="danger"
            disabled={!raw.length}
            onClick={() => {
              if (window.confirm('Delete all imported transactions from this browser? Rules are kept.')) {
                setRaw([]);
                setLog([]);
              }
            }}
          >
            Delete all data
          </button>
        </div>
      </Card>
    </div>
  );
}
