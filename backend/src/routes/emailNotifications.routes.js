/** Member 2 - Email Notifications: account verification and password reset links */
const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const ctrl = require('../controllers/emailNotifications.controller');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const v = require('../validators/member2.validators');

const router = Router();
// these two send an email on request, so they are limited more strictly than logging in
const sendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again in a few minutes.' },
});

router.post('/auth/verify-email', validate(v.verifyEmail), ctrl.verifyEmail);
router.post('/auth/resend-verification', sendLimiter, authenticate, ctrl.resendVerification);
router.post('/auth/forgot-password', sendLimiter, validate(v.forgotPassword), ctrl.forgotPassword);
router.post('/auth/reset-password', validate(v.resetPassword), ctrl.resetPassword);

module.exports = router;
