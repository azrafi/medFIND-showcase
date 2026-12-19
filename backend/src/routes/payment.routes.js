/** Member 1 - Module 3: Online Payment (Stripe test mode) */
const { Router } = require('express');
const { z } = require('zod');
const ctrl = require('../controllers/payment.controller');
const validate = require('../middleware/validate');
const { authenticate, authorize, loadOwnerPharmacy } = require('../middleware/auth');
const { idParam } = require('../validators/common');

const router = Router();
const patient = [authenticate, authorize('patient')];
const owner = [authenticate, authorize('owner'), loadOwnerPharmacy];
const reservationId = validate(idParam('reservationId'), 'params');
const paymentId = validate(idParam('paymentId'), 'params');

// patient
router.get('/payments/my-reservations', patient, ctrl.myReservations);
router.get('/reservations/:reservationId/payment', patient, reservationId, ctrl.paymentOptions);
router.post('/reservations/:reservationId/payment', patient, reservationId, validate(z.object({ type: z.enum(['advance', 'full']) })), ctrl.startPayment);
router.post('/reservations/:reservationId/pay-at-pharmacy', patient, reservationId, ctrl.payAtPharmacy);

// Stripe redirects the browser here (no login token) - see payment.service
router.get('/payments/stripe/return', ctrl.stripeReturn);
router.get('/payments/stripe/cancel', ctrl.stripeCancel);

// pharmacy owner
router.get('/owner/payments', owner, ctrl.ownerPayments);
router.post('/owner/payments/:paymentId/refund', owner, paymentId, ctrl.refund);

// receipt (patient who paid, or the pharmacy owner)
router.get('/payments/:paymentId', authenticate, authorize('patient', 'owner'), paymentId, ctrl.getPayment);

module.exports = router;
