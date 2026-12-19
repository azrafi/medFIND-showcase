/** Member 2 - Email Notifications: stores the in-app notification and sends the matching email. */
const { Notification, User } = require('../models');
const { deliver, getMode } = require('./email.service');
const templates = require('./emailTemplates');

/** Emails chosen by notification type, for callers that do not pass their own. */
const EMAIL_BY_TYPE = { complaint_update: templates.complaintUpdate };

/** Sends one email in the background. Never rejects. Without html, a short "log in to see the details" email is sent. */
async function sendEmail(to, subject, html) {
  try {
    return await deliver({ to, subject, html: html || templates.simple(subject) });
  } catch (err) {
    console.error('[email] failed:', err.message); // callers do not wait, so an error here must not escape
    return { sent: false, mocked: false };
  }
}

async function emailUser(userId, record, build) {
  const user = await User.findById(userId).select('name email role isActive');
  if (!user || !user.isActive) return;
  const mail = build(user, record);
  if (mail) await sendEmail(user.email, mail.subject, mail.html);
}

/**
 * Creates an in-app notification and, if there is an email for it, sends that too.
 * Never throws: a failed notification must not fail the business action. Callers do not wait for it.
 * @param {{ email?: false | ((user, record) => ({ subject: string, html: string } | null)) }} options
 *   email: builds the email content; false = in-app only; not given = chosen by type (most types have none)
 */
async function notify(userId, { type, title, message, data }, { email = EMAIL_BY_TYPE[type] } = {}) {
  try {
    await Notification.create({ user: userId, type, title, message, data });
  } catch (err) {
    console.error('[notify] failed:', err.message);
  }
  if (!email) return;
  try {
    await emailUser(userId, { type, title, message, data }, email);
  } catch (err) {
    console.error('[notify] email failed:', err.message);
  }
}

/**
 * In-app notification and email for a successful online payment. Called once per payment by payment.service.
 * @param {{ reservationId, code: string, pharmacy: string, amount: number, type?: string, tranId?: string, paidAt?: Date }} payment
 */
function notifyPaymentConfirmed(patientId, payment) {
  return notify(patientId, {
    type: 'payment',
    title: `Payment received for ${payment.code}`,
    message: `We received your payment of Tk ${payment.amount} for reservation ${payment.code}.`,
    data: { reservationId: payment.reservationId },
  }, { email: (user) => templates.paymentConfirmed(user, payment) });
}

/**
 * In-app notification and email for a payment that was refunded automatically. Called once per payment by payment.service.
 * @param {{ reservationId, code: string, pharmacy: string, amount: number, reason: string, tranId: string, refundedAt: Date }} payment
 */
function notifyPaymentRefunded(patientId, payment) {
  return notify(patientId, {
    type: 'payment',
    title: `Payment refunded for ${payment.code}`,
    message: `Your payment of Tk ${payment.amount} for reservation ${payment.code} was refunded. ${payment.reason}.`,
    data: { reservationId: payment.reservationId },
  }, { email: (user) => templates.paymentRefunded(user, payment) });
}

async function listForUser(userId, { unreadOnly = false } = {}) {
  const filter = { user: userId, ...(unreadOnly ? { read: false } : {}) };
  return Notification.find(filter).sort({ createdAt: -1 }).limit(50);
}

module.exports = { notify, sendEmail, listForUser, notifyPaymentConfirmed, notifyPaymentRefunded, emailMode: getMode() };
