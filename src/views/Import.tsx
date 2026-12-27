import { useState } from 'react';
import type { Transaction } from '../types';
import { transactionsFromCsv, transactionsToCsv } from '../lib/csv';
import type { Line } from '../lib/pdf';
import { backupDb, restoreDb } from '../lib/db';
import { today } from '../lib/format';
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
  const [backupError, setBackupError] = useState('');

  async function backup() {
    setBackupError('');
    try {
      downloadText(`spending-tracker-${today()}.sqlite`, await backupDb(), 'application/vnd.sqlite3');
    } catch (e) {
      setBackupError(e instanceof Error ? e.message : String(e));
    }
  }

  async function restore(file: File) {
    if (!window.confirm(`Replace everything in the app with the contents of ${file.name}? What's here now will be lost.`)) return;
    setBackupError('');
    try {
      await restoreDb(new Uint8Array(await file.arrayBuffer()));
      window.location.reload();
    } catch (e) {
      setBackupError(e instanceof Error ? e.message : String(e));
    }
  }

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

      <Card title="Your data" sub={`${raw.length.toLocaleString()} transactions stored on this device. A backup holds everything: transactions, expenses, goals, budgets and rules.`}>
        <div className="row wrap">
          <button onClick={backup}>Back up everything</button>
          <label className="button">
            Restore a backup
            <input
              type="file"
              accept=".sqlite,.db"
              className="visually-hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) restore(file);
              }}
            />
          </label>
          <button disabled={!raw.length} onClick={() => downloadText('momo-all-transactions.csv', transactionsToCsv(raw))}>
            Export transactions as CSV
          </button>
          <button
            className="danger"
            disabled={!raw.length}
            onClick={() => {
              if (window.confirm('Delete all imported transactions from this device? Rules, expenses, goals and budgets are kept.')) {
                setRaw([]);
                setLog([]);
              }
            }}
          >
            Delete imported transactions
          </button>
        </div>
        {backupError && <p className="log bad">{backupError}</p>}
      </Card>
    </div>
  );
}
