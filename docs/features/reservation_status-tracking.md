# Reservation Status Tracking

Module 2, Member 2 (Abdullah Al Zahur Rafi).

## What it does

- **Status flow:** a reservation request starts as **Pending**. The pharmacy owner moves it one step at a time:

  ```
  Pending -> Confirmed (availability confirmed) -> Ready for pickup -> Collected
  ```

  The other end states are **Rejected** (by the owner), **Cancelled** (by the patient) and **Expired** (pickup deadline passed).
- **Owner (reservation inbox):**
  - The inbox lists active reservations by pickup time, with counts for Pending, Confirmed, Ready for pickup and Collected today. It can be filtered by any status.
  - The owner can only advance a reservation to the next step. Skipping a step (for example Pending -> Collected) or going back returns 409.
  - **Confirm** checks that the item is still in the catalog and that the quantity fits the reservable stock. Reservable stock is reported stock minus units held by other Confirmed or Ready-for-pickup reservations.
  - **Reject** works only while the reservation is Pending or Confirmed. It needs a reason from the fixed list (`Out of stock`, `Prescription required`, `Invalid prescription`, `Pharmacy closed at pickup time`, `Other`) and takes an optional message of up to 500 characters.
  - Owners only see and change reservations of their own pharmacy.
- **Patient:**
  - "My reservations" has tabs All, Active, Completed and Cancelled (Cancelled includes Rejected and Expired), with counts.
  - The reservation page shows the current status, a 4-step timeline with the time of each step, the full history, the rejection reason if there is one, and the pickup details.
  - The patient can **cancel** while the reservation is Pending or Confirmed. Once it is Ready for pickup, cancelling returns 409.
  - A reservation with a successful online payment cannot be cancelled (409). The page shows a message to contact the pharmacy for a refund instead of the Cancel button. Cancelling an unpaid reservation also closes its open payment page, see [Online Payment](online_payment.md).
  - The reservation page shows the payment status, and a Pay button where paying is allowed. The owner's page shows the status only.
- **Stock:**
  - Confirmed and Ready-for-pickup reservations only **hold** stock, which lowers the reservable quantity shown to other patients.
  - **Collected** reduces the stock. In one MongoDB transaction the status becomes Collected, `collectedAt` is set, and the quantity is taken from the inventory batches that expire first (`inventory.service.consumeFEFO`). The catalog `stockQuantity` is recalculated from the batches.
  - The owner sees the batches used and the remaining stock.
  - Rejected, Cancelled and Expired reservations release their hold automatically. Batches are not touched.
- **Reviews:** a Collected reservation becomes reviewable by the patient through Pharmacy Reviews (`reviewed` is set there).
- **Notifications:** every status change creates an in-app notification. The patient is notified of Confirmed, Ready, Collected, Rejected and Expired. The owner is notified of a cancellation. Confirmed, Ready, Rejected and Expired are also emailed ([Email Notifications](email_notifications.md)).

### Expiry

A node-cron job, `reservationExpiry`, runs every 5 minutes. It expires **every active reservation (Pending, Confirmed or Ready for pickup)** whose `pickupDeadline` has passed, not only Confirmed ones. The deadline is the pickup time plus `RESERVATION_PICKUP_GRACE_MINUTES` (default 120).

- A history entry "Pickup deadline passed" is added and the patient is notified.
- If an owner tries to advance a reservation after its deadline, it is expired on the spot and the request returns 409.
- Set `CRON_ENABLED=false` to turn the job off. An admin can also run it on demand with `POST /api/admin/reservations/expire-overdue`.

## API

All paths are under `/api`.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/reservations/my` | patient | Own reservations. Query: `tab=all\|active\|completed\|cancelled`, `page`, `limit`. Returns `counts`, `reservations`, `pagination` |
| GET | `/reservations/:id` | patient (own), owner (own pharmacy), admin | Details, `timeline` (`steps`, `terminal`), `history`, `canCancel`, `cancelBlockedReason`, `payment`, `rejection`. Owners also get `patient`, `yourStock` and `nextStatus` |
| PATCH | `/reservations/:id/cancel` | patient (own) | Body: optional `reason` (max 200). Only while Pending or Confirmed, and only if nothing is paid online |
| GET | `/owner/reservations` | owner | Inbox. Query: `status` (any status; default: all active), `page`, `limit`. Returns `counts` (`pending`, `confirmed`, `readyForPickup`, `collectedToday`) |
| PATCH | `/owner/reservations/:id/status` | owner | Body: `status` (`Confirmed`, `ReadyForPickup` or `Collected`, which must be the next step), optional `note`. Collected also returns `consumedBatches` and `remainingStock` |
| PATCH | `/owner/reservations/:id/reject` | owner | Body: `reason` (from the list above), optional `message`. Only while Pending or Confirmed |
| POST | `/admin/reservations/expire-overdue` | admin | Runs the expiry job now. Returns `expiredCount` and `codes` |

Errors: 400 for validation errors (unknown status, missing or unknown rejection reason); 401 without a token; 403 for the wrong role or someone else's reservation; 404 for an unknown reservation, or one at another pharmacy (owner routes); 409 for an invalid transition, cancelling or rejecting in the wrong status, cancelling a paid reservation, insufficient stock to confirm, or a reservation whose deadline has passed.

## Pages

| Route | File | Access |
|---|---|---|
| `/reservations` | `frontend/src/pages/member2/MyReservations.jsx` | patients |
| `/reservations/:id` | `frontend/src/pages/member2/ReservationTimeline.jsx` | patients: status, timeline, cancel, "Write a review" once Collected |
| `/owner/reservations` | `frontend/src/pages/member2/OwnerInbox.jsx` | owners |
| `/owner/reservations/:id` | `frontend/src/pages/member2/OwnerReservationDetail.jsx` | owners: advance status, reject with reason |

The request-submitted page (`/reservations/:id/submitted`, Medicine Details & Reservation Request) uses `GET /reservations/:id` from this feature. The header menu ("My reservations") and the owner menu ("Reservations") link to these pages. `/owner` still opens the Medicine Catalog.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/reservationStatus.routes.js` |
| Controller | `backend/src/controllers/reservationStatus.controller.js` |
| Service | `backend/src/services/reservationStatus.service.js` |
| Validation | `backend/src/validators/member2.validators.js` (Feature 2 section) |
| Expiry job | `backend/src/jobs/index.js` (`reservationExpiry`, uses `node-cron`); started by `backend/server/all.js` |
| Model | `backend/src/models/Reservation.js` (`statusHistory`, `rejection`, `consumedBatches`, `collectedAt`; already on `main`) |
| Stock | `backend/src/services/inventory.service.js` (`reservableQuantity`, `consumeFEFO`; already on `main`) |
| Transaction | `backend/src/services/transaction.js` (already on `main`) |
| Registry | `backend/src/routes/features.js` (`reservationStatus`; member 2 job `reservationExpiry`) |

## Run locally

Use a **local** MongoDB. Run `npm run seed` only against a local test database (`medfind_showcase` on 127.0.0.1), never the team's database: it deletes all documents in the users, pharmacies, mastermedicines, catalogitems, counters, notifications, pricehistories, inventorybatches, reservations, searchlogs and reviews collections.

Marking a reservation Collected uses a transaction, which needs a replica set. A default local install is a standalone server, so start a temporary single-node replica set on another port, for example:

```powershell
mkdir $env:TEMP\medfind-rs
& "C:\Program Files\MongoDB\Server\<version>\bin\mongod.exe" --replSet rs0 --port 27018 --bind_ip 127.0.0.1 --dbpath $env:TEMP\medfind-rs
# in another terminal, once: mongosh --port 27018 --eval "rs.initiate()"
```

The commands below set the connection only for the current terminal. Variables already set in the shell take precedence over `backend/.env`. Leaving the Cloudinary variables empty keeps test uploads on local disk (`backend/uploads`).

PowerShell:

```powershell
cd backend
npm install
$env:MONGODB_URI="mongodb://127.0.0.1:27018/medfind_showcase?replicaSet=rs0"; $env:JWT_SECRET="any-long-random-string"
$env:CLOUDINARY_CLOUD_NAME=""; $env:CLOUDINARY_API_KEY=""; $env:CLOUDINARY_API_SECRET=""
npm run seed       # local test database only, never the team's database
npm start          # http://127.0.0.1:5000/api/health lists reservationStatus; the log shows "[cron] scheduled job: reservationExpiry"
```

Frontend, in a second terminal:

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to http://127.0.0.1:5000
```

## How to test

Demo accounts (fake, password `DemoPass-123`): `patient@example.test`, `owner@example.test` (Demo Pharmacy), `admin@example.test`, and `pending.owner@example.test` (another pharmacy, for the "not your reservation" check).

In the app:

1. Log in as `patient@example.test` and open **My reservations**. The tabs show R-1001 to R-1003 and R-1006 to R-1012 (see Demo data). Open `R-1007` to see the rejection reason, and `R-1006` to see that it cannot be cancelled.
2. Reserve Moxacil 500 (or cancel `R-1001` and reserve Napa again). The "Request sent" page loads with the new code.
3. Log in as `owner@example.test` and open **Reservations**. Open `R-1002` (Fexo 120 x 5, Confirmed), then click **Mark ready for pickup** and **Mark as collected**. The page shows the batches used, and Fexo 120 stock drops from 15 to 10 in the catalog.
4. Reject a Pending request. The reason is required.
5. Log in as the patient again: `R-1002` is Collected and the timeline is complete. **Write a review** offers `R-1002`.

With curl (PowerShell `curl.exe`; get a token from `POST /api/auth/login`):

```powershell
curl.exe http://127.0.0.1:5000/api/owner/reservations -H "Authorization: Bearer <owner token>"
curl.exe -X PATCH http://127.0.0.1:5000/api/owner/reservations/<id>/status -H "Authorization: Bearer <owner token>" -H "Content-Type: application/json" -d '{\"status\":\"ReadyForPickup\"}'
curl.exe -X PATCH http://127.0.0.1:5000/api/owner/reservations/<id>/reject -H "Authorization: Bearer <owner token>" -H "Content-Type: application/json" -d '{\"reason\":\"Out of stock\",\"message\":\"Back next week\"}'
curl.exe -X PATCH http://127.0.0.1:5000/api/reservations/<id>/cancel -H "Authorization: Bearer <patient token>" -H "Content-Type: application/json" -d '{}'
curl.exe -X POST http://127.0.0.1:5000/api/admin/reservations/expire-overdue -H "Authorization: Bearer <admin token>"
```

Expected: a skipped step (Pending -> Collected) returns 409; a reject without a reason returns 400; cancelling `R-1006` (Ready for pickup) returns 409; `pending.owner@example.test` changing a Demo Pharmacy reservation returns 404.

To test expiry, move a deadline into the past in the local database, then run the job:

```powershell
mongosh "mongodb://127.0.0.1:27018/medfind_showcase?replicaSet=rs0" --eval "db.reservations.updateOne({code:'R-1006'},{`$set:{pickupDeadline:new Date(Date.now()-60000)}})"
```

`expire-overdue` then returns `expiredCount: 1` with `R-1006`. The reservation is Expired, the patient gets a notification, and Fenadin 120's reservable quantity (`GET /api/medicines/<medicineId>/pharmacies/<pharmacyId>/availability`) goes back from 36 to 40.

## Demo data

Everything in the seed is fake and for development only. Reservations at Demo Pharmacy:

| Code | Patient | Medicine | Status | Notes |
|---|---|---|---|---|
| `R-1001` | demo patient | Napa x 10 | Pending | |
| `R-1002` | demo patient | Fexo 120 x 5 | Confirmed | Holds 5, so 10 of 15 Fexo 120 are reservable |
| `R-1003` | demo patient | Napa x 10 | Collected | Not reviewed yet (Pharmacy Reviews) |
| `R-1004`, `R-1005` | reviewer patients | Fexo 120, Napa | Collected | Already reviewed |
| `R-1006` | demo patient | Fenadin 120 x 4 | Ready for pickup | Holds 4, so 36 of 40 Fenadin 120 are reservable |
| `R-1007` | demo patient | Seclo 20 x 2 | Rejected | Reason: Out of stock, with a message |
| `R-1008` | demo patient | Fexo 120 x 3 | Cancelled | Cancelled by the patient; holds nothing |

`R-1009` to `R-1012` are more finished reservations, described in [Reservation History & Reorder](reservation_history-reorder.md).

Codes come from the shared reservation counter, so new requests continue at `R-1013`. Because `R-1001`, `R-1002` and `R-1006` are active, the demo patient cannot reserve Napa, Fexo 120 or Fenadin 120 again until they are finished.
