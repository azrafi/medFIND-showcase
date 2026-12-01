/**
 * STUB (showcase): DB-only notifications. The full version also emails via SendGrid;
 * here notify() only stores the in-app Notification and sendEmail() just logs.
 */
const { Notification } = require('../models');

async function sendEmail(to, subject) {
  console.log(`[email:stub] to=${to} subject="${subject}" (email disabled in showcase)`);
  return { mocked: true };
}

/** Creates an in-app notification. Never throws: a failed notification must not fail the business action. */
async function notify(userId, { type, title, message, data }) {
  try {
    await Notification.create({ user: userId, type, title, message, data });
  } catch (err) {
    console.error('[notify] failed:', err.message);
  }
}

async function listForUser(userId, { unreadOnly = false } = {}) {
  const filter = { user: userId, ...(unreadOnly ? { read: false } : {}) };
  return Notification.find(filter).sort({ createdAt: -1 }).limit(50);
}

module.exports = { notify, sendEmail, listForUser, emailMode: 'disabled' };
