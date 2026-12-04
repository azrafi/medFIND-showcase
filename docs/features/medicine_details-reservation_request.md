# Medicine Details & Reservation Request

Module 1, Member 2 (Abdullah Al Zahur Rafi).

## What it does

- **Medicine details:** a patient opens a medicine and sees every verified pharmacy that lists it, with each pharmacy's price, reported stock, stock status and the time of its latest update. The list can be sorted by price, rating, last update or stock, and filtered to in-stock pharmacies only.
- **Reservation request:** a patient picks a pharmacy, chooses a quantity and a preferred pickup date and time, and sends a request.
  - Prescription-only medicines need a prescription image (PNG or JPG, max 5 MB).
  - The request is stored with status **Pending**, and the pharmacy owner gets an in-app notification.
- **Rules enforced:**
  - Pickup must be at least 30 minutes ahead and within 7 days, while the pharmacy is open.
  - The quantity can't exceed the reservable stock (reported stock minus units held by Confirmed or Ready-for-pickup reservations).
  - A patient can have only one active reservation per medicine per pharmacy.
  - The time limits are configurable in `.env`.

## API

All paths are under `/api`.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/medicines/:medicineId` | public | Details page data. Query: `sort=price\|rating\|updated\|stock`, `inStockOnly=true` |
| GET | `/medicines/:medicineId/pharmacies/:pharmacyId/availability` | public | Reservation form summary: price, reservable quantity, estimated total. Query: `quantity` |
| POST | `/reservations` | patient | multipart/form-data: `medicineId`, `pharmacyId`, `quantity`, `pickupDate` (YYYY-MM-DD), `pickupTime` (HH:mm), optional `note`, optional `prescription` file (required for prescription-only medicines). Returns 201 with status `Pending` |
| PUT | `/reservations/:id/prescription` | patient (owner of the reservation) | multipart `prescription`: attach or replace the image while the request is Pending |

The pharmacy owner sees new requests through `GET /api/notifications`, which is part of the shared auth routes.

**Prescription storage:** if `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` are set, images go to Cloudinary. Otherwise they are saved locally under `backend/uploads/prescriptions/` and served at `/uploads/...`.

## Pages

| Route | File | Access |
|---|---|---|
| `/medicines/:id` | `frontend/src/pages/member2/MedicineDetails.jsx` | everyone |
| `/medicines/:id/reserve/:pharmacyId` | `frontend/src/pages/member2/ReservationForm.jsx` | patients |
| `/reservations/:id/submitted` | `frontend/src/pages/member2/RequestSubmitted.jsx` | patients |

The `/medicines` list is a placeholder stub for Member 3's search. It links to the seeded demo medicines.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/reservationRequest.routes.js` |
| Controller | `backend/src/controllers/reservationRequest.controller.js` |
| Service | `backend/src/services/reservationRequest.service.js` |
| Validation | `backend/src/validators/member2.validators.js` |
| Model | `backend/src/models/Reservation.js` |
| Registry | `backend/src/routes/features.js` (`reservationRequest`) |

## Run locally

Use a **local** MongoDB. Run `npm run seed` only against a local test database (`medfind_showcase` on 127.0.0.1), never the team's database: it deletes all documents in the users, pharmacies, mastermedicines, catalogitems, counters, notifications and reservations collections.

The commands below set the connection only for the current terminal. Variables already set in the shell take precedence over `backend/.env`.

PowerShell:

```powershell
cd backend
npm install
$env:MONGODB_URI="mongodb://127.0.0.1:27017/medfind_showcase"; $env:JWT_SECRET="any-long-random-string"
npm run seed       # local test database only, never the team's database
npm start          # http://127.0.0.1:5000/api/health
```

bash:

```bash
cd backend
npm install
export MONGODB_URI="mongodb://127.0.0.1:27017/medfind_showcase" JWT_SECRET="any-long-random-string"
npm run seed       # local test database only, never the team's database
npm start
```

Frontend, in a second terminal:

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to http://127.0.0.1:5000
```

## Demo data

Everything in the seed is fake and for development only.

| Account | Email | Password |
|---|---|---|
| Patient | `patient@example.test` | `DemoPass-123` |
| Pharmacy owner (Demo Pharmacy) | `owner@example.test` | `DemoPass-123` |

The seed creates:
- One verified pharmacy, open 24 hours.
- Four medicines:
  - Napa: in stock.
  - Fexo 120: 15 in stock, 5 held by a Confirmed reservation, so 10 are reservable.
  - Seclo 20: out of stock.
  - Moxacil 500: prescription only.
- Two reservations for the demo patient:
  - `R-1001`: Napa, Pending.
  - `R-1002`: Fexo 120, Confirmed.

Because those reservations are active, the demo patient gets a "duplicate" error when reserving Napa or Fexo 120 again. Use Moxacil 500, or register another patient.

## Known limitation

`RequestSubmitted.jsx` loads `GET /api/reservations/:id`. That endpoint belongs to Feature 2 (Reservation Status Tracking) and is not on this branch.

The reservation request itself succeeds: it is saved as Pending and the owner is notified. However, the confirmation page shows "Route not found" until Feature 2 is merged. The owner's reservation inbox (`/owner/reservations`) also arrives with Feature 2; until then, owners see new requests via `GET /api/notifications`.
