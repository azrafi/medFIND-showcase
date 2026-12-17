# Map-Based Pharmacy Discovery

Module 3, Member 3 (Abdullah Al Muqit).

Maps use **OpenStreetMap** tiles with the **Leaflet** library (`leaflet` + `react-leaflet`). Both are free and need no API key. Directions open in Google Maps.

## What it does

- **Map view of nearby pharmacies:** the Nearby page (`/nearby`, Module 2) has a **List / Map** switch.
  - The map shows the user's location (blue dot), the search radius as a circle, and one numbered marker per pharmacy in the results. The numbers follow the list order, so the chosen sort, radius, "Open now" filter and medicine all apply to the map too.
  - Marker colours: teal = has the medicine in stock, amber = low stock, grey = no medicine chosen.
  - **Clicking a marker** opens a popup with the pharmacy's summary (name, address, open now, distance, rating, opening hours) and its stock of the searched medicine (price, stock status and quantity, last update).
  - The popup's buttons: **Directions** opens Google Maps directions to the pharmacy in a new tab, **Details** opens the pharmacy profile, and **Reserve** opens the reservation form when the pharmacy has the medicine.
  - The map zooms to fit the search circle whenever the location or radius changes. `view=map` is kept in the URL, so a map view can be reloaded or shared.
- **Pin the location during registration:** the owner's "Register your pharmacy" form has a map. Clicking the map drops a pin, and dragging the pin adjusts it. The pin fills in the Latitude and Longitude fields, which are still there for typing or "Use my current location" (the pin follows those too).

## API

No new endpoints. The map uses the Nearby Pharmacies & Sorting API:

| Method | Path | Used for |
|---|---|---|
| GET | `/api/nearby/pharmacies` | Marker positions (`pharmacies[].location.lat/lng`) and the user's location (`location`) |
| GET | `/api/nearby/pharmacies/:pharmacyId` | Marker popup: summary, stock of `medicineId`, and `directionsUrl` |
| POST | `/api/pharmacies/register` | Registration (Member 4) receives the pinned `lat` and `lng` as before |

## Pages and components

| What | File |
|---|---|
| Map of nearby pharmacies (markers, popup, radius circle) | `frontend/src/components/map/PharmacyMap.jsx` |
| Location picker (click / drag a pin) | `frontend/src/components/map/MapPicker.jsx` |
| Shared tile settings and marker icons | `frontend/src/components/map/mapCommon.js` |
| List / Map switch | `frontend/src/pages/member3/Nearby.jsx` |
| Picker in the registration form (small addition to Member 4's page) | `frontend/src/pages/member4/OwnerPharmacy.jsx` |

Both map components are loaded with `React.lazy`, so the Leaflet code and CSS are only downloaded when a map is shown. Markers are drawn with HTML and CSS (`L.divIcon`) because Leaflet's default marker images are not copied by Vite. Scroll-wheel zoom is off so the page scrolls normally over the map; use the + and âˆ’ buttons or pinch to zoom.

## Run locally

Install the new frontend packages once:

```powershell
cd frontend
npm install
npm run dev
```

The backend runs as for the other features (local MongoDB, `npm run seed` only against `medfind_showcase` on 127.0.0.1). The map tiles come from `tile.openstreetmap.org`, so the browser needs an internet connection.

## How to test

1. Open `http://localhost:5173/nearby`, choose Napa 500 mg and press **Map**. Four numbered markers appear inside the 5 km circle around Mirpur 10.
2. Click marker 3 (Nearby Demo Pharmacy B): the popup shows Tk 1.00 / pc, In stock (200). **Directions** opens Google Maps with `destination=23.805,90.3625`.
3. Change the radius to 10 km: the map zooms out and Nearby Demo Pharmacy D (Dhanmondi) appears. Change the sort to Price: the marker numbers follow the new order.
4. Log in as `new.owner@example.test` (password `DemoPass-123`), open **Pharmacy Profile** and click the map: the pin appears and Latitude / Longitude are filled. Drag the pin to adjust them.

## Demo data

No seed changes: the map uses the pharmacies and areas from the Nearby Pharmacies & Sorting seed.

## Known limitations

- The map shows the current page of results (up to 20 pharmacies).
- Directions open Google Maps from the device's current location; the app does not draw the route itself.
- OpenStreetMap's public tile server is fine for development and demos; a production deployment with heavy traffic should use a tile provider.
