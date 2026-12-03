# Stock & Expiry Tracking

Module 3, Member 1 (Audrija Chowdhury). Built on top of Medicine Catalog Management (`feature/medicine_catalog_management`), which provides the stock engine and the `InventoryBatch` model.

## What it does

Pharmacy owners record every delivery as a **batch** with its own batch number, quantity and expiry date.

- **Stock overview:** summary cards (medicines tracked, available units, batches expiring in 30 days, expired batches) and one row per catalog medicine with available stock, number of batches, earliest expiry and status. Search by brand or generic name.
- **Add stock batch:** pick a catalog medicine, enter batch number, quantity received, expiry date and optionally manufacturing date and purchase price. A preview shows the new available stock before saving.
- **Medicine batches:** all batches of one medicine in the order they will be used, with time left and status (Good, Expiring soon, Expired, No expiry). Cards show available stock, expired units (not counted) and the **next batch to use**. Batches can be edited or removed.
- **Expiry inventory:** tabs for batches expiring within 30, 60 or 90 days, and already expired, with counts.
- **Rules enforced:**
  - Only **non-expired** batches count as available stock; the catalog's stock number is recalculated after every batch change.
  - Stock is used **earliest-expiring batch first (FEFO)**: by catalog stock decreases, by the dispense endpoint, and by reservations marked Collected (`consumeFEFO`).
  - Expired stock can't be added (expiry must be in the future), the manufacturing date must be before the expiry date and not in the future, and batch numbers are unique per medicine (409).
  - An hourly job (`stockRefresh`, node-cron, Asia/Dhaka) recounts stock so batches that expired overnight stop counting.
  - Only the logged-in **owner** can see or change their pharmacy's batches (401 / 403 / 404 as in the catalog).

## API

All paths are under `/api`. Every endpoint requires an **owner** token.

| Method | Path | Description |
|---|---|---|
| GET | `/owner/stock/overview` | Summary cards + rows. Query: `search` |
| POST | `/owner/stock/batches` | Add: `{ catalogItemId, batchNumber, quantity, expiryDate, manufacturingDate?, purchasePrice? }` → 201 with new available stock |
| GET | `/owner/stock/items/:itemId/batches` | Batches in FEFO order, `availableStock`, `expiredUnits`, `nextBatchToUse`. Query: `includeDepleted=true` |
| PATCH | `/owner/stock/batches/:batchId` | Edit any of `batchNumber`, `quantity`, `manufacturingDate`, `expiryDate`, `purchasePrice` |
| DELETE | `/owner/stock/batches/:batchId` | Remove a batch; stock is recalculated |
| GET | `/owner/stock/expiry` | Query: `window=30\|60\|90\|expired` (default 30). Returns counts for every window and the batches of the chosen one |
| POST | `/owner/stock/items/:itemId/dispense` | Counter sale `{ quantity, note? }`: removes stock FEFO and returns which batches were used. Not enough non-expired stock → 409 |

## Pages

| Route | File | Figma |
|---|---|---|
| `/owner/stock` | `frontend/src/pages/member1/StockOverview.jsx` | 2.1 Stock Overview |
| `/owner/stock/add-batch` | `frontend/src/pages/member1/AddBatch.jsx` | 2.2 Add Stock Batch |
| `/owner/stock/:itemId/batches` | `frontend/src/pages/member1/MedicineBatches.jsx` | 2.3 Medicine Batches |
| `/owner/stock/expiry` | `frontend/src/pages/member1/ExpiryInventory.jsx` | 2.4 Expiry Inventory |

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/stock.routes.js` |
| Controller | `backend/src/controllers/stock.controller.js` |
| Service | `backend/src/services/stock.service.js` (uses `inventory.service.js` from the catalog feature) |
| Validation | `backend/src/validators/member1.validators.js` (stock section) |
| Job | `backend/src/jobs/index.js` (`stockRefresh`), started by `backend/server/all.js` |
| Registry | `backend/src/routes/features.js` (`stock`, `MEMBERS[1].jobs`) |
| Dependency | `node-cron` in `backend/package.json` |

## Run locally

Same as Medicine Catalog Management: a **local** MongoDB replica set only (`npm run seed` deletes the seeded collections).

```powershell
cd backend
npm install
$env:MONGODB_URI="mongodb://127.0.0.1:27017/medfind_showcase?replicaSet=rs0"; $env:JWT_SECRET="any-long-random-string"
npm run seed
npm start
```

Frontend: `cd frontend`, `npm install`, `npm run dev` → http://localhost:5173.

## Demo data

Log in as the fake owner `owner@example.test` / `DemoPass-123`. Expiry dates are relative to the day you seed.

| Medicine | Batches | Available |
|---|---|---|
| Napa | NP-2411 (120, ~48 days), NP-2412 (200, ~2.5 years), NP-2409 (20, ~3 months), NP-2301 (60, **expired**) | 340 |
| Seclo 20 | SC-2201 (25, **expired**) | 0 |
| Losectil 20 | LS-2210 (12, **expired**) | 0 |
| Fexo 120 | FX-2405 (15, ~55 days) | 15 |
| Ace Syrup | AS-2203 (60, ~27 days) | 60 |
| Monas 10 | MN-2310 (40, ~85 days), MN-2402 (55, ~13 months) | 95 |
| Sergel 20 | SG-2306 (45, ~12 days) | 45 |
| Azithrocin 500 | AZ-2311 (30, ~18 days) | 30 |

Other catalog medicines have one undated stock-adjustment batch (`ADJ-STOCK`). Expiry inventory: 3 within 30 days, 5 within 60, 6 within 90, 3 expired.

## How to test

1. **Stock & Expiry** in the sidebar: cards show 13 medicines tracked, 3 expiring in 30 days, 3 expired batches. Napa shows 340 available, 4 batches.
2. **Batches** on Napa: NP-2411 is first and is the "next batch to use"; NP-2301 is Expired and not counted (60 expired units).
3. **+ Add batch** on Napa: batch NP-2501, quantity 200, expiry next year → saved; available stock becomes 540 and the catalog shows 540 with "Updated just now".
4. Try batch NP-2411 again (409), an expiry date in the past (400) or a manufacturing date after expiry (400).
5. **Edit** a batch quantity or **Remove** a batch: available stock is recalculated.
6. **View expiry inventory**: switch between 30 / 60 / 90 days / Expired; **Open batches** goes to that medicine.
7. FEFO via the API: `POST /api/owner/stock/items/<Napa item id>/dispense` with `{ "quantity": 130 }` uses NP-2411 (120) then NP-2409 (10).

## Known limitations

- Low-stock and expiry **alerts** (dashboard alerts, emails, resolve) are Member 4's feature and not on this branch; the hourly job here only recounts stock. The sidebar's "Alerts" item stays disabled.
- Reservations that reduce stock on collection arrive with Member 2's Reservation Status Tracking.
- The dispense endpoint has no page; use Postman or the API.
