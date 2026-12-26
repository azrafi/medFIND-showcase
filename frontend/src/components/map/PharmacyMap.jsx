// Member 3 - Module 3, Feature 2: Map-Based Pharmacy Discovery - nearby pharmacies as markers on an OpenStreetMap map
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api, errorText } from '../../lib/api';
import { taka, timeAgo } from '../../lib/format';
import { ICONS, TILE_ATTRIBUTION, TILE_URL, youAreHere } from './mapCommon';

/** Zooms the map so the whole search circle is visible whenever the location or radius changes. */
function FitRadius({ center, radiusKm }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize(); // the container may have been measured before the lazy-loaded Leaflet CSS applied
      map.fitBounds(L.latLng(center.lat, center.lng).toBounds(radiusKm * 2000), { padding: [20, 20], animate: false });
    };
    fit();
    const t = setTimeout(fit, 150);
    return () => clearTimeout(t);
  }, [map, center.lat, center.lng, radiusKm]);
  return null;
}

/** Marker popup: loads the pharmacy's summary and its stock of the searched medicine when the marker is clicked. */
function PharmacyPopup({ pharmacyId, origin, medicineId }) {
  const [state, setState] = useState({ data: null, error: '' });
  useEffect(() => {
    let cancelled = false;
    api(`/nearby/pharmacies/${pharmacyId}`, { query: { lat: origin.lat, lng: origin.lng, medicineId: medicineId || undefined } })
      .then((data) => { if (!cancelled) setState({ data, error: '' }); })
      .catch((err) => { if (!cancelled) setState({ data: null, error: errorText(err) }); });
    return () => { cancelled = true; };
  }, [pharmacyId, origin.lat, origin.lng, medicineId]);

  const p = state.data;
  if (state.error) return <p className="text-sm text-red-600">{state.error}</p>;
  if (!p) return <p className="text-sm text-slate-500">Loading...</p>;
  return (
    <div className="w-60 text-sm">
      <p className="text-base font-bold text-ink">{p.name}</p>
      <p className="text-slate-500">{p.address}</p>
      <p className="mt-1">
        <span className={p.openNow ? 'font-semibold text-emerald-700' : 'text-slate-500'}>{p.openNow ? 'Open now' : 'Closed'}</span>
        {' | '}{p.distanceKm} km{' | '}★ {p.rating.toFixed(1)} ({p.ratingCount})
      </p>
      {p.openingHours && <p className="text-xs text-slate-500">{p.openingHours}</p>}
      {p.listing !== undefined && (
        p.listing ? (
          <div className="mt-2 rounded-lg bg-slate-50 p-2">
            <p className="font-semibold">{p.listing.medicine}</p>
            <p>{taka(p.listing.price)} / pc | {p.listing.stockStatus} ({p.listing.stock})</p>
            <p className="text-xs text-slate-500">Updated {timeAgo(p.listing.lastUpdatedAt)}</p>
          </div>
        ) : <p className="mt-2 text-slate-500">Does not list this medicine.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={p.directionsUrl} target="_blank" rel="noopener noreferrer"
          className="rounded-lg bg-brand-700 px-3 py-1.5 font-semibold !text-white hover:bg-brand-800">Directions ↗</a>
        <Link to={`/pharmacies/${p.id}`} className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold !text-ink hover:bg-slate-50">Details</Link>
        {p.listing && medicineId && (
          <Link to={`/medicines/${medicineId}/reserve/${p.id}`} className="rounded-lg border border-brand-700 px-3 py-1.5 font-semibold !text-brand-700 hover:bg-brand-50">Reserve</Link>
        )}
      </div>
    </div>
  );
}

/**
 * origin: { lat, lng, label } of the user; pharmacies: the cards from GET /nearby/pharmacies (each has location.lat/lng).
 * Markers are numbered in the same order as the list.
 */
export default function PharmacyMap({ origin, radiusKm, pharmacies, medicineId }) {
  const center = { lat: Number(origin.lat), lng: Number(origin.lng) };
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={13} scrollWheelZoom={false} className="h-[520px] w-full rounded-xl border border-slate-200" style={{ zIndex: 0 }}>
      <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
      <FitRadius center={center} radiusKm={radiusKm} />
      <Circle center={[center.lat, center.lng]} radius={radiusKm * 1000} pathOptions={{ color: '#0f6e63', weight: 1, fillOpacity: 0.05 }} />
      <Marker position={[center.lat, center.lng]} icon={youAreHere} title="Your location">
        <Popup><b>Your location</b><br />{origin.label}</Popup>
      </Marker>
      {pharmacies.map((p, i) => {
        const icon = !p.listing ? ICONS.plain(i + 1) : p.listing.stockStatus === 'Low stock' ? ICONS.lowStock(i + 1) : ICONS.inStock(i + 1);
        return (
          <Marker key={p.id} position={[p.location.lat, p.location.lng]} icon={icon} title={p.name} alt={p.name}>
            <Popup minWidth={240}>
              <PharmacyPopup pharmacyId={p.id} origin={center} medicineId={medicineId} />
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
