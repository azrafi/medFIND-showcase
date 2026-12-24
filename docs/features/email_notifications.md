# Email Notifications

Module 3, Member 2 (Abdullah Al Zahur Rafi).

MedFind BD sends emails for account verification, password reset, new reservation requests, reservation status changes, complaint updates, payment confirmations and automatic refunds. Emails go through the **EmailJS REST API**, the external API integration of this feature.

## Why EmailJS and not SendGrid

The requirement names SendGrid, but SendGrid no longer has a free plan, and the other providers we tried needed a phone verification that failed. EmailJS has a free plan (200 emails a month) and sends through a normal Gmail account. Only `backend/src/services/email.service.js` knows about EmailJS, so the provider can be changed there without touching any feature.

## Emails

| Email | Sent when | To | Link |
|---|---|---|---|
| Verify your email | Someone registers, or asks for a new link | New user | `/verify-email?token=...` (24 hours, works once) |
| Reset your password | "Forgot password?" is used | Account owner | `/reset-password?token=...` (30 minutes, works once) |
| New reservation request | A patient sends a request or a reorder | Pharmacy owner | `/owner/reservations/:id` |
| Reservation confirmed | The owner confirms | Patient | `/reservations/:id` |
| Reservation ready for pickup | The owner marks it ready | Patient | `/reservations/:id`, with the "collect before" time |
| Reservation rejected | The owner rejects | Patient | `/reservations/:id`, with the reason and message |
| Reservation expired | The pickup deadline passes (scheduled job, admin trigger, or a late status change) | Patient | `/reservations/:id` |
| Complaint update | A complaint is filed, answered or changes status; a pharmacy is suspended or reinstated | The same person who gets the in-app notification | `/complaints/:id` for patients, `/owner/complaints` or `/owner/pharmacy` for owners |
| Stock alert (**off by default**) | New low-stock or expiry alerts, only if `EMAIL_STOCK_ALERTS=true` | Pharmacy owner | Home page |
| Payment received | An online payment (advance, full or the rest) is recorded as successful, see [below](#payment-confirmation) | Patient | `/reservations/:id` |
| Payment refunded | An online payment was refunded automatically, because the reservation was already paid or closed | Patient | `/reservations/:id`, with the reason |

These stay in-app only, to save the monthly quota: reservation collected, reservation cancelled by the patient, pharmacy verification decisions, and stock alerts unless they are switched on (an hourly job creates them).

All emails use one plain layout: a MedFind BD header, the message, the details, and a button with the same link written below it. Names, messages and other user text are escaped. Times are Bangladesh time.

## How it works

- **In-app notifications are kept.** `notify()` first stores the notification, then sends the email if there is one for it.
- **A request never waits for an email and never fails because of one.** Errors are written to the API console. The private key is never printed.
- **One email at a time.** EmailJS accepts one request per second, so emails wait in a short queue in memory.
- **Account verification:** new accounts start with `emailVerified: false`. They can log in, search and browse, but every patient, owner and admin action is refused (403, in `middleware/auth.js` `authorize`) until the link in the email is opened, so a made-up address cannot be used. Those pages show **Verify your email first** with a **Resend email** button instead. Accounts made before this feature, and the demo accounts, have no value there and are not affected.
- **Password reset:** the answer is the same whether the email has an account or not. The lookup happens after the answer is sent, so its timing does not give it away either. A successful reset also marks the email as verified.
- **Links:** the token is 32 random bytes. Only its SHA-256 hash is stored, with an expiry. Asking for a new link cancels the older one.
- **Limits:** one verification and one reset email per account per minute, and 20 requests per 15 minutes per IP address.

## Modes

| Mode | When | What happens |
|---|---|---|
| **log** (default) | `EMAIL_MODE` is not `emailjs`, or any of the four EmailJS values is missing | Nothing is sent. The API console shows `[email:log]` with the recipient, subject, text and link |
| **emailjs** | `EMAIL_MODE=emailjs` and all four values are set | Emails are really sent and use the monthly quota. The console shows `[email] sent` or `[email] failed` |

Addresses ending in `@example.test` (all demo accounts) are **always** logged and never sent. With `NODE_ENV=production` the log shows only recipient and subject, because the links are secret.

## Environment variables

Set these in `backend/.env` (placeholders are in `backend/.env.example`), then restart the API.

| Variable | Meaning |
|---|---|
| `EMAIL_MODE` | `log` or `emailjs` |
| `EMAILJS_SERVICE_ID` | ID of the EmailJS email service |
| `EMAILJS_TEMPLATE_ID` | ID of the one generic template |
| `EMAILJS_PUBLIC_KEY` | Public key of the account |
| `EMAILJS_PRIVATE_KEY` | Private key of the account. Secret: never commit it or use it in the frontend |
| `EMAIL_STOCK_ALERTS` | `true` also emails stock alerts. Default `false` |
| `APP_BASE_URL` | Address of the website, used for links in emails, e.g. `http://localhost:5173`. Must be the same value as `FRONTEND_URL` ([Online Payment](online_payment.md)) |

## EmailJS setup

1. Create a free account at https://www.emailjs.com.
2. **Email Services > Add New Service > Gmail.** Connect the Gmail account that will send the emails and allow "Send email on your behalf". Copy the **Service ID**.
3. **Email Templates > Create New Template.** Set these fields, save, and copy the **Template ID**:

   | Field | Value |
   |---|---|
   | To Email | `{{to_email}}` |
   | Subject | `{{subject}}` |
   | Content (use the code editor and remove the sample text) | `{{{html}}}` |

   The content needs **three** braces. With two, EmailJS escapes the HTML and the email shows the code instead of the page.
4. **Account > Security:** set API access to **Server-side** mode, so calls from the backend are accepted and must include the private key.
5. **Account > General > API Keys:** copy the **Public Key** and **Private Key**.
6. Put the four values in `backend/.env`, set `EMAIL_MODE=emailjs`, and restart the API.

The backend sends `POST https://api.emailjs.com/api/v1.0/email/send` with `service_id`, `template_id`, `user_id` (public key), `accessToken` (private key) and `template_params` (`to_email`, `subject`, `html`).

## API

All paths are under `/api`.

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/verify-email` | none | Body `{ token }`. Marks the email as verified |
| POST | `/auth/resend-verification` | logged in | Sends a new verification link |
| POST | `/auth/forgot-password` | none | Body `{ email }`. Always answers 200 with the same message |
| POST | `/auth/reset-password` | none | Body `{ token, password }`. Same password rule as registering (8 to 72 characters) |

Errors: 400 for validation errors and for a link that is invalid, expired or already used; 401 for resending without a token; 409 if the email is already verified; 429 for asking again too soon.

## Pages

| Route | File |
|---|---|
| `/verify-email` | `frontend/src/pages/member2/VerifyEmail.jsx` |
| `/forgot-password` | `frontend/src/pages/member2/ForgotPassword.jsx` |
| `/reset-password` | `frontend/src/pages/member2/ResetPassword.jsx` |
| Notice on every page with the normal layout, and the **Verify your email first** screen (`RequireRole` in `components/layouts.jsx`) | `frontend/src/pages/member2/VerifyEmailNotice.jsx` |

The login page has a **Forgot password?** link.

## Code

| Layer | File |
|---|---|
| Sending (EmailJS, modes, queue) | `backend/src/services/email.service.js` |
| Email content | `backend/src/services/emailTemplates.js` |
| In-app record + email | `backend/src/services/notification.service.js` (`notify`, `sendEmail`, `listForUser`, `notifyPaymentConfirmed`, `notifyPaymentRefunded`) |
| Verification and reset | `backend/src/services/accountEmail.service.js`, `controllers/emailNotifications.controller.js`, `routes/emailNotifications.routes.js` |
| Validation | `backend/src/validators/member2.validators.js` (Feature 4 section) |
| Models | `backend/src/models/EmailToken.js` (new), `User.js` (`emailVerified`) |
| Triggers | `auth.controller.js` (register), `reservationRequest.service.js`, `reservationStatus.service.js`, `complaint.service.js` (existing `notify` calls), `payment.service.js` (`settle`), `alert.service.js` |
| Registry | `backend/src/routes/features.js` (`emailNotifications`) |

### Sending an email from another feature

Pass a function that builds the content as the third argument of `notify`. It receives the user being notified:

```js
notify(userId, { type, title, message, data }, { email: (user) => ({ subject, html }) });
```

Without it, the notification is in-app only. The exception is type `complaint_update`, which has its own email.

### Payment confirmation

`settle()` in `backend/src/services/payment.service.js` (Member 1's Online Payment) calls `notifyPaymentConfirmed(patientId, payment)` with the reservation ID and code, pharmacy name, amount, type (`advance` or `full`), transaction ID and paid time. It stores the in-app notification and sends the email.

It is called **after** the transaction that records the payment as Success, and only by the call that recorded it. If Stripe sends the browser back twice, or the receipt page is refreshed, no second email is sent. An advance and the later rest are two payments, so each gets its own email. Failed and cancelled payments, "pay at pharmacy" and refunds made by the owner send nothing. The payment code does not wait for the email, and a failing email does not affect the payment.

A payment that had to be refunded automatically gets no confirmation. `refund()` calls `notifyPaymentRefunded(patientId, payment)` once instead, with the amount, the reason and the refund time.

## How to test

**Without sending anything** (log mode, with a local database as described in [RUN.md](../../RUN.md)):

1. Start the API and the website. Create an account with any address: the verification link appears in the API console, and the website shows the notice.
2. Open **Favourites**: it says **Verify your email first**. Then open the link. The notice disappears and the page works. Opening it again says it has already been used.
3. Log out, choose **Forgot password?**, and open the link from the console.
4. As `patient@example.test`, reserve a medicine at Demo Pharmacy. As `owner@example.test`, confirm it, mark it ready, or reject another one. Each step prints the email.

**With one real email:** complete the EmailJS setup, then register with your own address. The console should show `[email] sent`, and EmailJS lists the message under **Email History**. Set `EMAIL_MODE=log` again afterwards to save the quota.

| Problem | Likely cause |
|---|---|
| Only `[email:log]` lines although `EMAIL_MODE=emailjs` | One of the four values is missing (the API names it when it starts), or the address ends in `@example.test` |
| `EmailJS answered 403` | API access is not in Server-side mode, or the private key is wrong |
| `EmailJS answered 400` or `404` | Wrong service ID, template ID or public key |
| The email shows HTML code | The template uses `{{html}}` instead of `{{{html}}}` |
| Nothing arrives | Check the spam folder and the EmailJS Email History |

## Known limitations

- In log mode nobody receives the verification link, so a deployed site needs `EMAIL_MODE=emailjs` and all four values. Otherwise new accounts cannot be used.
- An email that fails is logged and not tried again, and emails still waiting in the queue are lost if the API stops.
- Expired reservations are found by a job that runs in every API connected to the same database. Only the first one to expire a reservation sends the email, so if that one is in log mode, the email is only logged there.
- Changing the password does not log out devices that are already logged in. Their login ends by itself after `JWT_EXPIRES_IN` (7 days by default).
- There is no page to change the email address of an account.
