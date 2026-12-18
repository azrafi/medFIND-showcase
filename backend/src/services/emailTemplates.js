/**
 * Member 2 - Email Notifications: the content of every email. Each function returns { subject, html }.
 * layout() escapes all the text it receives, so templates can pass user-provided text as it is.
 */
const env = require('../config/env');
const { medicineName } = require('../utils/helpers');

const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const link = (path) => `${env.email.appBaseUrl}${path}`;
const money = (amount) => `Tk ${Number(amount).toFixed(2)}`;
const dateTime = (date) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', hour12: true, timeZone: 'Asia/Dhaka' }).format(new Date(date));

/**
 * Plain layout used by every email: header, message, optional details, button and small print.
 * @param {{ title: string, name?: string, paragraphs: string[], rows?: [string, any][], button: { label: string, path: string }, footnote?: string }} content
 */
function layout({ title, name, paragraphs, rows = [], button, footnote }) {
  const url = escapeHtml(link(button.path));
  const p = (text) => `<p style="margin:0 0 14px;line-height:1.5">${escapeHtml(text)}</p>`;
  const details = rows.filter(([, value]) => value !== undefined && value !== null && value !== '').map(([label, value]) =>
    `<tr><td style="padding:6px 16px 6px 0;color:#64748b;vertical-align:top">${escapeHtml(label)}</td><td style="padding:6px 0;font-weight:bold">${escapeHtml(value)}</td></tr>`).join('');
  return `<div style="background:#f1f5f9;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#0f172a">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px">
<div style="background:#0f766e;color:#ffffff;padding:16px 24px;font-size:18px;font-weight:bold;border-radius:8px 8px 0 0">MedFind BD</div>
<div style="padding:24px">
<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(title)}</h1>
${name ? p(`Hello ${name},`) : ''}
${paragraphs.filter(Boolean).map(p).join('\n')}
${details ? `<table style="margin:0 0 16px;border-collapse:collapse;font-size:14px">${details}</table>` : ''}
<p style="margin:20px 0"><a href="${url}" style="display:inline-block;background:#0f766e;color:#ffffff;padding:11px 20px;border-radius:6px;text-decoration:none;font-weight:bold">${escapeHtml(button.label)}</a></p>
<p style="margin:0 0 14px;font-size:12px;color:#64748b">If the button does not work, open this link:<br>${url}</p>
${footnote ? `<p style="margin:0;font-size:12px;color:#64748b">${escapeHtml(footnote)}</p>` : ''}
</div></div></div>`;
}

// ---------- Account ----------

function verifyEmail(user, token, hours) {
  return {
    subject: 'Verify your MedFind BD email',
    html: layout({
      title: 'Verify your email',
      name: user.name,
      paragraphs: ['Thanks for joining MedFind BD. Please confirm that this email address is yours.'],
      button: { label: 'Verify email', path: `/verify-email?token=${token}` },
      footnote: `This link works once and expires in ${hours} hours. If you did not create this account, ignore this email.`,
    }),
  };
}

function resetPassword(user, token, minutes) {
  return {
    subject: 'Reset your MedFind BD password',
    html: layout({
      title: 'Reset your password',
      name: user.name,
      paragraphs: ['We received a request to reset the password of your MedFind BD account.'],
      button: { label: 'Choose a new password', path: `/reset-password?token=${token}` },
      footnote: `This link works once and expires in ${minutes} minutes. If you did not ask for this, ignore this email: your password stays the same.`,
    }),
  };
}

// ---------- Reservations ----------

const medicineLine = (r) => `${medicineName(r.medicineSnapshot)} x ${r.quantity}`;

function newReservation(owner, r, patientName) {
  return {
    subject: `New reservation request ${r.code}`,
    html: layout({
      title: `New reservation request ${r.code}`,
      name: owner.name,
      paragraphs: [`${patientName} sent a reservation request to ${r.pharmacySnapshot.name}. Please confirm or reject it.`],
      rows: [
        ['Patient', patientName],
        ['Medicine', medicineLine(r)],
        ['Total', money(r.totalPrice)],
        ['Pickup time', dateTime(r.pickupAt)],
        ['Prescription', r.prescription && r.prescription.url ? 'Attached' : 'Not attached'],
      ],
      button: { label: 'Open the request', path: `/owner/reservations/${r._id}` },
    }),
  };
}

const STATUS_EMAILS = {
  Confirmed: (r) => ({
    subject: `Reservation ${r.code} confirmed`,
    text: `${r.pharmacySnapshot.name} confirmed your reservation. We will email you when it is ready for pickup.`,
    rows: [['Pickup time', dateTime(r.pickupAt)]],
  }),
  ReadyForPickup: (r) => ({
    subject: `Reservation ${r.code} is ready for pickup`,
    text: `Your medicine is ready at ${r.pharmacySnapshot.name}.`,
    rows: [['Pickup time', dateTime(r.pickupAt)], ['Collect before', dateTime(r.pickupDeadline)]],
  }),
  Rejected: (r) => ({
    subject: `Reservation ${r.code} rejected`,
    text: `${r.pharmacySnapshot.name} could not accept your reservation.`,
    rows: [['Reason', r.rejection.reason], ['Message', r.rejection.message]],
  }),
  Expired: (r) => ({
    subject: `Reservation ${r.code} expired`,
    text: `Your reservation at ${r.pharmacySnapshot.name} expired because it was not collected before the pickup deadline. The medicine is no longer held for you.`,
    rows: [['Pickup deadline', dateTime(r.pickupDeadline)]],
  }),
};

/** Email to the patient for a new status, or null for a status that is not emailed (e.g. Collected). */
function reservationStatus(patient, r) {
  if (!STATUS_EMAILS[r.status]) return null;
  const { subject, text, rows } = STATUS_EMAILS[r.status](r);
  return {
    subject,
    html: layout({
      title: subject,
      name: patient.name,
      paragraphs: [text],
      rows: [['Pharmacy', r.pharmacySnapshot.name], ['Medicine', medicineLine(r)], ['Total', money(r.totalPrice)], ...rows],
      button: { label: 'View reservation', path: `/reservations/${r._id}` },
    }),
  };
}

// ---------- Complaints, payments, anything else ----------

/** Built from the in-app record, for the patient, the pharmacy owner, or a suspended/reinstated pharmacy. */
function complaintUpdate(user, { title, message, data = {} }) {
  let path = '/owner/pharmacy';
  if (data.complaintId) path = user.role === 'patient' ? `/complaints/${data.complaintId}` : '/owner/complaints';
  return {
    subject: title,
    html: layout({ title, name: user.name, paragraphs: [message], button: { label: 'View details', path } }),
  };
}

function paymentConfirmed(user, { reservationId, code, pharmacy, amount, type, tranId, paidAt }) {
  return {
    subject: `Payment received for reservation ${code}`,
    html: layout({
      title: 'Payment received',
      name: user.name,
      paragraphs: [`We received your payment for reservation ${code}.`],
      rows: [
        ['Pharmacy', pharmacy],
        ['Amount paid', money(amount)],
        ['Payment type', { advance: 'Advance', full: 'Full payment' }[type] || type],
        ['Transaction ID', tranId],
        ['Paid at', dateTime(paidAt || new Date())],
      ],
      button: { label: 'View reservation', path: `/reservations/${reservationId}` },
    }),
  };
}

function paymentRefunded(user, { reservationId, code, pharmacy, amount, reason, tranId, refundedAt }) {
  return {
    subject: `Payment refunded for reservation ${code}`,
    html: layout({
      title: 'Payment refunded',
      name: user.name,
      paragraphs: [`We could not use your payment for reservation ${code}, so the full amount was refunded to your card. You do not have to do anything.`],
      rows: [
        ['Reason', reason],
        ['Pharmacy', pharmacy],
        ['Amount refunded', money(amount)],
        ['Transaction ID', tranId],
        ['Refunded at', dateTime(refundedAt)],
      ],
      button: { label: 'View reservation', path: `/reservations/${reservationId}` },
    }),
  };
}

/** Used by sendEmail(to, subject) when the caller has no content of its own. */
function simple(subject) {
  return layout({ title: subject, paragraphs: ['Log in to MedFind BD to see the details.'], button: { label: 'Open MedFind BD', path: '/' } });
}

module.exports = { escapeHtml, verifyEmail, resetPassword, newReservation, reservationStatus, complaintUpdate, paymentConfirmed, paymentRefunded, simple };
