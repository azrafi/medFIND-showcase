# Medicine Search & Filter

Module 1, Member 3 (Abdullah Al Muqit).

## What it does

- **Search with suggestions:** while a visitor types a brand or generic name (2+ characters), a dropdown shows matching generic names (with how many brands they have) and brand names. Brands that start with the typed text come first.
  - Choosing a brand opens that medicine's details page.
  - Choosing a generic name, or pressing Enter, opens the search results.
- **Search results:** each result shows the brand, generic name, manufacturer, dosage form, strength, a prescription badge, the per-unit price range and how many verified pharmacies list it.
  - Results can be sorted by relevance, lowest price, highest price, most pharmacies or name.
  - Results are paginated (10 per page).
- **Filters:** dosage form, strength, manufacturer, price range (per unit) and "in stock only". The filter sidebar shows the options that exist for the current query, with counts.
  - Applied filters live in the URL, so a results page can be reloaded or shared.
  - Each applied filter shows as a chip that can be removed.
- **No results found:** a clear message, buttons to clear the filters or search again, and popular searches to try.
- **Popular searches:** shown on the home page. Every first-page search is counted, and the most frequent terms are listed. When too few searches have been logged, the list is filled up with the most widely listed medicines.
- Only verified, non-suspended pharmacies count towards prices and pharmacy counts. Every results page shows a disclaimer that availability and prices are reported by pharmacies.

## API

All paths are under `/api`. All endpoints are public (no login needed).

| Method | Path | Description |
|---|---|---|
| GET | `/search/suggestions` | Partial-match suggestions. Query: `q` (required, 2-100 characters), `limit` (1-20, default 8) |
| GET | `/search/medicines` | Search results. Query: `q`, `dosageForm`, `strength`, `manufacturer` (comma-separated lists, OR within a filter), `minPrice`, `maxPrice`, `inStock=true`, `sort=relevance\|name\|price_asc\|price_desc\|pharmacies`, `page`, `limit` (max 50) |
| GET | `/search/filters` | Filter options with counts for a query: dosage forms, strengths, manufacturers and the price range. Query: `q` |
| GET | `/search/popular` | Popular search terms. Query: `limit` (1-20, default 6) |

Validation errors return 400, for example `q` shorter than 2 characters on suggestions, an unknown `dosageForm`, or `minPrice` greater than `maxPrice`.

## Pages

| Route | File | Access |
|---|---|---|
| `/` | `frontend/src/pages/member3/Home.jsx` | everyone |
| `/medicines` | `frontend/src/pages/member3/SearchResults.jsx` | everyone |

The search box with suggestions is `frontend/src/components/MedicineSearchBox.jsx`. These pages replace the `MedicineListStub.jsx` placeholder that `main` used for `/` and `/medicines`.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/search.routes.js` |
| Controller | `backend/src/controllers/search.controller.js` |
| Service | `backend/src/services/search.service.js` |
| Validation | `backend/src/validators/member3.validators.js` |
| Model | `backend/src/models/SearchLog.js` (popular searches) |
| Registry | `backend/src/routes/features.js` (`search`) |

## Run locally

Use a **local** MongoDB. Run `npm run seed` only against a local test database (`medfind_showcase` on 127.0.0.1), never the team's database: it deletes all documents in the users, pharmacies, mastermedicines, catalogitems, counters, notifications and searchlogs collections.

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

With the backend running on port 5000:

```powershell
curl.exe "http://127.0.0.1:5000/api/search/suggestions?q=na"
curl.exe "http://127.0.0.1:5000/api/search/medicines?q=paracetamol&sort=price_asc"
curl.exe "http://127.0.0.1:5000/api/search/medicines?q=para&dosageForm=Tablet&inStock=true"
curl.exe "http://127.0.0.1:5000/api/search/medicines?minPrice=5&maxPrice=10"
curl.exe "http://127.0.0.1:5000/api/search/filters?q=paracetamol"
curl.exe "http://127.0.0.1:5000/api/search/popular"
curl.exe "http://127.0.0.1:5000/api/search/medicines?q=zzzz"        # no results message
curl.exe "http://127.0.0.1:5000/api/search/suggestions?q=n"         # 400: q too short
```

In the browser: open `http://localhost:5173`, type `na` in the search box, pick a suggestion or press Enter, then try the filters, the sort menu and the filter chips. Search for `zzzz` to see the no-results page.

## Demo data

Everything in the seed is fake and for development only. This feature adds to the shared seed:

- One more medicine, Zimax 500 (azithromycin, prescription only). The filters also use the extra medicines from the Medicine Catalog Management seed (Ace, Napa Extra, Napa Syrup, Fenadin 120, Alatrol, Orsaline-N and others).
- Demo Pharmacy listings for Napa Extra, Napa Syrup and Fenadin 120 (Ace and Alatrol are listed by the catalog seed). Napa Syrup is listed but out of stock. Zimax 500 is not listed, so it shows "0 pharmacies list this".
- Six popular-search entries (Napa, Seclo 20, Fexo 120, Ace, Alatrol, Orsaline).

## Known limitations

- "View details" on a result, and choosing a brand suggestion, open `/medicines/:id`, Member 2's Medicine Details page.
- With only one demo pharmacy, the price range of each result is a single price. The range becomes meaningful once more pharmacies list the same medicine.
- The search matches brand and generic names with a case-insensitive partial match. It does not correct spelling.
