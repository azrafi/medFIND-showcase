// Member 3 - Feature 1: Search with suggestions (F1-01) - home page
// Member 3 - Module 3: Featured pharmacies section
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../../lib/useApi';
import { useFavourites } from '../../lib/useFavourites';
import { dateOnly } from '../../lib/format';
import MedicineSearchBox from '../../components/MedicineSearchBox';
import FavouriteButton from '../../components/FavouriteButton';
import { Badge, Stars, VerifiedBadge } from '../../components/ui';

function FeaturedPharmacies() {
  const { data } = useApi('/featured/pharmacies', { limit: 6 });
  const fav = useFavourites();
  if (!data || data.pharmacies.length === 0) return null;
  return (
    <section className="mt-12 text-left">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-bold">Featured pharmacies</h2>
        <p className="text-sm text-slate-500">Verified, well-rated pharmacies</p>
      </div>
      {fav.error && <p className="mb-2 text-sm text-red-600">{fav.error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {data.pharmacies.map((p) => (
          <div key={p.id} className="rounded-xl border-2 border-amber-200 bg-amber-50/40 p-5 transition hover:border-amber-400">
            <div className="flex items-start justify-between gap-3">
              <Badge tone="amber">★ Featured</Badge>
              {fav.show && <FavouriteButton active={fav.has('pharmacy', p.id)} onClick={() => fav.toggle('pharmacy', p.id)} label={`favourites: ${p.name}`} />}
            </div>
            <Link to={`/pharmacies/${p.id}`} className="mt-2 block text-lg font-bold hover:text-brand-700">{p.name}</Link>
            <p className="text-sm text-slate-500">{p.address}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              {p.verified && <VerifiedBadge />}
              <Badge tone={p.openNow ? 'green' : 'gray'}>{p.openNow ? 'Open now' : 'Closed'}</Badge>
              <Stars value={p.rating} size="text-sm" />
              <span className="text-slate-500">{p.rating.toFixed(1)} ({p.ratingCount})</span>
            </div>
            <p className="mt-2 text-xs text-slate-400">Featured until {dateOnly(p.featuredUntil)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const { data } = useApi('/search/popular', { limit: 6 });
  const go = (q) => navigate(q ? `/medicines?q=${encodeURIComponent(q)}` : '/medicines');

  return (
    <div className="mx-auto max-w-3xl py-10 text-center sm:py-16">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Find your medicine, nearby</h1>
      <p className="mt-3 text-lg text-slate-500">Search by brand or generic name and see which pharmacies list it.</p>
      <div className="mt-8 text-left">
        <MedicineSearchBox autoFocus onSubmit={go} onPickBrand={(s) => navigate(`/medicines/${s.id}`)} />
      </div>
      {data && data.popular.length > 0 && (
        <div className="mt-8">
          <p className="mb-3 text-sm font-semibold text-slate-500">Popular searches</p>
          <div className="flex flex-wrap justify-center gap-2">
            {data.popular.map((p) => (
              <button key={p.term} type="button" onClick={() => go(p.term)} className="rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium hover:border-brand-500 hover:text-brand-700">
                {p.term}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="mt-8 text-sm text-slate-400">Not finding it? Try a different spelling or the generic name.</p>
      <FeaturedPharmacies />
      <div className="mt-12 grid gap-4 text-left sm:grid-cols-3">
        {[
          ['🔎', 'Search', 'Brand or generic name, filtered by form, strength and price.'],
          ['📍', 'Find nearby', 'Verified pharmacies around you that have it in stock.'],
          ['🧾', 'Reserve', 'Send a request and pick it up when it is ready.'],
        ].map(([icon, title, text]) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white p-5">
            <span className="text-2xl">{icon}</span>
            <p className="mt-2 font-bold">{title}</p>
            <p className="text-sm text-slate-500">{text}</p>
          </div>
        ))}
      </div>
      <p className="mt-10 text-xs text-slate-400">Availability and prices are reported by pharmacies. Please confirm with the pharmacy before travelling. MedFind BD does not give medical advice.</p>
    </div>
  );
}
