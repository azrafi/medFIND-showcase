# Online Payment (Stripe Test Mode)

Module 3, Member 1 (Audrija Chowdhury).

Patients can pay for a confirmed reservation online, as an advance or in full, or choose to pay at the pharmacy. Payments run on **Stripe Checkout in test mode**, the external API integration of this feature. No real money is ever charged: the backend refuses any key that does not start with `sk_test_`.

## What it does

- **Patient:**
  - **My payments** lists the reservations that can be paid or have a payment.
  - The payment page offers **Pay advance** (30% of the total, at least Tk 100), **Pay full amount** (or the remaining amount) and **Pay at pharmacy instead**.
  - Paying opens the Stripe page. Afterwards the patient lands on a receipt, which can be printed.
  - The reservation page shows the payment status, and a **Pay** button while something can still be paid or chosen.
- **Pharmacy owner:**
  - **Payments** lists the online payments of their own pharmacy, with a **Refund** button for successful ones.
  - The reservation detail page shows the payment status. Owners cannot pay, so there is no Pay button there.

## Payment status

| Status of a reservation | Meaning |
|---|---|
| `Unpaid` | Nothing paid yet |
| `AdvancePaid` | Part of the total is paid online |
| `Paid` | The whole total is paid online |
| `PayAtPharmacy` | The patient pays in person. If an advance was paid, it is shown as "Advance paid, rest at pharmacy" with the amount still due |
| `Refunded` | A payment was refunded and nothing is paid now |

Each attempt is one row in the `payments` collection: `Pending` -> `Success`, `Failed` or `Cancelled`; `Success` -> `Refunded`.

## Flow

```
Pay -> Pending payment -> Stripe page -> back to the API -> the API asks Stripe -> Success -> receipt
                                                                              \-> cannot be kept -> Refunded
```

1. `POST /reservations/:id/payment` creates a Pending payment and a Stripe Checkout Session, and returns the address of the Stripe page (`gatewayUrl`).
2. After paying, Stripe sends the browser to `BACKEND_URL/api/payments/stripe/return`; the back link goes to `.../cancel`.
3. The API asks Stripe what happened to the session and checks the amount, the currency and the transaction ID. What the browser says is never trusted.
4. The payment and the reservation are updated in one transaction, and the browser goes to `FRONTEND_URL/payments/:paymentId`.
5. The patient gets an in-app notification and an email, see [Email Notifications](email_notifications.md).

## Rules

- **When:** only the patient who made the reservation can pay, and only while it is Confirmed or Ready for pickup.
- **Minimum:** an online payment is at least Tk 100, because Stripe does not accept very small amounts.
- **Remainder under Tk 100:** it cannot be paid online. The patient can set it to "pay at pharmacy"; the advance stays recorded. A remainder of Tk 100 or more is paid online.
- **One open payment page per reservation:**
  - Choosing the same amount again reopens the same Stripe page. Another choice closes the old page first.
  - Of several requests at the same moment only one creates a page. The others get that page or a 409, "A payment page is already being opened".
- **Never more than the total:** if a second payment still completes, for example on an old page, it is not counted and is refunded automatically.
- **Closed reservations:** when a payment completes, the reservation is checked again. If it is no longer Confirmed or Ready for pickup, the payment is refunded automatically.
- **Automatic refunds** are recorded as Refunded with the reason. The patient gets an in-app notification and a "Payment refunded" email, and no payment confirmation. If Stripe cannot refund at that moment, the receipt says "Refund in progress". It is tried again when the receipt is opened, and the owner can also press **Refund**.
- **Cancelling:**
  - A reservation with a successful online payment cannot be cancelled by the patient (409). The page shows a message to contact the pharmacy for a refund. After a full refund it can be cancelled again.
  - Cancelling an unpaid reservation also closes its open Stripe page. If Stripe cannot be reached, the reservation is still cancelled, and a later payment is refunded automatically.
- **Owner refunds:** always the full payment. Rejecting a paid reservation does not refund it by itself, so the owner refunds it in **Payments**. An owner's refund sends no email.

## Environment variables

Set these in `backend/.env` (placeholders are in `backend/.env.example`), then restart the API.

| Variable | Meaning |
|---|---|
| `STRIPE_SECRET_KEY` | Secret key of a Stripe **test** account, `sk_test_...`. Secret: never commit it or use it in the frontend. Without it, online payment answers 503 and everything else works |
| `BACKEND_URL` | Address of the API, where Stripe sends the browser back to. Default `http://localhost:5000` |
| `FRONTEND_URL` | Address of the website, where the API then sends the browser. Default `http://localhost:5173` |

**`FRONTEND_URL` and `APP_BASE_URL` must be the same value.** Both are the address of the website: `FRONTEND_URL` is used after a payment, `APP_BASE_URL` for the links in emails. If they differ, one of the two leads to the wrong site, where the patient is not logged in.

## Stripe setup

1. Create a free account at https://dashboard.stripe.com/register. It does not need to be activated for test mode.
2. Make sure the dashboard is in **test mode** (or a sandbox).
3. Under **Developers > API keys**, copy the **Secret key**. It starts with `sk_test_`.
4. Put it in `backend/.env` as `STRIPE_SECRET_KEY` and restart the API.

## API

All paths are under `/api`.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/payments/my-reservations` | patient | Own reservations that can be paid or have a payment, each with its `options` |
| GET | `/reservations/:reservationId/payment` | patient (own) | Returns `reservation`, `options` (what can be paid now) and earlier `payments` |
| POST | `/reservations/:reservationId/payment` | patient (own) | Body: `type` (`advance` or `full`). Returns `paymentId`, `tranId`, `amount`, `gatewayUrl` |
| POST | `/reservations/:reservationId/pay-at-pharmacy` | patient (own) | Records "pay at pharmacy" for the total, or for a remainder under Tk 100 |
| GET | `/payments/:paymentId` | patient (own), owner (own pharmacy) | Receipt. Checks a Pending payment with Stripe again |
| GET | `/payments/stripe/return` | none | Stripe sends the browser here after paying. Redirects to the website |
| GET | `/payments/stripe/cancel` | none | Stripe's back link. Closes the payment and redirects |
| GET | `/owner/payments` | owner | Payments of the own pharmacy, without Pending ones |
| POST | `/owner/payments/:paymentId/refund` | owner | Refunds a successful payment in full |

`GET /reservations/:id` (Reservation Status Tracking) also returns `payment` (`status`, `amountPaid`, `remaining`, `dueAtPharmacy`, `canPay`) and `cancelBlockedReason`.

Errors: 400 for an unknown `type` or a bad ID; 401 without a token; 403 for the wrong role; 404 for someone else's reservation or payment; 409 when there is nothing to pay, the choice is not available, a page is already being opened, or the payment cannot be refunded; 502 if Stripe cannot be reached or refuses; 503 without a test key.

## Pages

| Route | File | Access |
|---|---|---|
| `/payments` | `frontend/src/pages/member1/payments.jsx` (`MyPayments`) | patients |
| `/reservations/:id/pay` | same file (`PayReservation`) | patients |
| `/payments/:id` | same file (`PaymentReceipt`) | patients and owners |
| `/owner/payments` | same file (`OwnerPayments`) | owners |
| `/reservations/:id`, `/owner/reservations/:id` | `PaymentCard` from the same file, in `ReservationTimeline.jsx` and `OwnerReservationDetail.jsx` (Member 2) | patients, owners |

## Code

| Layer | File |
|---|---|
| Routes | `backend/src/routes/payment.routes.js` |
| Controller | `backend/src/controllers/payment.controller.js` |
| Rules, recording and refunds | `backend/src/services/payment.service.js` (`startPayment`, `claimPayment`, `settle`, `refundReasonFor`, `refund`) |
| Stripe API calls | `backend/src/services/stripe.js` |
| Cancel rule | `backend/src/services/reservationStatus.service.js` (`cancelReservation`) |
| Notifications | `backend/src/services/notification.service.js` (`notifyPaymentConfirmed`, `notifyPaymentRefunded`), `emailTemplates.js` |
| Models | `backend/src/models/Payment.js`; `Reservation.js` (`paymentStatus`, `amountPaid`, `openPayment`) |
| Registry | `backend/src/routes/features.js` (`payment`) |

**Simultaneous requests:** starting, recording and refunding a payment each run in a MongoDB transaction that writes to the reservation. If two happen at once, MongoDB repeats one of them, which then sees the result of the other. Cancelling checks "nothing paid" and changes the status in one update. This is why a replica set is needed.

## How to test

Set up a local database, the API and the website as in [RUN.md](../../RUN.md), and add a Stripe test key. Never use a real card. In test mode these numbers work with any future expiry date, any CVC and any name:

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | Payment succeeds |
| `4000 0025 0000 3155` | Asks for 3D Secure confirmation first |
| `4000 0000 0000 9995` | Declined, insufficient funds |
| `4000 0000 0000 0002` | Declined |

Demo accounts (password `DemoPass-123`): `patient@example.test` and `owner@example.test` (Demo Pharmacy).

1. As the patient, reserve 50 Alatrol at Demo Pharmacy (Tk 150). The reservation page shows **Unpaid** and no Pay button yet.
2. As the owner, confirm it. The patient now sees **Pay**.
3. Choose **Pay advance - Tk 100.00** and pay with `4242 4242 4242 4242`. The receipt shows "Payment successful", and the API console shows one `[email:log]` "Payment received".
4. Open the reservation: **Advance paid**, and Cancel is replaced by the message about a refund.
5. Open the payment page and choose **Pay the remaining Tk 50.00 at the pharmacy**. The reservation, the receipt and the owner's page show "Advance paid, rest at pharmacy".
6. As the owner, open **Payments** and refund it. The patient can cancel again.

To see the rules at work, use a new reservation each time:

- **One page:** open the payment page in two tabs and choose the full amount in both. Both lead to the same Stripe page. If you click at the same moment, one tab may show the 409 message instead.
- **Closed page:** leave the Stripe page open and cancel the reservation in another tab. The Stripe page can no longer be paid.
- **Automatic refund:** leave the Stripe page open, reject the reservation as the owner, then pay. The receipt says the payment was refunded automatically, and the API console shows "Payment refunded" and no "Payment received".

## Known limitations

- There is no Stripe webhook, because a local API cannot be reached from the internet. If a patient pays and closes the tab before Stripe sends them back, the payment is recorded when its receipt is opened, another payment is started, or the reservation is cancelled.
- Reservations that were refunded before the `Refunded` status existed still show Unpaid.
