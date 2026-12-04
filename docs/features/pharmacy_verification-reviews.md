# Pharmacy Verification & Reviews

Module 1, Member 4 (Md Didarul Islam Nayan).

This branch adds the **pharmacy verification** half of the feature. The **reviews** half (public pharmacy profile, star ratings, verified-purchase reviews) depends on the `Reservation` model and the `transaction.js` helper. Both are now on `main`, and reviews will be added in a follow-up (see Known limitations).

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

## API

All paths are under `/api`. All endpoints need a `Bearer` token.

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/pharmacies/register` | Owner | Register a pharmacy. JSON or `multipart/form-data` (optional `licenceDocument` image). `openingHours` is an array of `{ day: 0-6, open: "HH:mm", close: "HH:mm" }` (sent as JSON text in a multipart form) |
| GET | `/pharmacies/mine/verification` | Owner | Verification status of the owner's pharmacy (404 if not registered yet) |
| PUT | `/pharmacies/mine/licence` | Owner | Resubmit `tradeLicenceNo`, `drugLicenceNo` and optionally `licenceDocument`. Not allowed once Verified |
| GET | `/admin/pharmacies` | Admin | Verification queue. Query: `status=Pending\|Verified\|Rejected\|Suspended`, `search`, `page`, `limit` |
| GET | `/admin/pharmacies/:id` | Admin | Submitted details, automated checks, checklist and history |
| PATCH | `/admin/pharmacies/:id/verification` | Admin | Decision. Body: `status` (`Verified`, `Rejected` or `Pending`), `note` (required for Rejected), `checklist` (all four `true` for Verified) |

Errors: 400 for validation errors, a missing rejection note or an incomplete checklist; 403 for the wrong role; 404 for an unknown pharmacy; 409 for a second registration, a duplicate licence number, resubmitting after verification, or a decision equal to the current status.

## Pages

| Route | File | Access |
|---|---|---|
| `/owner/pharmacy` | `frontend/src/pages/member4/OwnerPharmacy.jsx` | Owner: registration form, or status, checklist, history and resubmission |
| `/admin`, `/admin/pharmacies` | `frontend/src/pages/member4/AdminPharmacies.jsx` | Admin: verification queue |
| `/admin/pharmacies/:id` | `frontend/src/pages/member4/AdminVerifyPharmacy.jsx` | Admin: review and decide |

Until the owner dashboard is added, `/owner` redirects to `/owner/catalog` (Medicine Catalog Management). The owner menu links to both Pharmacy Profile (`/owner/pharmacy`) and Medicine Catalog.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/verification.routes.js` |
| Controller | `backend/src/controllers/verification.controller.js` |
| Service | `backend/src/services/verification.service.js` |
| Validation | `backend/src/validators/member4.validators.js` |
| Model | `backend/src/models/Pharmacy.js` (already on `main`) |
| Registry | `backend/src/routes/features.js` (`verification`) |

## Run locally

Use a **local** MongoDB. Run `npm run seed` only against a local test database (`medfind_showcase` on 127.0.0.1), never the team's database: it deletes all documents in the users, pharmacies, mastermedicines, catalogitems, counters and notifications collections.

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

In the browser:

1. Log in as `new.owner@example.test`, open **Pharmacy Profile** and register a pharmacy (licence numbers must be new, e.g. `TRD-TEST-0100` / `DL-TEST-0100`).
2. Log in as `admin@example.test`. The new pharmacy appears under Pending. Open it, tick all four checklist items and verify it, or reject it with a note.
3. Log back in as the owner to see the decision, the note and the history.
4. Log in as `rejected.owner@example.test` and resubmit new licence numbers. The pharmacy returns to Pending.

With curl (PowerShell), log in first and copy the `token` from the response:

```powershell
curl.exe -X POST http://127.0.0.1:5000/api/auth/login -H "Content-Type: application/json" -d '{\"email\":\"admin@example.test\",\"password\":\"DemoPass-123\"}'
curl.exe "http://127.0.0.1:5000/api/admin/pharmacies?status=Pending" -H "Authorization: Bearer <token>"
```

## Demo data

Everything in the seed is fake and for development only. This feature adds to the shared seed: one admin, three owners (`pending.owner`, `rejected.owner`, `new.owner`), a Pending pharmacy and a Rejected pharmacy.

## Known limitations

- **Reviews are not on this branch yet.** `GET /pharmacies/:id`, `GET /pharmacies/:id/reviews`, `GET /pharmacies/:id/reviewable-reservations`, `POST /pharmacies/:id/reviews`, the `Review` model and the Pharmacy Profile and Write a Review pages need Member 2's `Reservation` model and Member 1's `services/transaction.js`, which are now merged into `main`. They will be added in a follow-up.
- Posting a review runs in a MongoDB transaction, which needs a replica set (Atlas has one; a default local install does not).
- The licence document is only stored, not checked automatically. The admin compares it with the numbers by eye.
- Suspension is shown in the queue but is set by the Complaints & Disputes feature (a later module).
- Notifications are in-app only; email is disabled in the showcase.
