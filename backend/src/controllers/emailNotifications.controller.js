/** Member 2 - Email Notifications: account verification and password reset */
const service = require('../services/accountEmail.service');
const { ok } = require('../utils/helpers');

async function verifyEmail(req, res) {
  ok(res, await service.verifyEmail(req.body), 'Your email is verified');
}

async function resendVerification(req, res) {
  ok(res, await service.resendVerification(req.user), 'Verification email sent');
}

/** Answers first and does the lookup afterwards, so neither the reply nor its timing shows whether the account exists. */
function forgotPassword(req, res) {
  ok(res, null, 'If an account uses this email, we have sent a link to reset the password.');
  service.requestPasswordReset(req.body).catch((err) => console.error('[email] password reset not sent:', err.message));
}

async function resetPassword(req, res) {
  await service.resetPassword(req.body);
  ok(res, null, 'Your password has been changed. You can log in now.');
}

module.exports = { verifyEmail, resendVerification, forgotPassword, resetPassword };
