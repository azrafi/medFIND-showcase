# Pharmacy Verification & Reviews

Module 1, Member 4 (Md Didarul Islam Nayan).

The feature has two halves: **pharmacy verification** (owners register, admins verify) and **reviews** (patients who collected a reservation rate the pharmacy, and the public pharmacy profile shows the average rating).

## What it does

- **Pharmacy registration (owner):** a pharmacy owner submits the pharmacy name, phone, email, address, map location (latitude/longitude), opening hours and the trade and drug licence numbers, with an optional photo of the licence document (PNG/JPG, up to 5 MB).
  - Each owner can register one pharmacy, and each trade or drug licence number can only be used once.
  - Verification starts as **Pending**, and every admin gets an in-app notification.
- **Verification status (owner):** the owner sees the current status (Pending, Verified or Rejected), the admin's note, the checklist and the full history.
  - After a rejection the owner can correct and resubmit the licence numbers and document, which moves the pharmacy back to Pending.
- **Verification queue (admin):** counts of Pending, Verified, Rejected and Suspended pharmacies, a list filtered by status, a search by name, and pagination. The oldest submissions are listed first.
- **Verify a pharmacy (admin):** the admin sees everything the owner submitted, the licence document, and two automated checks: whether the contact details are complete, and whether another pharmacy has the same phone number, or the same name in the same area.
  - **Verify** requires all four checklist items to be confirmed: trade licence matches, drug licence valid, contact details complete, no duplicate.
  - **Reject** requires a note to the owner.
  - The owner gets an in-app notification of the decision. Only Verified, non-suspended pharmacies are public (`Pharmacy.publicFilter()`).
- **Pharmacy profile (public):** name, Verified badge, open now / closed now, address, opening hours, phone, a Directions link, the average rating (one decimal), the review count, the 5-to-1 star distribution and the reviews (most recent first, 5 per page). Reviewer names are shortened ("Reviewer O.") and each review is marked "Verified purchase". The medicine details page links each pharmacy name to its profile.
- **Write a review (patient):** a patient picks one of their own **Collected**, not yet reviewed reservations at that pharmacy, gives 1-5 stars and optionally writes up to 1000 characters.
  - One review per reservation. Reservations in any other status cannot be reviewed.
  - Saving the review, marking the reservation as reviewed and recalculating the pharmacy's `ratingAverage` and `ratingCount` happen in one MongoDB transaction (`services/transaction.js`).
  - Reservation status changes (Confirmed, Ready, Collected) belong to Reservation Status Tracking (Module 2). Here, Collected reservations come from the seed.

## API

All paths are under `/api`. Endpoints marked Owner, Admin or Patient need a `Bearer` token.

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/pharmacies/register` | Owner | Register a pharmacy. JSON or `multipart/form-data` (optional `licenceDocument` image). `openingHours` is an array of `{ day: 0-6, open: "HH:mm", close: "HH:mm" }` (sent as JSON text in a multipart form) |
| GET | `/pharmacies/mine/verification` | Owner | Verification status of the owner's pharmacy (404 if not registered yet) |
| PUT | `/pharmacies/mine/licence` | Owner | Resubmit `tradeLicenceNo`, `drugLicenceNo` and optionally `licenceDocument`. Not allowed once Verified |
| GET | `/admin/pharmacies` | Admin | Verification queue. Query: `status=Pending\|Verified\|Rejected\|Suspended`, `search`, `page`, `limit` |
| GET | `/admin/pharmacies/:id` | Admin | Submitted details, automated checks, checklist and history |
| PATCH | `/admin/pharmacies/:id/verification` | Admin | Decision. Body: `status` (`Verified`, `Rejected` or `Pending`), `note` (required for Rejected), `checklist` (all four `true` for Verified) |
| GET | `/pharmacies/:id` | Public | Pharmacy profile with `rating: { average, count, distribution }`. Verified, non-suspended pharmacies only |
| GET | `/pharmacies/:id/reviews` | Public | Reviews, most recent first. Query: `page`, `limit` |
| GET | `/pharmacies/:id/reviewable-reservations` | Patient | The patient's Collected, not yet reviewed reservations at this pharmacy |
| POST | `/pharmacies/:id/reviews` | Patient | Body: `reservationId`, `rating` (whole number 1-5), `text` (optional, max 1000). Returns the review and the new `pharmacyRating: { ratingAverage, ratingCount }` |

Errors: 400 for validation errors (including a rating outside 1-5), a missing rejection note, an incomplete checklist, or a reservation made at another pharmacy; 401 without a token; 403 for the wrong role, someone else's reservation, or a reservation that is not Collected; 404 for an unknown pharmacy or reservation, or a profile of a pharmacy that is not Verified; 409 for a second registration, a duplicate licence number, resubmitting after verification, a decision equal to the current status, or a second review of the same reservation.

## Pages

| Route | File | Access |
|---|---|---|
| `/owner/pharmacy` | `frontend/src/pages/member4/OwnerPharmacy.jsx` | Owner: registration form, or status, checklist, history and resubmission |
| `/admin`, `/admin/pharmacies` | `frontend/src/pages/member4/AdminPharmacies.jsx` | Admin: verification queue |
| `/admin/pharmacies/:id` | `frontend/src/pages/member4/AdminVerifyPharmacy.jsx` | Admin: review and decide |
| `/pharmacies/:id` | `frontend/src/pages/member4/PharmacyProfile.jsx` | Public: profile, average rating, review count, reviews |
| `/pharmacies/:id/review` | `frontend/src/pages/member4/WriteReview.jsx` | Patient: write a review |

Until the owner dashboard is added, `/owner` redirects to `/owner/catalog` (Medicine Catalog Management). The owner menu links to both Pharmacy Profile (`/owner/pharmacy`) and Medicine Catalog.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/verification.routes.js` |
| Controller | `backend/src/controllers/verification.controller.js` |
| Service | `backend/src/services/verification.service.js` |
| Validation | `backend/src/validators/member4.validators.js` |
| Models | `backend/src/models/Review.js`; `Pharmacy.js` (`ratingAverage`, `ratingCount`) and `Reservation.js` (`status`, `reviewed`) were already on `main` |
| Transaction | `backend/src/services/transaction.js` (already on `main`) |
| Registry | `backend/src/routes/features.js` (`verification`) |

## Run locally

Use a **local** MongoDB. Run `npm run seed` only against a local test database (`medfind_showcase` on 127.0.0.1), never the team's database: it deletes all documents in the users, pharmacies, mastermedicines, catalogitems, counters, notifications, pricehistories, inventorybatches, reservations, searchlogs and reviews collections.

Posting a review uses a transaction, which needs a replica set. A default local install is a standalone server, so for testing reviews start a temporary single-node replica set on another port, for example:

```powershell
mkdir $env:TEMP\medfind-rs
& "C:\Program Files\MongoDB\Server\<version>\bin\mongod.exe" --replSet rs0 --port 27018 --bind_ip 127.0.0.1 --dbpath $env:TEMP\medfind-rs
# in another terminal, once: rs.initiate() (mongosh --port 27018), then use
# MONGODB_URI=mongodb://127.0.0.1:27018/medfind_showcase?replicaSet=rs0
```

The commands below set the connection only for the current terminal. Variables already set in the shell take precedence over `backend/.env`. Leaving the Cloudinary variables empty keeps test uploads on local disk (`backend/uploads`).

PowerShell:

```powershell
cd backend
npm install
$env:MONGODB_URI="mongodb://127.0.0.1:27017/medfind_showcase"; $env:JWT_SECRET="any-long-random-string"
$env:CLOUDINARY_CLOUD_NAME=""; $env:CLOUDINARY_API_KEY=""; $env:CLOUDINARY_API_SECRET=""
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

Demo accounts (fake, password `DemoPass-123`):

| Account | Role | State |
|---|---|---|
| `admin@example.test` | Admin | |
| `owner@example.test` | Owner | Demo Pharmacy, Verified |
| `pending.owner@example.test` | Owner | Pending Demo Pharmacy, Pending |
| `rejected.owner@example.test` | Owner | Rejected Demo Pharmacy, Rejected with a note |
| `new.owner@example.test` | Owner | No pharmacy yet |
| `patient@example.test` | Patient | One Collected, not yet reviewed reservation at Demo Pharmacy (`R-1003`, Napa x 10) and a Pending one (`R-1001`) |
| `reviewer.one@example.test`, `reviewer.two@example.test` | Patient | Wrote the two demo reviews (5 and 4 stars) |

After seeding, Demo Pharmacy has an average rating of 4.5 from 2 reviews.

In the browser, verification:

1. Log in as `new.owner@example.test`, open **Pharmacy Profile** and register a pharmacy (licence numbers must be new, e.g. `TRD-TEST-0100` / `DL-TEST-0100`).
2. Log in as `admin@example.test`. The new pharmacy appears under Pending. Open it, tick all four checklist items and verify it, or reject it with a note.
3. Log back in as the owner to see the decision, the note and the history.
4. Log in as `rejected.owner@example.test` and resubmit new licence numbers. The pharmacy returns to Pending.

In the browser, reviews:

1. Search for Napa, open it, and click **Demo Pharmacy** in the pharmacy list. The profile shows 4.5 stars, 2 reviews and the star distribution.
2. Click **Log in to write a review** and log in as `patient@example.test`. Choose reservation `R-1003`, pick 3 stars, optionally add text, and submit.
3. The profile now shows 4.0 from 3 reviews, with the new review at the top. Opening **Write a review** again shows "No collected reservation to review".
4. Log in as `reviewer.one@example.test` (already reviewed) or as an owner: there is nothing to review, and the API refuses a review.

With curl (PowerShell), log in first and copy the `token` from the response:

```powershell
curl.exe -X POST http://127.0.0.1:5000/api/auth/login -H "Content-Type: application/json" -d '{\"email\":\"admin@example.test\",\"password\":\"DemoPass-123\"}'
curl.exe "http://127.0.0.1:5000/api/admin/pharmacies?status=Pending" -H "Authorization: Bearer <token>"
```

Reviews. Take Demo Pharmacy's id from `GET /api/medicines/<Napa id>` (`pharmacies[0].pharmacy.id`); the seed prints the Napa id:

```powershell
curl.exe http://127.0.0.1:5000/api/pharmacies/<pharmacyId>
curl.exe http://127.0.0.1:5000/api/pharmacies/<pharmacyId>/reviews
# as patient@example.test:
curl.exe http://127.0.0.1:5000/api/pharmacies/<pharmacyId>/reviewable-reservations -H "Authorization: Bearer <token>"
curl.exe -X POST http://127.0.0.1:5000/api/pharmacies/<pharmacyId>/reviews -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d '{\"reservationId\":\"<id from reviewable-reservations>\",\"rating\":3,\"text\":\"Test review\"}'
```

Expected: the first POST returns 201 and the new rating; sending it again returns 409; a rating of 0 or 6 returns 400; the Pending reservation `R-1001` returns 403; an owner token returns 403; no token returns 401.

## Demo data

Everything in the seed is fake and for development only. This feature adds to the shared seed: one admin, three owners (`pending.owner`, `rejected.owner`, `new.owner`), a Pending pharmacy and a Rejected pharmacy; for reviews, two reviewer patients, three Collected reservations at Demo Pharmacy (`R-1003` for the demo patient, unreviewed; `R-1004` and `R-1005` for the reviewers) and two reviews. Reservation codes come from the shared reservation counter, so new reservation requests continue at `R-1006`. Demo Pharmacy stays Verified.

## Known limitations

- Posting a review runs in a MongoDB transaction, which needs a replica set (Atlas has one; a default local install does not, see Run locally).
- Reviews cannot be edited or deleted, and owners cannot reply to them.
- Without Reservation Status Tracking (Module 2) a reservation cannot be moved to Collected from the app; the seed provides Collected reservations for testing.
- The licence document is only stored, not checked automatically. The admin compares it with the numbers by eye.
- Suspension is shown in the queue but is set by the Complaints & Disputes feature (a later module).
- Notifications are in-app only; email is disabled in the showcase.
