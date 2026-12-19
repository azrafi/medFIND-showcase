# Reservation History & Reorder

Module 3, Member 2 (Abdullah Al Zahur Rafi).

Patients see their finished reservations with the pharmacy, medicine, quantity, prices and final status, and can send the same request again after checking the current price and stock. Pharmacy owners see the finished reservations of their own pharmacy.

## What it does

- **History (patient and owner):**
  - Lists finished reservations only: **Collected**, **Rejected**, **Cancelled** and **Expired**. Active ones stay in "My reservations" and the owner inbox, which work as before.
  - Can be filtered by status and by pickup date (`from` and `to`, both days included, Bangladesh time). The newest pickup comes first, 10 per page.
  - Prices are the ones saved when the request was made (`unitPrice` and `totalPrice` on the reservation), so a later price change does not alter history.
  - Patients see only their own reservations. Owners see only their own pharmacy's, with the patient's name and phone.
- **Reorder (patient):**
  - **Reorder** opens a dialog that checks the pharmacy's current price and stock. It is filled in with the old quantity, tomorrow's date and the old pickup time, so a normal reorder is one click and one confirmation.
  - The dialog tells the patient if the **price has changed** or if there is **less stock** than the old quantity. In that case it suggests the quantity that can still be reserved.
  - If the order cannot be repeated, the dialog says why: the medicine is out of stock, the patient already has an active reservation for it at that pharmacy, the pharmacy no longer lists it, or the pharmacy is no longer verified.
  - The request goes through `createReservation` from [Medicine Details & Reservation Request](medicine_details-reservation_request.md), so all its rules apply: verified pharmacy, reservable quantity, one active reservation per medicine per pharmacy, pickup time and prescription.
  - Prescription-only medicines need a **new** prescription image. The old one is not reused.
  - The browser sends the price the patient saw (`expectedUnitPrice`). If the pharmacy has changed it since, the request is refused (409), nothing is created, and the dialog shows the new price.
  - The result is a new **Pending** reservation at the current price. The old reservation is not changed.

## API

All paths are under `/api`.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/reservation-history` | patient | Own finished reservations. Query: `status=Collected\|Rejected\|Cancelled\|Expired`, `from`, `to` (`YYYY-MM-DD`), `page`, `limit` (max 50). Returns `counts`, `reservations`, `pagination` |
| GET | `/reservation-history/:id/reorder` | patient (own) | Reorder check, creates nothing. Returns `previous`, `current`, `priceChanged`, `priceDifference`, `stockIsLower`, `suggestedQuantity`, `prescriptionRequired`, `activeReservation`, `canReorder`, `blockedReason` |
| POST | `/reservation-history/:id/reorder` | patient (own) | Sends the new request. JSON or form-data: `quantity`, `pickupDate`, `pickupTime`, `expectedUnitPrice`, optional `note`, `prescription` (image). Returns 201 with the same data as `POST /reservations` |
| GET | `/owner/reservation-history` | owner | Finished reservations of the owner's pharmacy. Same query and data, plus `patient` (`name`, `phone`) |

`counts` follow the date range but not the status filter, so the status tabs always show how many there are.

The path is `/reservation-history`, not `/reservations/history`, because `GET /reservations/:id` would treat "history" as a reservation id.

Errors: 400 for validation errors (unknown status, impossible date, `from` after `to`, missing prescription, bad pickup time); 401 without a token; 403 for the wrong role or someone else's reservation; 404 for an unknown reservation, an owner without a pharmacy, or a reorder at a pharmacy that is not verified or no longer lists the medicine; 409 if the source reservation is still active, the price has changed, there is not enough stock, or there is already an active reservation.

## Pages

| Route | File | Access |
|---|---|---|
| `/reservations/history` | `frontend/src/pages/member2/ReservationHistory.jsx` | patients: filters, list, reorder dialog |
| `/owner/reservations/history` | `frontend/src/pages/member2/OwnerReservationHistory.jsx` | owners: filters, list |

"My reservations" and the owner's "Reservation requests" page each have a **Reservation history** button. **View** opens the existing reservation page (timeline for patients, detail page for owners). A successful reorder opens the existing "Request sent" page.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/reservationHistory.routes.js` |
| Controller | `backend/src/controllers/reservationHistory.controller.js` |
| Service | `backend/src/services/reservationHistory.service.js` (`myHistory`, `ownerHistory`, `reorderCheck`, `reorder`) |
| Reused | `backend/src/services/reservationRequest.service.js` (`getAvailability`, `createReservation`) |
| Validation | `backend/src/validators/member2.validators.js` (Feature 3 section) |
| Model | `backend/src/models/Reservation.js` (no changes) |
| Registry | `backend/src/routes/features.js` (`reservationHistory`) |

## How to test

Seed a **local** test database (see `RUN.md`), start the backend and frontend, and log in as `patient@example.test` (password `DemoPass-123`).

1. Open **My reservations**, then **Reservation history**: 7 reservations. Try the status tabs and the pickup dates.
2. Click **Reorder** on each of these:

   | Reservation | What the dialog shows |
   |---|---|
   | `R-1009` | The price went up from Tk 0.90 to Tk 1.00 |
   | `R-1010` | 20 ordered, only 12 can be reserved now |
   | `R-1011` | Nothing changed |
   | `R-1012` | A prescription image is needed |
   | `R-1003` | Blocked: `R-1001` is still active for this medicine |
   | `R-1007` | Blocked: out of stock |

3. Send the request for `R-1009`. The "Request sent" page shows the new code, with status Pending.
4. Log in as `owner@example.test`, open **Reservations**, then **Reservation history**: 7 reservations, including those of the two reviewer patients. `nearby.b.owner@example.test` sees only `R-1009`.

With curl (PowerShell; get a token from `POST /api/auth/login`):

```powershell
curl.exe "http://127.0.0.1:5000/api/reservation-history?status=Collected&limit=2" -H "Authorization: Bearer <patient token>"
curl.exe http://127.0.0.1:5000/api/reservation-history/<id>/reorder -H "Authorization: Bearer <patient token>"
curl.exe -X POST http://127.0.0.1:5000/api/reservation-history/<id>/reorder -H "Authorization: Bearer <patient token>" -H "Content-Type: application/json" -d '{\"quantity\":10,\"pickupDate\":\"<tomorrow, YYYY-MM-DD>\",\"pickupTime\":\"18:00\",\"expectedUnitPrice\":3}'
```

Expected: `status=Pending` returns 400; `reviewer.one@example.test` reordering one of the demo patient's reservations returns 403; an owner token on `/api/reservation-history` returns 403; for `R-1009`, `expectedUnitPrice` 0.9 returns 409.

## Demo data

Everything in the seed is fake and for development only. This feature adds four finished reservations for the demo patient. They hold no stock, so reservable quantities are unchanged.

| Code | Pharmacy | Medicine | Status |
|---|---|---|---|
| `R-1009` | Nearby Demo Pharmacy B | Napa x 20 at Tk 0.90 | Collected |
| `R-1010` | Nearby Demo Pharmacy A | Fexo 120 x 20 | Collected |
| `R-1011` | Demo Pharmacy | Alatrol x 10 | Expired |
| `R-1012` | Demo Pharmacy | Moxacil 500 x 10 | Rejected (Prescription required) |

The price history of Napa at Nearby Demo Pharmacy B shows the matching change from Tk 0.90 to Tk 1.00. Codes come from the shared reservation counter, so new requests continue at `R-1013`.

## Known limitations

- A reservation whose pickup deadline has passed appears in history once the expiry job has marked it Expired (every 5 minutes).
- Reorder repeats one reservation, which holds one medicine, at the same pharmacy. If that pharmacy cannot supply it, the dialog links to the other pharmacies that list the medicine.
