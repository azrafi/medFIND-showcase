// Member 1 - Module 3: Bulk Inventory Update (CSV / Excel upload with preview)
import { useState } from 'react';
import { api } from '../../lib/api';
import { taka } from '../../lib/format';
import { Badge, Button, Card, ErrorBox, Notice, PageHeader, StatCard, Table } from '../../components/ui';

const TEMPLATE = 'brandName,strength,dosageForm,price,stockQuantity,minStockLevel\nNapa,500 mg,Tablet,1.20,200,20\nSeclo 20,20 mg,Capsule,6.00,,\n';
const TONE = { added: 'green', updated: 'blue', rejected: 'red' };

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'medfind-bulk-template.csv' });
  a.click();
  URL.revokeObjectURL(url);
}

function send(file, dryRun) {
  const form = new FormData();
  form.append('file', file);
  return api('/owner/catalog/bulk-import', { method: 'POST', form, query: dryRun ? { dryRun: 'true' } : undefined });
}

const change = (from, to, fmt = (v) => v) => (from == null ? fmt(to) : from === to ? fmt(to) : `${fmt(from)} → ${fmt(to)}`);

function ResultView({ result }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Rows" value={result.summary.total} />
        <StatCard label="Added" value={result.summary.added} tone="teal" />
        <StatCard label="Updated" value={result.summary.updated} />
        <StatCard label="Rejected" value={result.summary.rejected} tone={result.summary.rejected ? 'red' : undefined} />
      </div>
      {result.ignoredColumns.length > 0 && (
        <Notice title="Some columns were not used">
          {result.ignoredColumns.join(', ')}. If one of these holds a price or stock, rename its heading as shown above and upload the file again.
        </Notice>
      )}
      <Table head={['Row', 'Medicine', 'Price', 'Stock', 'Result', 'Details']}>
        {result.rows.map((r) => (
          <tr key={r.row}>
            <td className="px-5 py-3">{r.row}</td>
            <td className="px-5 py-3">{r.medicine || `${r.brandName} ${r.strength}`.trim() || '-'}</td>
            <td className="px-5 py-3">{r.newPrice != null ? change(r.currentPrice, r.newPrice, taka) : '-'}</td>
            <td className="px-5 py-3">{r.newStock != null ? change(r.currentStock, r.newStock) : '-'}</td>
            <td className="px-5 py-3"><Badge tone={TONE[r.status]}>{r.status}</Badge></td>
            <td className="px-5 py-3 text-slate-600">{r.message}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

export default function BulkImport() {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);

  async function choose(f) {
    setFile(f);
    setPreview(null);
    setResult(null);
    setError(null);
    if (!f) return;
    setBusy(true);
    try {
      setPreview(await send(f, true));
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      setResult(await send(file, false));
      setPreview(null);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const applicable = preview ? preview.summary.added + preview.summary.updated : 0;
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Medicine Catalog', to: '/owner/catalog' }, { label: 'Bulk update' }]}
        title="Bulk inventory update"
        subtitle="Upload a CSV or Excel (.xlsx) file to add or update the price and stock of many medicines at once."
      />
      <Card title="Upload file" action={<Button variant="ghost" size="sm" onClick={downloadTemplate}>Download CSV template</Button>}>
        <div className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500 hover:border-brand-500">
            <span className="font-medium text-brand-700">{file ? file.name : 'Click to choose a .csv or .xlsx file'}</span>
            <span className="mt-1 text-xs">Columns: brandName, strength, price, stockQuantity (optional: dosageForm, manufacturer, minStockLevel). Max 5 MB, 1000 rows.</span>
            {/* value reset so choosing the same file again re-runs the preview */}
            <input type="file" accept=".csv,.xlsx,.xlsm,.xls" className="sr-only" onClick={(e) => { e.target.value = ''; }} onChange={(e) => choose(e.target.files[0] || null)} />
          </label>
          <p className="text-xs text-slate-500">Rows are matched to the master medicine list by brand name + strength. A blank price or stock keeps the current value; new medicines need a price. You will see a preview before anything is saved.</p>
          <ErrorBox error={error} />
          {busy && !preview && !result && <p className="text-sm text-slate-500">Reading file...</p>}
        </div>
      </Card>

      {preview && (
        <div className="mt-6 space-y-4">
          <Notice tone="teal" title="Preview - nothing saved yet">
            Check the rows below. Rejected rows will be skipped; {applicable} row{applicable === 1 ? '' : 's'} will be applied.
          </Notice>
          <ResultView result={preview} />
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => choose(null)}>Cancel</Button>
            <Button loading={busy} disabled={applicable === 0} onClick={apply}>Apply {applicable} row{applicable === 1 ? '' : 's'}</Button>
          </div>
        </div>
      )}

      {result && (
        <div className="mt-6 space-y-4">
          <Notice tone="green" title="Bulk update applied">Price changes are saved in each medicine's price history.</Notice>
          <ResultView result={result} />
        </div>
      )}
    </>
  );
}
