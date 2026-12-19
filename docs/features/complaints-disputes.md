# Complaints & Disputes

Module 2, Member 4 (Md Didarul Islam Nayan).

Patients report problems with a pharmacy or with one of their reservations. The pharmacy owner can reply, an admin reviews and closes each complaint, and a pharmacy with repeated valid complaints can be suspended (hidden from search) and later reinstated.

## What it does

- **File a complaint (patient):** the complaint is about either a **pharmacy** or one of the patient's own **reservations**. The patient picks an issue type (Medicine listed but unavailable, Overcharging, Rude behaviour, Reservation not honoured, Expired or damaged medicine, Other), writes a description (10-2000 characters) and can attach up to 3 photos as evidence (PNG/JPG, up to 5 MB each).
  - A reservation complaint is only allowed for the patient's own reservation, and only one complaint per reservation can be open (Open or Under Review) at a time.
  - Complaints get readable codes from the shared counter (`C-201`, `C-202`, ...). The pharmacy owner gets an in-app notification and an email ([Email Notifications](email_notifications.md)).
  - The reservation timeline has a **Report a problem** button that opens the form with that reservation selected, and **My reservations** links to **My complaints**.
- **My complaints (patient):** tabs All / Open / Under review / Closed with counts, the latest update for each complaint, and a detail page with the description, evidence, the pharmacy's response, the admin's resolution note and the full history.
- **Respond (owner):** the owner sees only complaints about their own pharmacy, can filter by status, and can send a response (sending again replaces it) while the complaint is Open or Under Review. The patient is notified.
- **Review (admin):** counts per status, a list filtered by status, and a review page. Allowed status changes:

  | From | To |
  |---|---|
  | Open | Under Review, Resolved, Dismissed |
  | Under Review | Resolved, Dismissed |
  | Resolved, Dismissed | none (final) |

  Resolving or dismissing needs a resolution note, which the patient and the owner see. Both are notified of every status change.
- **Suspend / reinstate (admin):** a **Resolved** complaint counts as a valid complaint. A pharmacy with at least 3 valid complaints in the last 30 days can be suspended with a reason (`SUSPENSION_MIN_VALID_COMPLAINTS` and `SUSPENSION_WINDOW_DAYS` in `.env`). The review page shows the pharmacy's count and enables **Suspend pharmacy** only when the rule is met.
  - A suspended pharmacy is hidden from medicine search, nearby pharmacies and its public profile (`Pharmacy.publicFilter()` already excludes `isSuspended`), and its owner sees a notice on the Pharmacy Profile page.
  - Reinstating makes it visible again. The owner is notified of both.

## API

All paths are under `/api`. Every endpoint needs a `Bearer` token.

| Method | Path | Access | Description |
|---|---|---|---|
| POST | `/complaints` | Patient | File a complaint. JSON or `multipart/form-data`. Body: `targetType` (`pharmacy` or `reservation`), `pharmacyId` (for `pharmacy`) or `reservationId` (for `reservation`), `issueType`, `description`; optional `evidence` images (up to 3) |
| GET | `/complaints/my` | Patient | The patient's complaints with `counts`. Query: `tab=all\|open\|under_review\|closed`, `page`, `limit` |
| GET | `/complaints/:id` | Patient (own), Owner (own pharmacy), Admin | Complaint detail with history. For admins also `pharmacyRecord: { validComplaintsLast30Days, suspensionThreshold, canSuspend }` |
| GET | `/owner/complaints` | Owner | Complaints about the owner's pharmacy. Query: `status=Open\|UnderReview\|Resolved\|Dismissed`, `page`, `limit` |
| PATCH | `/owner/complaints/:id/response` | Owner | Body: `message` (5-2000 characters). Replaces an earlier response |
| GET | `/admin/complaints` | Admin | All complaints with `counts`. Query: `status`, `page`, `limit` |
| PATCH | `/admin/complaints/:id/status` | Admin | Body: `status` (`UnderReview`, `Resolved` or `Dismissed`), `resolutionNote` (required for Resolved and Dismissed). Returns the complaint and the pharmacy's `pharmacyRecord` |
| PATCH | `/admin/pharmacies/:id/suspend` | Admin | Body: `reason` (5-500 characters). Needs 3+ valid complaints in the last 30 days |
| PATCH | `/admin/pharmacies/:id/reinstate` | Admin | Body: `note` (optional) |

Errors: 400 for validation errors (short description, unknown issue type, a reservation complaint without `reservationId`, a missing resolution note); 401 without a token; 403 for the wrong role, another patient's reservation or complaint, or another pharmacy's complaint; 404 for an unknown complaint, reservation or pharmacy; 409 for a second open complaint on the same reservation, a response to a closed complaint, an invalid status change (for example Resolved -> Under Review), suspending with too few valid complaints, or suspending / reinstating twice.

## Pages

| Route | File | Access |
|---|---|---|
| `/complaints/new` | `frontend/src/pages/member4/FileComplaint.jsx` | Patient: file a complaint (`?reservation=<id>` preselects a reservation) |
| `/complaints`, `/complaints/:id` | `frontend/src/pages/member4/MyComplaints.jsx` (`ComplaintDetail`) | Patient: list with tabs, and detail |
| `/owner/complaints` | `frontend/src/pages/member4/OwnerComplaints.jsx` | Owner: list and respond |
| `/admin/complaints` | `frontend/src/pages/member4/AdminComplaints.jsx` | Admin: list with counts |
| `/admin/complaints/:id` | `frontend/src/pages/member4/AdminComplaints.jsx` (`AdminComplaintReview`) | Admin: status, resolution note, suspend |

The menu links (My complaints, owner and admin Complaints) were already in `components/layouts.jsx`. This feature also restores two links in Reservation Status Tracking pages: **My complaints** on `MyReservations.jsx` and **Report a problem** on `ReservationTimeline.jsx`.

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/complaint.routes.js` |
| Controller | `backend/src/controllers/complaint.controller.js` |
| Service | `backend/src/services/complaint.service.js` |
| Validation | `backend/src/validators/member4.validators.js` (Feature 2 section) |
| Model | `backend/src/models/Complaint.js` (statuses, labels, allowed transitions, issue types); `Pharmacy.js` (`isSuspended`, `suspension`) was already on `main` |
| Uploads | `backend/src/middleware/upload.js` and `services/storage.service.js` (already on `main`) |
| Registry | `backend/src/routes/features.js` (`complaints`) |

## Run locally

Same as the other features: use a **local** MongoDB and run `npm run seed` only against a local test database (`medfind_showcase` on 127.0.0.1), never the team's database. The seed now also deletes the complaints collection. Complaints do not use transactions, so a standalone local MongoDB is enough.

PowerShell:

```powershell
cd backend
npm install
$env:MONGODB_URI="mongodb://127.0.0.1:27017/medfind_showcase"; $env:JWT_SECRET="any-long-random-string"
$env:CLOUDINARY_CLOUD_NAME=""; $env:CLOUDINARY_API_KEY=""; $env:CLOUDINARY_API_SECRET=""
npm run seed       # local test database only, never the team's database
npm start          # http://127.0.0.1:5000/api/health lists "complaints"
```

Frontend, in a second terminal: `cd frontend`, `npm install`, `npm run dev` (http://localhost:5173).

## How to test

Demo accounts (fake, password `DemoPass-123`):

| Account | Role | Complaints after seeding |
|---|---|---|
| `patient@example.test` | Patient | `C-201` (Open, reservation `R-1007`), `C-202` (Under Review, with the pharmacy's reply), `C-206` (Open, Nearby Demo Pharmacy B) |
| `owner@example.test` | Owner | Demo Pharmacy: `C-201`, `C-202`, `C-203` (Dismissed) |
| `nearby.b.owner@example.test` | Owner | Nearby Demo Pharmacy B: `C-204`, `C-205` (Resolved), `C-206` (Open) |
| `admin@example.test` | Admin | All 6 |

In the browser:

1. Log in as `patient@example.test`, open **My reservations**, open `R-1003` and click **Report a problem**. Choose an issue, describe it, optionally attach an image, and submit. The new complaint (`C-207`) opens with status Open.
2. Log in as `owner@example.test`, open **Complaints**, select `C-207` and send a response. Log back in as the patient: the complaint shows the response.
3. Log in as `admin@example.test`, open **Complaints**, then `C-206` (Nearby Demo Pharmacy B). The pharmacy record shows 2 valid complaints and **Suspend pharmacy** is disabled. Set the status to **Resolved** with a note: the count becomes 3 and the button is enabled.
4. Click **Suspend pharmacy** and enter a reason. Search for Napa and open **Nearby** (Mirpur 10, 5 km): Nearby Demo Pharmacy B is no longer listed. Reinstate it with `PATCH /api/admin/pharmacies/<id>/reinstate` and it appears again.

With curl (PowerShell), log in first and copy the `token` from the response:

```powershell
curl.exe -X POST http://127.0.0.1:5000/api/auth/login -H "Content-Type: application/json" -d '{\"email\":\"patient@example.test\",\"password\":\"DemoPass-123\"}'
curl.exe "http://127.0.0.1:5000/api/complaints/my?tab=open" -H "Authorization: Bearer <token>"
# Nearby Demo Pharmacy B's id comes from GET /api/complaints/my (pharmacyId of C-206):
curl.exe -X POST http://127.0.0.1:5000/api/complaints -H "Authorization: Bearer <token>" -H "Content-Type: application/json" -d '{\"targetType\":\"pharmacy\",\"pharmacyId\":\"<pharmacyId>\",\"issueType\":\"Overcharging\",\"description\":\"Charged more than the listed price\"}'
```

Expected: the POST returns 201 with the next code; a description under 10 characters returns 400; a second complaint on reservation `R-1007` returns 409 (`C-201` is still open); an owner token on `/api/complaints/my` returns 403; no token returns 401. As admin, `PATCH /api/admin/pharmacies/<B id>/suspend` returns 409 until `C-206` is resolved, then 200.

## Demo data

Everything in the seed is fake and for development only. This feature adds six complaints to the shared seed (codes `C-201` to `C-206`, from the complaint counter, so new complaints continue at `C-207`): an Open reservation complaint and an Under Review complaint with a pharmacy reply from the demo patient against Demo Pharmacy, a Dismissed one from `reviewer.two`, and two Resolved plus one Open complaint against Nearby Demo Pharmacy B, which leaves it one resolved complaint short of the suspension threshold. No pharmacy starts suspended.

## Known limitations

- Emails are only written to the API console unless [Email Notifications](email_notifications.md) is set up.
- Evidence images are stored on local disk unless Cloudinary is configured, so they are only visible on the machine that received the upload.
- Patients cannot edit or withdraw a complaint after filing it, and there is no reply thread: the pharmacy has one response, which it can replace.
- Suspension is a manual admin decision once the threshold is met; it is not applied automatically.
