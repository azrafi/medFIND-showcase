# Nearby Pharmacies & Sorting

Module 2, Member 3 (Abdullah Al Muqit).

## What it does

- **Nearby pharmacies:** shows verified pharmacies within a chosen radius of the visitor that stock the chosen medicine (in stock, active listing). Without a medicine, it lists all verified pharmacies in the radius.
  - Each result shows the pharmacy name and area, a verified badge, "Open now" or "Closed", the rating, the distance, and for the medicine: the price, the stock status ("In stock" or "Low stock" with the quantity) and when the stock was last updated.
  - "Details" opens the pharmacy profile; "Reserve" opens the reservation form for that medicine at that pharmacy.
- **Sorting:** by distance (nearest first, the default), price (lowest first), rating (highest first) or recently updated stock.
- **Filters:** search radius (1, 3, 5, 10 or 20 km) and "Open now", which keeps only pharmacies open at this moment according to their opening hours.
- **Choose your location:** "Share my current location" uses the browser's location and turns it into the nearest known area name; or select a city and an area from a list. Until a location is chosen, the page uses Mirpur 10, Dhaka. The dialog states that the exact location is only used to calculate distance and is not shared with pharmacies.
- **No pharmacies nearby:** a clear message with buttons to try a larger radius, change the location or search another medicine, and a hint to turn off "Open now" if it is on.
- Location, medicine, radius, sort and "Open now" live in the URL, so a results page can be reloaded or shared.
- Only verified, non-suspended pharmacies are shown.

## API

All paths are under `/api`. All endpoints are public (no login needed).

| Method | Path | Description |
|---|---|---|
| GET | `/locations/areas` | Selectable areas grouped by city, with their centre points, plus the radius options. Query: `city` (optional) |
| GET | `/locations/resolve` | "Use my location": the nearest known area (within 15 km) for GPS coordinates. Query: `lat`, `lng` (required) |
| GET | `/nearby/pharmacies` | Nearby pharmacies. Query: `lat` and `lng`, or `areaId` (one of the two is required); `medicineId`; `radiusKm` (0.5-50, default 5); `sort=distance\|price\|rating\|updated`; `openNow=true`; `page`, `limit` (default 10, max 50) |
| GET | `/nearby/pharmacies/:pharmacyId` | One pharmacy's summary: distance, phone, a Google Maps directions link and, with `medicineId`, its listing of that medicine. Query: `lat`, `lng`, `medicineId` (all optional) |

When nothing is found, `/nearby/pharmacies` returns `total: 0` and an `emptyState` with the larger radius options to suggest.

Validation errors return 400, for example no location (neither `lat`/`lng` nor `areaId`), an invalid `medicineId`, or an unknown `sort`. An unknown area or medicine returns 404, as does a pharmacy that is not verified.

## Pages

| Route | File | Access |
|---|---|---|
| `/nearby` | `frontend/src/pages/member3/Nearby.jsx` | everyone |

The page is reached from the "Nearby" menu link and from the "Find nearby" button on the medicine details page (`/nearby?medicineId=...`). It reuses the search box with suggestions from Medicine Search & Filter (`frontend/src/components/MedicineSearchBox.jsx`) to pick the medicine.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/nearby.routes.js` |
| Controller | `backend/src/controllers/nearby.controller.js` |
| Service | `backend/src/services/nearby.service.js` (MongoDB `2dsphere` index and `$geoNear`) |
| Validation | `backend/src/validators/member3.validators.js` (Feature 2 block) |
| Model | `backend/src/models/Area.js` (cities and areas for "Choose your location") |
| Registry | `backend/src/routes/features.js` (`nearby`) |

## Run locally

Use a **local** MongoDB. Run `npm run seed` only against a local test database (`medfind_showcase` on 127.0.0.1), never the team's database: it deletes all documents in every collection it seeds, including users, pharmacies and areas.

The commands below set the connection only for the current terminal. Variables already set in the shell take precedence over `backend/.env`.

PowerShell:

```powershell
cd backend
npm install
$env:MONGODB_URI="mongodb://127.0.0.1:27017/medfind_showcase"; $env:JWT_SECRET="any-long-random-string"
npm run seed       # local test database only, never the team's database
npm start          # http://127.0.0.1:5000/api/health
```

Frontend, in a second terminal:

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to http://127.0.0.1:5000
```

## How to test

With the backend running on port 5000. The medicine id below is Napa 500 mg from the seed (the seed prints every medicine id).

```powershell
curl.exe "http://127.0.0.1:5000/api/locations/areas?city=Dhaka"
curl.exe "http://127.0.0.1:5000/api/locations/resolve?lat=23.8069&lng=90.3687"
curl.exe "http://127.0.0.1:5000/api/nearby/pharmacies?medicineId=3bec8373567f1e169fbef9cb&lat=23.8069&lng=90.3687&radiusKm=5"
curl.exe "http://127.0.0.1:5000/api/nearby/pharmacies?medicineId=3bec8373567f1e169fbef9cb&lat=23.8069&lng=90.3687&radiusKm=10&sort=price"
curl.exe "http://127.0.0.1:5000/api/nearby/pharmacies?medicineId=3bec8373567f1e169fbef9cb&lat=23.8069&lng=90.3687&radiusKm=10&openNow=true"
curl.exe "http://127.0.0.1:5000/api/nearby/pharmacies?medicineId=3bec8373567f1e169fbef9cb&lat=22.326&lng=91.812&radiusKm=5"   # none nearby
curl.exe "http://127.0.0.1:5000/api/nearby/pharmacies"                                                                       # 400: no location
```

Expected with the seed: within 5 km of Mirpur 10 there are 4 pharmacies stocking Napa (Demo Pharmacy and Nearby Demo Pharmacies A, B and C); with 10 km, Nearby Demo Pharmacy D in Dhanmondi appears too. Nearby Demo Pharmacy C is open only 06:00-08:00, so "Open now" usually hides it, and its Napa shows "Low stock".

In the browser: open `http://localhost:5173/nearby`, pick a medicine (for example type `napa`), then change the radius, the sort and "Open now". Use "Change" to share your location or select another area; choose Chattogram > Agrabad to see the "No pharmacies nearby" message.

## Demo data

Everything in the seed is fake and for development only. This feature adds to the shared seed:

- 12 selectable areas (10 in Dhaka, 2 in Chattogram) with approximate centre points.
- Four more verified pharmacies, "Nearby Demo Pharmacy A" to "D", at different distances from Mirpur 10 (Mirpur 10, Mirpur 2, Mirpur 11 and Dhanmondi), each with a fake owner account (`nearby.a.owner@example.test` to `nearby.d.owner@example.test`, the shared demo password) and fake phone and licence numbers.
- Their listings of Napa, Seclo 20 and Fexo 120 with different prices, stock levels and update times, each backed by an inventory batch and a price-history entry like Demo Pharmacy's items.

## Known limitations

- "Details" opens `/pharmacies/:id` (Member 4's pharmacy profile) and "Reserve" opens `/medicines/:id/reserve/:pharmacyId` (Member 2's reservation form).
- Only Demo Pharmacy and Nearby Demo Pharmacy A have demo reviews, so the other nearby demo pharmacies have a rating of 0.
- Since Module 3 (Featured Pharmacies & Favourites), pharmacies an admin features right now are listed first, before the chosen sort; see `featured_pharmacies-favourites.md`.
- Distance is straight-line distance, not travel distance.
- "Share my current location" needs the browser's location permission and works on `localhost` or HTTPS only; if it is denied, the page asks the visitor to select an area instead.
- Results are filtered by "Open now" and sorted after the radius query, so all pharmacies in the radius are loaded before paging. This is fine for a city-sized data set.
