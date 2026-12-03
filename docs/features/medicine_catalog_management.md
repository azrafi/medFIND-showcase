# Medicine Catalog Management

Module 1, Member 1 (Audrija Chowdhury).

## What it does

Pharmacy owners build and maintain the list of medicines their pharmacy sells.

- **View the catalog:** a table of the pharmacy's medicines with strength/form, price, stock, stock status and "last updated" time.
  - Search by brand or generic name.
  - Status tabs: All (with count), In stock, Low stock, Out of stock. Low stock = at or below the item's minimum stock level.
  - 10 medicines per page.
- **Add a medicine:** the owner searches the platform-wide **master medicine list** (brand, generic, manufacturer, strength, dosage form), picks one and sets their own selling price, stock quantity and minimum stock level.
  - Medicines already in the catalog are shown as "In catalog" and can't be picked again (the API returns 409).
  - Adding a medicine that was removed earlier reactivates the same catalog entry.
- **Edit a medicine:** change price, stock quantity or minimum stock level. Master-list fields can't be edited. A live preview shows what customers will see.
- **Remove a medicine:** after a confirmation dialog the medicine is hidden from customers (soft delete). Existing reservations keep their own snapshot and are not affected.
- **Rules enforced:**
  - Every add, edit and remove sets "last updated" to now; customers see this time.
  - Every price change is recorded in the price history.
  - Only the logged-in **owner** of a pharmacy can see or change its catalog. No login gives 401, another role gives 403, and another pharmacy's item gives 404.
  - Stock is backed by the shared stock engine (`inventory.service.js`): an increase is stored as an undated stock-adjustment batch, a decrease removes stock earliest-expiring batch first (FEFO). The same engine reduces stock automatically when a reservation is marked as collected (`consumeFEFO`).

## API

All paths are under `/api`. Every endpoint requires `Authorization: Bearer <token>` of a user with role **owner** who has registered a pharmacy.

| Method | Path | Description |
|---|---|---|
| GET | `/master-medicines` | Master list for "Add medicine". Query: `search`, `page`, `limit`. Each medicine has `alreadyInCatalog` |
| GET | `/owner/catalog` | Catalog list. Query: `search`, `status=all\|in_stock\|low_stock\|out_of_stock`, `page`, `limit`. Returns `counts`, `items`, `pagination` |
| POST | `/owner/catalog` | Add: `{ masterMedicineId, price, stockQuantity, minStockLevel? }` → 201. Duplicate → 409, invalid data → 400 |
| GET | `/owner/catalog/:itemId` | One catalog medicine (edit page) |
| PATCH | `/owner/catalog/:itemId` | Edit any of `{ price, stockQuantity, minStockLevel }` (at least one; unknown fields → 400) |
| DELETE | `/owner/catalog/:itemId` | Remove (soft delete) |
| GET | `/owner/catalog/:itemId/price-history` | Price changes of one medicine, newest first |

## Pages

| Route | File | Figma |
|---|---|---|
| `/owner/catalog` | `frontend/src/pages/member1/CatalogList.jsx` | 1.1 Medicine Catalog List, 1.4 Remove Medicine Confirm (modal) |
| `/owner/catalog/add` | `frontend/src/pages/member1/AddMedicine.jsx` | 1.2 Add Medicine From Master List |
| `/owner/catalog/:id/edit` | `frontend/src/pages/member1/EditMedicine.jsx` | 1.3 Edit Catalog Medicine |

All three are inside the owner panel (`RequireRole(['owner'])` + `PanelLayout`). A patient or visitor who opens them is sent to their own home page or the login page. `/owner` opens the catalog.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/catalog.routes.js` |
| Controller | `backend/src/controllers/catalog.controller.js` |
| Service | `backend/src/services/catalog.service.js` |
| Validation | `backend/src/validators/member1.validators.js` |
| Models | `backend/src/models/PriceHistory.js`, `backend/src/models/InventoryBatch.js` (plus the shared `CatalogItem` and `MasterMedicine`) |
| Stock engine | `backend/src/services/inventory.service.js` (replaces the showcase stub; `heldQuantity` still returns 0 until a `Reservation` model is registered) |
| Transactions | `backend/src/services/transaction.js` |
| Registry | `backend/src/routes/features.js` (`catalog`), `backend/src/models/index.js` |
| Frontend | `frontend/src/components/OwnerGate.jsx` (shown when an owner has not registered a pharmacy) |

## Run locally

Use a **local** MongoDB that runs as a **replica set** (adding and editing catalog items uses transactions). `npm run seed` deletes all documents in the users, pharmacies, mastermedicines, catalogitems, counters, notifications, pricehistories and inventorybatches collections, so never point it at a shared database.

PowerShell (variables set in the shell take precedence over `backend/.env`):

```powershell
cd backend
npm install
$env:MONGODB_URI="mongodb://127.0.0.1:27017/medfind_showcase?replicaSet=rs0"; $env:JWT_SECRET="any-long-random-string"
npm run seed
npm start          # http://127.0.0.1:5000/api/health
```

Frontend, in a second terminal:

```powershell
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to http://127.0.0.1:5000
```

## Demo data

Everything in the seed is fake and for development only.

| Account | Email | Password |
|---|---|---|
| Pharmacy owner (Demo Pharmacy) | `owner@example.test` | `DemoPass-123` |
| Patient (to show that patients can't open the catalog) | `patient@example.test` | `DemoPass-123` |

Demo Pharmacy's catalog has 13 medicines (two pages):
- In stock: Napa (Tk 1.20, 300), Moxacil 500, Ace Syrup, Monas 10, Alatrol, Maxpro 20, Sergel 20, Azithrocin 500, Orsaline-N.
- Low stock: Fexo 120 (15, minimum 20), Ace (8, minimum 30).
- Out of stock: Seclo 20, Losectil 20.

Napa Extra, Napa Syrup, Napa Extend, Fenadin 120 and Ventolin Inhaler are in the master list but **not** in the catalog, so they can be added during the demo (search "napa"). Napa has a price history of Tk 1.00 → Tk 1.20.

## How to test

1. Log in as the owner. You land on **Medicine catalog**: 13 medicines, counts on the tabs, page 2 has 3 more.
2. Click **Low stock** / **Out of stock**, and search "seclo".
3. **+ Add medicine** → search "napa" → Napa shows "In catalog"; pick Napa Extra, enter price 2.50, stock 100, minimum 20 → **Add to catalog**. It appears at the top, "Updated just now".
4. **Edit** Napa → set price 1.30 and stock 340 → the preview updates → **Save changes**. Price, stock and "last updated" change. `GET /api/owner/catalog/<id>/price-history` now shows 1.20 → 1.30.
5. **Remove** Napa Extra → confirm → it disappears; add it again and it comes back.
6. Errors: price 0 or negative stock is blocked in the form and rejected by the API with 400; log in as the patient and open `/owner/catalog`, which redirects away (API: 403).

## Known limitations

- "Stock is reduced automatically when a reservation is marked as collected" runs in Reservation Status Tracking (Member 2, Module 2), which is not on this branch. The stock engine side (`consumeFEFO`) is included and ready.
- The master medicine list is maintained by admins, but there is no admin screen for it yet; it is filled by the seed.
- Customers only see a pharmacy's catalog after an admin verifies the pharmacy (Member 4's feature). The demo pharmacy is seeded as Verified.
- The owner sidebar also links to Dashboard, Pharmacy Profile, Stock & Expiry, Reservations and Complaints; those pages belong to other features and show "Page not found" on this branch.
