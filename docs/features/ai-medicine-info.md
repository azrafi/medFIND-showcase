# AI Medicine Information

Module 3, Member 4 (Md Didarul Islam Nayan).

The medicine details page can show an AI-generated, plain-language summary of a medicine: composition, common uses, common side effects and storage. An admin reviews every summary before it is published, every summary carries a "not medical advice" disclaimer, and the AI is restricted from diagnosing, giving doses or suggesting substitutes.

## What it does

- **Generate (admin):** picks a master medicine and clicks **Generate with AI**. The backend calls Google **Gemini** (`GEMINI_API_KEY`). When no key is set it uses a built-in **demo generator** instead, so the feature works offline. A new summary is always **Pending**; regenerating a published one sets it back to Pending (hidden from patients).
- **Edit (admin):** the four sections can be corrected (uses and side effects: 1 to 5 lines each). Saving reruns the safety check and sets the summary to Pending.
- **Review (admin):** **Publish**, or **Reject** with a required note.
- **Show (public):** the medicine details page shows the **About this medicine** card only when the summary is Published, with the disclaimer. Otherwise the card isn't shown at all.

### How the AI is restricted (four layers)

1. **System instruction**: no diagnosis, no doses / frequencies / "how to take", no substitutes or other brands; only the four topics.
2. **Fixed output shape**: Gemini must answer JSON matching a response schema with exactly `composition`, `uses[]`, `sideEffects[]`, `storage`. `cleanContent()` drops anything else and limits lengths.
3. **Server-side safety check** (`safetyCheck()` in `ai.service.js`): patterns for dose instructions ("take 2 tablets"), frequencies ("twice a day", "every 8 hours"), dose amounts ("500 mg daily", "maximum dose"), diagnosis ("you may have", "these symptoms mean") and substitutes ("instead of", "alternative to"). Any hit is saved as a **flag**. A flagged summary **cannot be published** (400) until the text is edited.
4. **Admin review**: nothing reaches patients without an admin clicking Publish.

The **disclaimer** is added by the server (`MedicineInfo.DISCLAIMER`) to every public response, so the AI can't leave it out. The API key stays in `backend/.env` and is never sent to the browser.

## API

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/medicines/:medicineId/ai-info` | Public | Published summary + disclaimer; 404 otherwise |
| GET | `/admin/medicine-info?status=&search=&page=&limit=` | Admin | Master medicines with their summary status (`NotGenerated`, `Pending`, `Published`, `Rejected`) and counts |
| GET | `/admin/medicine-info/:medicineId` | Admin | Medicine, summary, flags, history, AI mode |
| POST | `/admin/medicine-info/:medicineId/generate` | Admin | 201, new Pending summary. 404 unknown medicine; 502 if Gemini fails (nothing saved) |
| PUT | `/admin/medicine-info/:medicineId` | Admin | Body `{ composition, uses[], sideEffects[], storage }`. 404 if not generated yet |
| PATCH | `/admin/medicine-info/:medicineId/review` | Admin | Body `{ decision: Published\|Rejected, note? }`. 409 same status; 400 reject without note; 400 publish with flags |

## Pages

| Route | File | Who |
|---|---|---|
| `/admin/medicine-info` | `frontend/src/pages/member4/AdminMedicineInfo.jsx` (`AdminMedicineInfo`) | Admin: status tabs, search, Generate / Review |
| `/admin/medicine-info/:medicineId` | same file (`AdminMedicineInfoReview`) | Admin: generate, edit, safety flags, publish / reject, history |
| `/medicines/:id` | `AiMedicineInfo` component in the same file, placed in Member 2's `MedicineDetails.jsx` | Everyone |

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/medicineInfo.routes.js` |
| Controller | `backend/src/controllers/medicineInfo.controller.js` |
| Service | `backend/src/services/medicineInfo.service.js` (rules and statuses) |
| AI | `backend/src/services/ai.service.js` (prompt, Gemini call, demo generator, `cleanContent`, `safetyCheck`) |
| Validation | `backend/src/validators/member4.validators.js` (Feature 4 section) |
| Model | `backend/src/models/MedicineInfo.js` (`DISCLAIMER`) |
| Config | `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), `AI_TIMEOUT_MS` in `.env` → `config/env.js` (`ai`) |
| Registry | `backend/src/routes/features.js` (`medicineInfo`) |

No new npm package: Gemini is called with Node's built-in `fetch`.

## How to test

Seed a **local** test database and log in as `admin@example.test` (password `DemoPass-123`), then open **AI Medicine Info**.

1. **Pending review** lists Seclo 20 and Moxacil 500 (Moxacil has 2 flags).
2. Open Moxacil 500: the red box shows "Dose instruction" and "Dose frequency", and **Publish** is disabled. Delete the line "Take 1 capsule three times a day for 7 days" from Common uses, click **Save changes**, then **Publish**.
3. Open **Medicines → Moxacil 500** (any account or logged out): the **About this medicine** card and the disclaimer appear. Seclo 20's page shows no card, because it is still Pending.
4. On **Not generated**, open Napa Extend and click **Generate with AI**. With no key the details card says "Demo generator".
5. To use real Gemini, put a key in `backend/.env` (`GEMINI_API_KEY=...`, free at Google AI Studio) and restart the backend.

Expected API errors: a patient token on `/api/admin/medicine-info` returns 403; publishing a flagged summary returns 400 with the flags; rejecting without a note returns 400; publishing twice returns 409; an invalid id returns 400.

## Demo data

The seed creates five summaries with the demo generator: Napa and Fexo 120 **Published**, Seclo 20 **Pending**, Moxacil 500 **Pending** with a dose line added on purpose (2 flags), and Alatrol **Rejected** with a note. It clears the `medicineinfos` collection.

## Known limitations

- One summary per medicine; regenerating replaces the previous text (the history keeps what happened, not old versions).
- The safety check is pattern-based: it catches common wording, not every possible phrasing, which is why an admin review is still required.
- The demo generator's text covers the generic names in the demo data; other medicines get a general placeholder.
