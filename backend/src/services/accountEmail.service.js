/** Member 2 - Email Notifications: account verification and password reset links. */
const crypto = require('crypto');
const { EmailToken, User } = require('../models');
const ApiError = require('../utils/ApiError');
const { sendEmail } = require('./notification.service');
const templates = require('./emailTemplates');

const VERIFY = 'verify-email';
const RESET = 'reset-password';
const VERIFY_HOURS = 24;
const RESET_MINUTES = 30;
const RESEND_WAIT_MS = 60 * 1000; // saves email quota when a button is pressed repeatedly

const hash = (token) => crypto.createHash('sha256').update(token).digest('hex');

/** Creates a new link token and cancels the user's older unused ones. Returns the plain token (never stored). */
async function issueToken(user, purpose, lifetimeMs) {
  const token = crypto.randomBytes(32).toString('hex');
  await EmailToken.deleteMany({ user: user._id, purpose, usedAt: null });
  await EmailToken.create({ user: user._id, purpose, tokenHash: hash(token), expiresAt: new Date(Date.now() + lifetimeMs) });
  return token;
}

const sentRecently = (user, purpose) =>
  EmailToken.exists({ user: user._id, purpose, createdAt: { $gt: new Date(Date.now() - RESEND_WAIT_MS) } });

/** Marks a token as used and returns it. One atomic update, so a link cannot be used twice at the same moment. */
async function claimToken(token, purpose) {
  const tokenHash = hash(token);
  const now = new Date();
  const claimed = await EmailToken.findOneAndUpdate({ tokenHash, purpose, usedAt: null, expiresAt: { $gt: now } }, { usedAt: now });
  if (claimed) return claimed;

  const known = await EmailToken.findOne({ tokenHash, purpose });
  if (!known) throw ApiError.badRequest('This link is not valid. If you asked for a new one, use the link in the latest email.');
  throw ApiError.badRequest(known.usedAt ? 'This link has already been used' : 'This link has expired. Please ask for a new one.');
}

// ---------- Account verification ----------

async function sendVerification(user) {
  const token = await issueToken(user, VERIFY, VERIFY_HOURS * 60 * 60 * 1000);
  const { subject, html } = templates.verifyEmail(user, token, VERIFY_HOURS);
  sendEmail(user.email, subject, html); // not awaited: never rejects, and the request should not wait for it
}

/** Called after registering. Never rejects, so an email problem cannot undo or fail the sign-up. */
async function startVerification(user) {
  await sendVerification(user).catch((err) => console.error('[email] verification not sent:', err.message));
}

async function resendVerification(user) {
  if (user.emailVerified) throw ApiError.conflict('Your email is already verified');
  if (await sentRecently(user, VERIFY)) throw new ApiError(429, 'An email was sent a moment ago. Please wait a minute before asking again.');
  await sendVerification(user);
  return { email: user.email };
}

async function verifyEmail({ token }) {
  const { user } = await claimToken(token, VERIFY);
  const updated = await User.findByIdAndUpdate(user, { emailVerified: true }, { new: true });
  if (!updated) throw ApiError.badRequest('This account no longer exists');
  return { email: updated.email };
}

// ---------- Password reset ----------

/** Does nothing for an unknown or disabled account; the caller answers the same way in every case. */
async function requestPasswordReset({ email }) {
  const user = await User.findOne({ email: email.toLowerCase(), isActive: true });
  if (!user || (await sentRecently(user, RESET))) return;
  const token = await issueToken(user, RESET, RESET_MINUTES * 60 * 1000);
  const { subject, html } = templates.resetPassword(user, token, RESET_MINUTES);
  await sendEmail(user.email, subject, html);
}

async function resetPassword({ token, password }) {
  const claimed = await claimToken(token, RESET);
  const user = await User.findOne({ _id: claimed.user, isActive: true });
  if (!user) throw ApiError.badRequest('This account is no longer available');
  user.password = password; // hashed by the User model
  user.emailVerified = true; // opening the link proves the address is theirs
  await user.save();
  await EmailToken.deleteMany({ user: user._id, usedAt: null });
}

module.exports = { startVerification, resendVerification, verifyEmail, requestPasswordReset, resetPassword };
