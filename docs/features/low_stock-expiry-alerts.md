# Low-Stock & Expiry Alerts

Module 3, Member 4 (Md Didarul Islam Nayan).

Pharmacy owners set a minimum stock level for each medicine. The system raises dashboard alerts when stock falls to that level, when a batch is close to expiry, or when a batch has expired, and the owner marks alerts as resolved.

## What it does

- **Alert types:**
  - **Low stock**: an active catalog item whose stock (non-expired batches, from Stock & Expiry Tracking) is at or below its minimum level. One alert per medicine.
  - **Near expiry**: a batch with units left that expires within `ALERT_NEAR_EXPIRY_DAYS` (default 30). One alert per batch.
  - **Expired**: a batch with units left whose expiry date has passed. One alert per batch.
- **How alerts are created:** `scanAlerts()` checks every item and batch. It runs **every hour** (node-cron job `stockAlerts`, minute 10, after Member 1's stock refresh) and **each time the owner opens the Alerts page**, so the page is always current. It never edits other features' code: it only reads `CatalogItem` and `InventoryBatch`.
- **No duplicates:** only one **open** alert per (item, batch, type), enforced by an atomic upsert and a partial unique index (`resolved: false`). Running the scan again creates nothing new.
- **Resolving:**
  - The owner can resolve near-expiry and expired alerts at any time, with an optional note. A resolved expiry alert never comes back for the same batch; when a near-expiry batch later expires, a new **Expired** alert is raised.
  - A low-stock alert **cannot** be resolved while stock is still low (409). It closes by itself (`resolvedBy: system`) once stock is above the minimum again, after a restock or a lower minimum.
  - Open batch alerts also close by themselves when the batch is emptied or deleted.
- **Minimum stock levels:** a table of the owner's medicines with current stock and minimum level. Saving a new minimum runs the scan at once, so the low-stock alert appears or disappears immediately.
- **Notifications:** each scan sends the owner **one** in-app notification (type `stock_alert`) listing the new alerts. An email is sent as well only if `EMAIL_STOCK_ALERTS=true` (default `false`).

## API

All paths are under `/api`.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/owner/alerts?status=open\|resolved\|all&type=&page=&limit=` | Owner | Runs the scan for this pharmacy, then lists alerts with counts (open, lowStock, nearExpiry, expired, resolved) |
| PATCH | `/owner/alerts/:id/resolve` | Owner | Body `{ note? }`. 404 not this pharmacy's alert; 409 already resolved; 409 low stock still below minimum |
| GET | `/owner/alerts/stock-levels?search=` | Owner | Medicines with stock, minimum level and status (low first) |
| PATCH | `/owner/alerts/stock-levels/:itemId` | Owner | Body `{ minStockLevel }` (whole number 0-100000). 404 if not in this catalog |
| POST | `/admin/alerts/scan` | Admin | Runs the hourly scan now for all pharmacies; returns `{ created, autoResolved, pharmaciesNotified }` |

## Pages

| Route | File | Who |
|---|---|---|
| `/owner/alerts` (tab **Alerts**) | `frontend/src/pages/member4/OwnerAlerts.jsx` | Owner: stat cards, open / resolved / type filters, **Mark as resolved** dialog |
| `/owner/alerts` (tab **Minimum stock levels**) | same file | Owner: search, edit and save the minimum per medicine |

The **Alerts** item in the owner sidebar (`components/layouts.jsx`) is now enabled.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/alert.routes.js` |
| Controller | `backend/src/controllers/alert.controller.js` |
| Service | `backend/src/services/alert.service.js` (`scanAlerts`, `listAlerts`, `resolveAlert`, `listStockLevels`, `setMinStockLevel`) |
| Validation | `backend/src/validators/member4.validators.js` (Feature 3 section) |
| Model | `backend/src/models/Alert.js`; uses `CatalogItem.minStockLevel` and `InventoryBatch` from Member 1 |
| Job | `backend/src/jobs/index.js` (`stockAlerts`), started by `server/all.js` |
| Config | `ALERT_NEAR_EXPIRY_DAYS` in `.env` → `config/env.js` (`alerts.nearExpiryDays`) |
| Registry | `backend/src/routes/features.js` (`alerts`) |

## How to test

Seed a **local** test database (see `RUN.md`), start the backend and frontend, and log in as `owner@example.test` (password `DemoPass-123`).

1. Open **Alerts**: 10 open alerts. Low stock: Fexo 120 (15 of 20), Ace (8 of 30), Seclo 20, Losectil 20, Napa Syrup. Near expiry: Sergel 20, Azithrocin 500, Ace Syrup. Expired: SC-2201, LS-2210. The **Resolved** tab has NP-2301, resolved by the owner.
2. Click **Mark as resolved** on Fexo 120: the dialog shows "Stock is still below the minimum (15 of 20)".
3. Resolve the Sergel 20 alert with a note. It moves to **Resolved** and does not come back on reload.
4. Open **Minimum stock levels**, set Fexo 120 to 10 and save. Back on **Alerts**, the Fexo alert is gone, and the **Resolved** tab shows it "resolved by the system". Set it back to 20 and the alert returns.

With curl (PowerShell), log in first and copy the `token`:

```powershell
curl.exe -X POST http://127.0.0.1:5000/api/auth/login -H "Content-Type: application/json" -d '{\"email\":\"owner@example.test\",\"password\":\"DemoPass-123\"}'
curl.exe "http://127.0.0.1:5000/api/owner/alerts?status=open" -H "Authorization: Bearer <token>"
```

Expected: a patient token returns 403, no token returns 401, `status=x` returns 400, and resolving the Fexo 120 alert returns 409.

## Demo data

The seed doesn't insert alerts. It runs the real `scanAlerts()` over Member 1's demo stock and batches, then marks the expired batch NP-2301 as resolved by the owner, so the Resolved tab has an example. The seed clears the `alerts` collection.

## Known limitations

- Alerts are in-app only by default, because the hourly scan could use up the monthly email quota. See [Email Notifications](email_notifications.md).
- The scan runs hourly and when the owner opens the Alerts page. A stock change elsewhere shows up at the next of those, not instantly.
