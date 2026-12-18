/** Member 1 - Module 3: Online Payment (Stripe test mode) */
const service = require('../services/payment.service');
const env = require('../config/env');
const { Pharmacy } = require('../models');
const { ok } = require('../utils/helpers');

async function myReservations(req, res) {
  ok(res, await service.myReservations(req.user), 'Reservations to pay');
}

async function paymentOptions(req, res) {
  ok(res, await service.paymentOptions(req.user, req.params.reservationId), 'Payment options');
}

async function startPayment(req, res) {
  ok(res, await service.startPayment(req.user, req.params.reservationId, req.body.type), 'Redirect to the payment gateway');
}

async function payAtPharmacy(req, res) {
  ok(res, await service.payAtPharmacy(req.user, req.params.reservationId), 'You will pay at the pharmacy');
}

async function getPayment(req, res) {
  const pharmacy = req.user.role === 'owner' ? await Pharmacy.findOne({ owner: req.user._id }) : null;
  ok(res, await service.getPayment(req.user, req.params.paymentId, pharmacy), 'Payment');
}

/** Stripe sends the browser here; we check the payment and send the browser on to the React result page. */
const redirectAfter = (handler) => async (req, res) => {
  let id = null;
  try {
    id = await handler(req.query);
  } catch (err) {
    console.error('[payment] return error:', err.message);
  }
  res.redirect(303, `${env.frontendUrl}/payments${id ? `/${id}` : ''}`);
};
const stripeReturn = redirectAfter((q) => service.handleReturn(String(q.session_id || '')));
const stripeCancel = redirectAfter((q) => service.handleCancel(String(q.tran_id || '')));

async function ownerPayments(req, res) {
  ok(res, await service.ownerPayments(req.pharmacy), 'Payments');
}

async function refund(req, res) {
  ok(res, await service.refundPayment(req.pharmacy, req.params.paymentId), 'Payment refunded');
}

module.exports = { myReservations, paymentOptions, startPayment, payAtPharmacy, getPayment, stripeReturn, stripeCancel, ownerPayments, refund };
