// Member 3 - Module 3, Feature 1: Admin - Featured pharmacies (feature verified, well-rated pharmacies for a set period)
import { useState } from 'react';
import { api, errorText } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { dateOnly } from '../../lib/format';
import { Badge, Button, Card, Chips, EmptyState, ErrorBox, Field, Input, Loading, PageHeader, Pagination, Select, StatCard, Table } from '../../components/ui';

const STATUS_TONE = { Active: 'green', Scheduled: 'blue', Ended: 'gray', Expired: 'gray' };

function FeatureForm({ onDone }) {
  const { data, error, reload } = useApi('/admin/featured/eligible');
  const [form, setForm] = useState({ pharmacyId: '', days: 7, note: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ error: '', ok: '' });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg({ error: '', ok: '' });
    try {
      const r = await api('/admin/featured', { method: 'POST', body: { pharmacyId: form.pharmacyId, days: Number(form.days), note: form.note || undefined } });
      setMsg({ error: '', ok: `${r.pharmacy.name} is featured until ${dateOnly(r.endsAt)}.` });
      setForm({ pharmacyId: '', days: 7, note: '' });
      reload();
      onDone();
    } catch (err) {
      setMsg({ error: errorText(err), ok: '' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Feature a pharmacy" className="mb-6">
      <div className="p-5 pt-3">
        {error ? <ErrorBox error={error} onRetry={reload} /> : !data ? <Loading /> : (
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-[2fr_1fr_2fr_auto] md:items-end">
            <Field label="Pharmacy" required hint={`Verified, not suspended, rated ${data.rules.minRating}+ stars`}>
              <Select required value={form.pharmacyId} onChange={(e) => setForm({ ...form, pharmacyId: e.target.value })}>
                <option value="">{data.pharmacies.length ? 'Choose a pharmacy' : 'No eligible pharmacies right now'}</option>
                {data.pharmacies.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.area} ({p.rating.toFixed(1)}★, {p.ratingCount} review{p.ratingCount === 1 ? '' : 's'})</option>)}
              </Select>
            </Field>
            <Field label="Days" required hint="1 to 90">
              <Input type="number" min="1" max="90" required value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} />
            </Field>
            <Field label="Note (optional)">
              <Input maxLength={200} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Top rated in Mirpur" />
            </Field>
            <Button type="submit" loading={busy} disabled={!form.pharmacyId}>Feature</Button>
          </form>
        )}
        {msg.error && <p className="mt-3 text-sm text-red-600">{msg.error}</p>}
        {msg.ok && <p className="mt-3 text-sm text-emerald-700">{msg.ok}</p>}
      </div>
    </Card>
  );
}

export default function AdminFeatured() {
  const [query, setQuery] = useState({ status: 'Active', page: 1, limit: 10 });
  const { data, error, loading, reload } = useApi('/admin/featured', query);
  const [formKey, setFormKey] = useState(0);
  const [actionError, setActionError] = useState('');

  async function end(f) {
    if (!window.confirm(`Stop featuring ${f.pharmacy ? f.pharmacy.name : 'this pharmacy'} now?`)) return;
    setActionError('');
    try {
      await api(`/admin/featured/${f.id}/end`, { method: 'PATCH' });
      reload();
      setFormKey((k) => k + 1); // the pharmacy becomes eligible again
    } catch (err) {
      setActionError(errorText(err));
    }
  }

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const c = data && data.counts;
  return (
    <>
      <PageHeader title="Featured pharmacies" subtitle="Highlight verified, well-rated pharmacies on the home page and at the top of nearby results for a set period." />
      {c && (
        <div className="mb-6 grid grid-cols-3 gap-4">
          <StatCard label="Active now" value={c.active} tone="teal" />
          <StatCard label="Scheduled" value={c.scheduled} />
          <StatCard label="Past" value={c.past} />
        </div>
      )}
      <FeatureForm key={formKey} onDone={reload} />
      <div className="mb-5">
        <Chips value={query.status} onChange={(status) => setQuery({ ...query, status, page: 1 })} options={[
          { value: 'Active', label: 'Active', count: c && c.active },
          { value: 'Scheduled', label: 'Scheduled', count: c && c.scheduled },
          { value: 'Past', label: 'Past', count: c && c.past },
          { value: 'All', label: 'All' },
        ]} />
      </div>
      {actionError && <p className="mb-3 text-sm text-red-600">{actionError}</p>}
      {loading && !data ? <Loading /> : data.features.length === 0 ? <EmptyState icon="⭐" title="Nothing in this list" /> : (
        <>
          <Table head={['Pharmacy', 'Rating', 'From', 'Until', 'Status', 'By', 'Action']}>
            {data.features.map((f) => (
              <tr key={f.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3.5">
                  <p className="font-semibold">{f.pharmacy ? f.pharmacy.name : '(deleted pharmacy)'}</p>
                  <p className="text-xs text-slate-500">{f.pharmacy && f.pharmacy.area}{f.note ? ` | ${f.note}` : ''}</p>
                  {f.pharmacy && !f.pharmacy.public && <Badge tone="red" className="mt-1">Not public (hidden)</Badge>}
                </td>
                <td className="px-5 py-3.5">{f.pharmacy ? `${f.pharmacy.rating.toFixed(1)}★ (${f.pharmacy.ratingCount})` : '-'}</td>
                <td className="px-5 py-3.5">{dateOnly(f.startsAt)}</td>
                <td className="px-5 py-3.5">{dateOnly(f.endedAt || f.endsAt)}</td>
                <td className="px-5 py-3.5"><Badge tone={STATUS_TONE[f.status]}>{f.status}</Badge></td>
                <td className="px-5 py-3.5 text-xs text-slate-500">{f.createdBy}{f.endedBy ? `, ended by ${f.endedBy}` : ''}</td>
                <td className="px-5 py-3.5">
                  {(f.status === 'Active' || f.status === 'Scheduled') && <Button size="sm" variant="secondary" onClick={() => end(f)}>End now</Button>}
                </td>
              </tr>
            ))}
          </Table>
          <Pagination pagination={data.pagination} onPage={(page) => setQuery({ ...query, page })} />
        </>
      )}
    </>
  );
}
