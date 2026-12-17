# Featured Pharmacies & Favourites

Module 3, Member 3 (Abdullah Al Muqit).

## What it does

- **Featured pharmacies (admin):** an admin can feature a verified, well-rated pharmacy for a set number of days (1 to 90, default 7) from the "Featured Pharmacies" page in the admin panel.
  - "Well-rated" means a rating of at least 4 stars from at least 1 review. Only verified, non-suspended pharmacies can be featured, and a pharmacy cannot be featured twice for overlapping periods.
  - The admin can add an optional note, see Active, Scheduled and Past features with counts, and end a feature early with "End now".
  - A feature becomes active at its start date and ends by itself at its end date. No scheduled job is needed: every query checks the dates.
- **Where featured pharmacies appear:**
  - On the home page, in a "Featured pharmacies" section with a "★ Featured" badge, rating, open/closed status and the end date.
  - At the top of the Nearby results (Module 2), with a "★ Featured" badge and a highlighted card. The chosen sort (distance, price, rating, updated) still orders the featured pharmacies among themselves and the other results below them.
  - A pharmacy that becomes unverified or suspended stops being shown, even while its feature is active.
- **Favourites (patients):** a heart button (♡ / ♥) saves a pharmacy or a medicine to the patient's favourites.
  - Hearts are on the home page featured cards and Nearby results (pharmacies) and on the search results (medicines).
  - The "Favourites" page lists saved pharmacies (rating, open now, featured badge) and saved medicines (in how many pharmacies it is in stock, the lowest price, and "Find nearby" / "View details" buttons). Each item can be removed.
  - Visitors who press a heart are sent to log in. Pharmacy owners and admins do not see the hearts.
  - Saving the same item twice does not create a duplicate. A saved pharmacy that is no longer public is shown as "Currently unavailable".

## API

All paths are under `/api`.

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/featured/pharmacies` | everyone | Pharmacies featured right now, best rated first. Query: `limit` (1-20, default 6) |
| GET | `/admin/featured` | admin | Features with counts and the rules. Query: `status=Active\|Scheduled\|Past\|All` (default Active), `page`, `limit` |
| GET | `/admin/featured/eligible` | admin | Pharmacies that can be featured now (public, well-rated, not already featured) |
| POST | `/admin/featured` | admin | Feature a pharmacy. Body: `pharmacyId`, `days` (1-90, default 7), `startsAt` (optional, default now), `note` (optional, max 200 characters) |
| PATCH | `/admin/featured/:id/end` | admin | End a feature now |
| GET | `/favourites` | patient | The patient's saved pharmacies and medicines |
| POST | `/favourites` | patient | Save an item. Body: `kind` (`pharmacy` or `medicine`), `id`. Returns 201, or 200 if it was already saved |
| DELETE | `/favourites/:kind/:id` | patient | Remove a saved item |

Errors: 400 for invalid input or a pharmacy that is not public or not well-rated, 404 for an unknown pharmacy, medicine, feature or favourite, 409 when a pharmacy is already featured in that period or a feature has already ended. Admin routes return 403 for other roles, favourites routes return 403 for owners and admins, and all of them return 401 without a login.

## Pages

| Route | File | Access |
|---|---|---|
| `/` (featured section) | `frontend/src/pages/member3/Home.jsx` | everyone |
| `/favourites` | `frontend/src/pages/member3/Favourites.jsx` | patient |
| `/admin/featured` | `frontend/src/pages/member3/AdminFeatured.jsx` | admin |

The "Favourites" link in the top menu and "Featured Pharmacies" in the admin menu are now enabled. The heart button is `frontend/src/components/FavouriteButton.jsx`; `frontend/src/lib/useFavourites.js` loads the patient's saved ids once per page and toggles them.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/featured.routes.js` |
| Controller | `backend/src/controllers/featured.controller.js` |
| Service | `backend/src/services/featured.service.js` |
| Validation | `backend/src/validators/member3.validators.js` (Module 3 block) |
| Models | `backend/src/models/FeaturedPharmacy.js`, `backend/src/models/Favourite.js` |
| Nearby integration | `backend/src/services/nearby.service.js` (featured first) |
| Registry | `backend/src/routes/features.js` (`featured`) |

## Run locally

Same as the other features. Use a **local** MongoDB and run `npm run seed` only against a local test database (`medfind_showcase` on 127.0.0.1), never the team's database: it deletes all documents in every collection it seeds.

```powershell
cd backend
$env:MONGODB_URI="mongodb://127.0.0.1:27017/medfind_showcase"
npm run seed       # local test database only
npm start
```

```powershell
cd frontend
npm run dev        # http://localhost:5173
```

## How to test

In the browser (demo password for every account: `DemoPass-123`):

1. Open `http://localhost:5173/`. The "Featured pharmacies" section shows Demo Pharmacy.
2. Log in as `admin@example.test` and open **Featured Pharmacies**. Demo Pharmacy is active; the Past tab shows an expired one.
3. Choose "Nearby Demo Pharmacy A" in the form, keep 7 days and press **Feature**. It now appears on the home page and at the top of `/nearby` with the "★ Featured" badge. Press **End now** to stop it.
4. Log in as `patient@example.test` and open **Favourites**: 2 pharmacies and 2 medicines. Press a heart on `/nearby` or `/medicines?q=seclo`, then check the Favourites page again.

With curl (the token comes from `POST /api/auth/login`):

```powershell
curl.exe "http://127.0.0.1:5000/api/featured/pharmacies"
curl.exe -H "Authorization: Bearer <admin token>" "http://127.0.0.1:5000/api/admin/featured/eligible"
curl.exe -H "Authorization: Bearer <patient token>" "http://127.0.0.1:5000/api/favourites"
```

## Demo data

Everything in the seed is fake and for development only. This feature adds to the shared seed:

- Two collected reservations and two reviews (5 and 4 stars) at Nearby Demo Pharmacy A by the fake reviewer accounts, so it has a 4.5 rating and can be featured live.
- Demo Pharmacy featured from 3 days ago until 11 days from the seed date, and one older, expired feature.
- The demo patient's favourites: Demo Pharmacy, Nearby Demo Pharmacy A, Napa 500 mg and Fexo 120.

## Known limitations

- Featured pharmacies are placed first in the Nearby results only; the medicine search results list medicines, not pharmacies, so they show the heart button but no featured ordering.
- The rating rule (4 stars, 1 review) is a constant in `featured.service.js` (`MIN_RATING`, `MIN_RATING_COUNT`).
- Ending a feature early is final; feature the pharmacy again to restart it.
