// Member 3 - Module 3, Feature 2: Map-Based Pharmacy Discovery - shared OpenStreetMap / Leaflet settings
import L from 'leaflet';

export const DHAKA = { lat: 23.8103, lng: 90.4125 };

// OpenStreetMap tiles: free, no API key. The attribution is required by the OpenStreetMap licence.
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Leaflet's default marker uses image files that bundlers do not copy, so markers are drawn with HTML + CSS instead.
function pin(color, label = '') {
  return L.divIcon({
    className: '',
    iconSize: [30, 40],
    iconAnchor: [15, 40],
    popupAnchor: [0, -36],
    html: `<div style="position:relative;width:30px;height:40px">
      <div style="position:absolute;left:0;top:0;width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></div>
      <div style="position:absolute;left:0;top:0;width:30px;height:30px;display:flex;align-items:center;justify-content:center;color:#fff;font:700 13px/1 sans-serif">${label}</div>
    </div>`,
  });
}

export const ICONS = {
  inStock: (n) => pin('#0f6e63', n),   // brand teal: has the medicine in stock
  lowStock: (n) => pin('#d97706', n),  // amber: low stock
  plain: (n) => pin('#475569', n),     // slate: no medicine chosen
  picked: pin('#dc2626', '+'),         // red: the owner's chosen location
};

export const youAreHere = L.divIcon({
  className: '',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 2px rgba(37,99,235,.35)"></div>',
});
