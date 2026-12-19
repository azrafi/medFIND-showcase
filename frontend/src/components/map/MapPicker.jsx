// Member 3 - Module 3, Feature 2: Map-Based Pharmacy Discovery - pin a pharmacy's exact location on a map
import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { DHAKA, ICONS, TILE_ATTRIBUTION, TILE_URL } from './mapCommon';

const round = (n) => Number(n.toFixed(6));

function ClickToPin({ onChange }) {
  useMapEvents({ click: (e) => onChange({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) }) });
  return null;
}

/** Moves the map to the pin when it is set from outside (typed in, or "Use my current location"). */
function FollowPin({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (lat !== null && !map.getBounds().contains([lat, lng])) map.setView([lat, lng], Math.max(map.getZoom(), 15));
  }, [map, lat, lng]);
  return null;
}

/**
 * value: { lat, lng } (numbers or numeric strings, empty when not set); onChange({ lat, lng }).
 * Click the map to drop the pin, or drag the pin to adjust it.
 */
export default function MapPicker({ value, onChange, height = 320 }) {
  const has = value && value.lat !== '' && value.lng !== '' && Number.isFinite(Number(value.lat)) && Number.isFinite(Number(value.lng));
  const lat = has ? Number(value.lat) : null;
  const lng = has ? Number(value.lng) : null;
  return (
    <div>
      <MapContainer center={has ? [lat, lng] : [DHAKA.lat, DHAKA.lng]} zoom={has ? 16 : 12} scrollWheelZoom={false}
        className="w-full rounded-xl border border-slate-300" style={{ height, zIndex: 0 }}>
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <ClickToPin onChange={onChange} />
        <FollowPin lat={lat} lng={lng} />
        {has && (
          <Marker position={[lat, lng]} icon={ICONS.picked} draggable title="Pharmacy location"
            eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onChange({ lat: round(p.lat), lng: round(p.lng) }); } }} />
        )}
      </MapContainer>
      <p className="mt-1.5 text-xs text-slate-500">
        {has ? `Pinned at ${lat.toFixed(5)}, ${lng.toFixed(5)}. Drag the pin to adjust it.` : 'Click on the map to pin your pharmacy\'s exact location.'}
      </p>
    </div>
  );
}
