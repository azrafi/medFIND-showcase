// Member 3 - Module 3, Feature 1: Favourites (patient) - saved pharmacies and medicines for quick access
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorText } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import { taka } from '../../lib/format';
import { Badge, Button, EmptyState, ErrorBox, LinkButton, Loading, PageHeader, Stars, VerifiedBadge } from '../../components/ui';

export default function Favourites() {
  const { data, error, loading, reload, setData } = useApi('/favourites');
  const [actionError, setActionError] = useState('');

  async function remove(kind, id) {
    setActionError('');
    try {
      await api(`/favourites/${kind}/${id}`, { method: 'DELETE' });
      const key = kind === 'pharmacy' ? 'pharmacies' : 'medicines';
      setData((d) => ({ ...d, [key]: d[key].filter((x) => String(x.id) !== String(id)) }));
    } catch (err) {
      setActionError(errorText(err));
    }
  }

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;

  return (
    <>
      <PageHeader title="My favourites" subtitle="Pharmacies and medicines you saved for quick access." />
      {actionError && <p className="mb-4 text-sm text-red-600">{actionError}</p>}

      <h2 className="mb-3 text-lg font-bold">Pharmacies ({data.pharmacies.length})</h2>
      {data.pharmacies.length === 0 ? (
        <div className="mb-8 rounded-xl border border-slate-200 bg-white">
          <EmptyState icon="🏥" title="No saved pharmacies" actions={<LinkButton to="/nearby">Find nearby pharmacies</LinkButton>}>
            Tap the ♡ on a pharmacy to save it here.
          </EmptyState>
        </div>
      ) : (
        <div className="mb-8 grid gap-4 md:grid-cols-2">
          {data.pharmacies.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {p.available
                    ? <Link to={`/pharmacies/${p.id}`} className="text-lg font-bold hover:text-brand-700">{p.name}</Link>
                    : <p className="text-lg font-bold text-slate-400">{p.name}</p>}
                  <p className="text-sm text-slate-500">{p.address}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => remove('pharmacy', p.id)} aria-label={`Remove ${p.name} from favourites`}>Remove</Button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {p.featured && <Badge tone="amber">★ Featured</Badge>}
                {p.available ? (
                  <>
                    {p.verified && <VerifiedBadge />}
                    <Badge tone={p.openNow ? 'green' : 'gray'}>{p.openNow ? 'Open now' : 'Closed'}</Badge>
                    <Stars value={p.rating} size="text-sm" />
                    <span className="text-slate-500">{p.rating.toFixed(1)} ({p.ratingCount})</span>
                  </>
                ) : <Badge tone="red">Currently unavailable</Badge>}
              </div>
              {p.available && p.openingHours && <p className="mt-2 text-xs text-slate-400">{p.openingHours}</p>}
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-3 text-lg font-bold">Medicines ({data.medicines.length})</h2>
      {data.medicines.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState icon="💊" title="No saved medicines" actions={<LinkButton to="/medicines">Search medicines</LinkButton>}>
            Tap the ♡ on a search result to save a medicine here.
          </EmptyState>
        </div>
      ) : (
        <div className="space-y-3">
          {data.medicines.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-xl">💊</span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{m.name}</p>
                <p className="text-sm text-slate-500">{m.genericName} | {m.manufacturer}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <Badge tone="violet">{m.dosageForm}</Badge>
                  {m.requiresPrescription && <Badge tone="amber">Prescription</Badge>}
                  {!m.available && <Badge tone="red">No longer listed</Badge>}
                </div>
              </div>
              <div className="text-right text-sm">
                <p className={m.inStockCount ? 'text-emerald-700' : 'text-slate-400'}>
                  {m.inStockCount} of {m.pharmacyCount} pharmac{m.pharmacyCount === 1 ? 'y' : 'ies'} in stock
                </p>
                {m.minPrice !== null && <p className="text-slate-500">from {taka(m.minPrice)}</p>}
                <div className="mt-2 flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => remove('medicine', m.id)}>Remove</Button>
                  {m.available && <LinkButton to={`/nearby?medicineId=${m.id}`} variant="secondary" size="sm">Find nearby</LinkButton>}
                  {m.available && <LinkButton to={`/medicines/${m.id}`} variant="soft" size="sm">View details</LinkButton>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
