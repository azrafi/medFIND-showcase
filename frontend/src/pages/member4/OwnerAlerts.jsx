// Member 4 - Feature 3: Owner - low-stock & expiry alert dashboard (F3-01) and minimum stock levels (F3-02)
import { useState } from 'react';
import { api } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { dateOnly, timeAgo } from '../../lib/format';
import OwnerGate from '../../components/OwnerGate';
import {
  Badge, Button, Card, Chips, EmptyState, ErrorBox, Field, Input, Loading, Modal, Notice, PageHeader, Pagination,
  SearchInput, StatCard, StatusBadge, Table, Textarea,
} from '../../components/ui';

const TYPE_TONE = { LowStock: 'amber', NearExpiry: 'blue', Expired: 'red' };
const TYPE_ICON = { LowStock: '📉', NearExpiry: '⏳', Expired: '⛔' };

export default function OwnerAlerts() {
  const [tab, setTab] = useState('alerts');
  return (
    <>
      <PageHeader title="Stock & expiry alerts" subtitle="Alerts appear when stock falls to the minimum level you set, or a batch is close to expiry or has expired." />
      <div className="mb-6">
        <Chips value={tab} onChange={setTab} options={[{ value: 'alerts', label: 'Alerts' }, { value: 'levels', label: 'Minimum stock levels' }]} />
      </div>
      {tab === 'alerts' ? <AlertList /> : <StockLevels />}
    </>
  );
}

function AlertList() {
  const [query, setQuery] = useState({ status: 'open', type: '', page: 1, limit: 10 });
  const { data, error, loading, reload } = useApi('/owner/alerts', query);
  const [resolving, setResolving] = useState(null);

  if (error) return <OwnerGate error={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  const c = data.counts;
  const set = (patch) => setQuery({ ...query, ...patch, page: 1 });

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Open alerts" value={c.open} tone={c.open ? 'red' : 'teal'} />
        <StatCard label="Low stock" value={c.lowStock} tone={c.lowStock ? 'amber' : undefined} />
        <StatCard label={`Expiring within ${data.nearExpiryDays} days`} value={c.nearExpiry} tone={c.nearExpiry ? 'amber' : undefined} />
        <StatCard label="Expired batches" value={c.expired} tone={c.expired ? 'red' : undefined} />
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Chips value={query.status} onChange={(status) => set({ status })} options={[
          { value: 'open', label: 'Open', count: c.open },
          { value: 'resolved', label: 'Resolved', count: c.resolved },
          { value: 'all', label: 'All' },
        ]} />
        <Chips value={query.type} onChange={(type) => set({ type })} options={[
          { value: '', label: 'All types' },
          { value: 'LowStock', label: 'Low stock' },
          { value: 'NearExpiry', label: 'Near expiry' },
          { value: 'Expired', label: 'Expired' },
        ]} />
      </div>

      {data.alerts.length === 0 ? (
        <EmptyState icon="✅" title={query.status === 'open' ? 'No open alerts' : 'No alerts in this list'}>
          {query.status === 'open' && 'Your stock is above the minimum levels and no batch is close to expiry.'}
        </EmptyState>
      ) : (
        <div className="space-y-3">
          {data.alerts.map((a) => (
            <div key={a.id} className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex min-w-0 flex-1 gap-3">
                <span className="text-2xl" aria-hidden="true">{TYPE_ICON[a.type]}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={TYPE_TONE[a.type]}>{a.typeLabel}</Badge>
                    <span className="font-semibold">{a.medicine}</span>
                    {a.details && a.details.batchNumber && <span className="text-sm text-slate-500">Batch {a.details.batchNumber}</span>}
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{a.message}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Raised {timeAgo(a.createdAt)}
                    {a.details && a.details.expiryDate && ` · expiry ${dateOnly(a.details.expiryDate)}`}
                    {a.resolved && ` · resolved ${timeAgo(a.resolvedAt)} by ${a.resolvedBy === 'system' ? 'the system' : 'you'}`}
                    {a.resolutionNote && `: ${a.resolutionNote}`}
                  </p>
                </div>
              </div>
              {a.resolved
                ? <StatusBadge status="Resolved" />
                : <Button size="sm" variant="secondary" onClick={() => setResolving(a)}>Mark as resolved</Button>}
            </div>
          ))}
          <Pagination pagination={data.pagination} onPage={(page) => setQuery({ ...query, page })} />
        </div>
      )}

      <ResolveModal alert={resolving} onClose={() => setResolving(null)} onDone={() => { setResolving(null); reload(); }} />
    </>
  );
}

function ResolveModal({ alert, onClose, onDone }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api(`/owner/alerts/${alert.id}/resolve`, { method: 'PATCH', body: note.trim() ? { note: note.trim() } : {} });
      setNote('');
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const close = () => { setNote(''); setError(null); onClose(); };
  return (
    <Modal open={Boolean(alert)} title="Mark alert as resolved" onClose={close}
      footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button loading={busy} onClick={submit}>Mark as resolved</Button></>}>
      {alert && (
        <div className="space-y-4">
          <p className="text-sm text-slate-700">{alert.message}</p>
          {alert.type === 'LowStock' && (
            <Notice tone="blue">A low-stock alert can only be resolved after you restock or lower the minimum level. It also closes by itself once stock is above the minimum.</Notice>
          )}
          <Field label="Note (optional)" hint="For example: batch removed from the shelf and returned to the supplier.">
            <Textarea value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <ErrorBox error={error} />
        </div>
      )}
    </Modal>
  );
}

function StockLevels() {
  const [search, setSearch] = useState('');
  const { data, error, loading, reload } = useApi('/owner/alerts/stock-levels', { search });

  if (error) return <OwnerGate error={error} onRetry={reload} />;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">You get a low-stock alert when a medicine's stock is at or below its minimum level.</p>
        <SearchInput className="max-w-xs" placeholder="Search medicine" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {loading && !data ? <Loading /> : data.length === 0 ? <EmptyState icon="💊" title="No medicines found" /> : (
        <Table head={['Medicine', 'Current stock', 'Status', 'Minimum level', '']}>
          {data.map((item) => <LevelRow key={item.id} item={item} onSaved={reload} />)}
        </Table>
      )}
    </>
  );
}

function LevelRow({ item, onSaved }) {
  const [value, setValue] = useState(String(item.minStockLevel));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const changed = value !== String(item.minStockLevel);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api(`/owner/alerts/stock-levels/${item.id}`, { method: 'PATCH', body: { minStockLevel: Number(value) } });
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr className="hover:bg-slate-50/60">
      <td className="px-5 py-3.5">
        <p className="font-semibold">{item.medicine}</p>
        <p className="text-xs text-slate-500">{item.genericName}</p>
      </td>
      <td className="px-5 py-3.5">{item.stockQuantity} {item.unit}</td>
      <td className="whitespace-nowrap px-5 py-3.5"><StatusBadge status={item.stockStatus} /></td>
      <td className="px-5 py-3.5">
        <Input type="number" min="0" step="1" className="w-28" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`Minimum level for ${item.medicine}`} />
        {error && <ErrorBox className="mt-2" error={error} />}
      </td>
      <td className="px-5 py-3.5 text-right">
        <Button size="sm" disabled={!changed || value === ''} loading={busy} onClick={save}>Save</Button>
      </td>
    </tr>
  );
}
