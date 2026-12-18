/**
 * Member 1 - Module 3: Online Payment (Stripe test mode)
 *
 * Rules (kept simple on purpose):
 *  - Only Confirmed / Ready-for-pickup reservations can be paid, only by the patient who made them.
 *  - "advance" = 30% of the total (at least Tk 100); allowed only before anything is paid.
 *  - "full"    = whatever is still unpaid (the whole total, or the rest after an advance).
 *  - "Pay at pharmacy" just records the patient's choice; no money moves online.
 *  - A payment is marked Success only after the server asks Stripe about it
 *    (the browser redirect alone could be faked).
 *  - The pharmacy owner can refund a Success payment; it becomes Refunded.
 */
const { Payment, Reservation } = require('../models');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const gateway = require('./stripe');
const { withTransaction } = require('./transaction');
const { notifyPaymentConfirmed } = require('./notification.service');

const PAYABLE = ['Confirmed', 'ReadyForPickup'];
const ADVANCE_RATE = 0.3;
const MIN_ONLINE = 100; // Stripe needs about US$0.50 (Tk 60+); 100 leaves room for exchange-rate changes

const round2 = (n) => Math.round(n * 100) / 100;

function paymentStatusFor(reservation, amountPaid) {
  if (amountPaid >= reservation.totalPrice) return 'Paid';
  if (amountPaid > 0) return 'AdvancePaid';
  return reservation.paymentStatus === 'PayAtPharmacy' ? 'PayAtPharmacy' : 'Unpaid';
}

/** What the patient can pay right now. */
function amountsFor(r) {
  const remaining = round2(Math.max(r.totalPrice - r.amountPaid, 0));
  const payable = PAYABLE.includes(r.status) && remaining > 0;
  const advance = round2(Math.min(Math.max(r.totalPrice * ADVANCE_RATE, MIN_ONLINE), r.totalPrice));
  return {
    total: r.totalPrice,
    paid: r.amountPaid,
    remaining,
    minOnline: MIN_ONLINE,
    canPayOnline: payable && remaining >= MIN_ONLINE,
    advance: payable && r.amountPaid === 0 && advance < r.totalPrice ? advance : null,
    full: payable && remaining >= MIN_ONLINE ? remaining : null,
    canPayAtPharmacy: payable && r.amountPaid === 0 && r.paymentStatus !== 'PayAtPharmacy',
  };
}

function summary(r) {
  return {
    id: r._id, code: r.code, status: r.status, paymentStatus: r.paymentStatus,
    medicine: r.medicineSnapshot, pharmacy: r.pharmacySnapshot, quantity: r.quantity,
    unitPrice: r.unitPrice, totalPrice: r.totalPrice, amountPaid: r.amountPaid, pickupAt: r.pickupAt,
  };
}

async function ownReservation(user, reservationId) {
  const r = await Reservation.findOne({ _id: reservationId, patient: user._id });
  if (!r) throw ApiError.notFound('Reservation not found');
  return r;
}

// ---------- patient ----------

/** Payment page data: reservation, the amounts that can be paid and earlier payment attempts. */
async function paymentOptions(user, reservationId) {
  const r = await ownReservation(user, reservationId);
  const payments = await Payment.find({ reservation: r._id }).sort({ createdAt: -1 });
  return { reservation: summary(r), options: amountsFor(r), payments };
}

/** The patient's reservations that can be / were paid (for "My payments"). */
async function myReservations(user) {
  const list = await Reservation.find({
    patient: user._id,
    $or: [{ status: { $in: PAYABLE } }, { amountPaid: { $gt: 0 } }, { paymentStatus: 'PayAtPharmacy' }],
  }).sort({ createdAt: -1 }).limit(50);
  return list.map((r) => ({ ...summary(r), options: amountsFor(r) }));
}

/** Starts an online payment: creates a Pending payment and returns the Stripe page to send the browser to. */
async function startPayment(user, reservationId, type) {
  await closeOpenPayments(user, reservationId); // so an old Stripe tab cannot be paid as well
  const r = await ownReservation(user, reservationId);
  const opts = amountsFor(r);
  const amount = type === 'advance' ? opts.advance : opts.full;
  if (!amount) throw ApiError.conflict(type === 'advance' ? 'Advance payment is not available for this reservation' : 'Nothing to pay online for this reservation');

  const payment = await Payment.create({
    reservation: r._id, patient: user._id, pharmacy: r.pharmacy, type, amount,
    tranId: `MF-${r.code}-${Date.now()}`,
  });

  const back = `${env.backendUrl}/api/payments/stripe`;
  try {
    const session = await gateway.createCheckout({
      tranId: payment.tranId,
      amount,
      productName: `${r.medicineSnapshot?.brandName || 'Medicine'} x${r.quantity} (${r.code})`,
      email: user.email,
      successUrl: `${back}/return?session_id={CHECKOUT_SESSION_ID}`, // Stripe fills in the session ID
      cancelUrl: `${back}/cancel?tran_id=${encodeURIComponent(payment.tranId)}`,
    });
    payment.sessionId = session.id;
    await payment.save();
    return { paymentId: payment._id, tranId: payment.tranId, amount, gatewayUrl: session.url };
  } catch (err) {
    payment.status = 'Failed';
    payment.failReason = err.message;
    await payment.save();
    throw err;
  }
}

async function payAtPharmacy(user, reservationId) {
  await closeOpenPayments(user, reservationId);
  const r = await ownReservation(user, reservationId);
  if (!amountsFor(r).canPayAtPharmacy) throw ApiError.conflict('Pay at pharmacy is not available for this reservation');
  r.paymentStatus = 'PayAtPharmacy';
  await r.save();
  return summary(r);
}

/** Receipt / result: visible to the patient who paid and to the pharmacy owner. */
async function getPayment(user, paymentId, pharmacy) {
  let p = await Payment.findById(paymentId).populate('reservation');
  const allowed = p && (String(p.patient) === String(user._id) || (pharmacy && String(p.pharmacy) === String(pharmacy._id)));
  if (!allowed) throw ApiError.notFound('Payment not found');
  if (p.status === 'Pending') {
    // e.g. the patient paid but closed the tab before coming back: check again now
    await settle(p).catch((err) => console.error('[payment] re-check failed:', err.message));
    p = await Payment.findById(paymentId).populate('reservation');
  }
  return { payment: p.toJSON(), reservation: summary(p.reservation) };
}

// ---------- checking payments with Stripe ----------

const closeAs = (payment, status, failReason) => Payment.updateOne({ _id: payment._id, status: 'Pending' }, { status, failReason });

/**
 * Updates a Pending payment from what Stripe says (never from what the browser says).
 * Unpaid and still open: stays Pending, or is closed when close = true.
 */
async function settle(payment, { close = false } = {}) {
  if (payment.status !== 'Pending') return; // already handled (e.g. page refreshed)
  if (!payment.sessionId) {
    if (close) await closeAs(payment, 'Cancelled', 'Payment page was never opened');
    return;
  }

  const s = await gateway.getCheckout(payment.sessionId);
  if (s.payment_status !== 'paid') {
    if (s.status === 'open' && !close) return;
    if (s.status === 'open') await gateway.expireCheckout(payment.sessionId);
    const declined = s.payment_intent?.last_payment_error?.message;
    await closeAs(payment, declined ? 'Failed' : 'Cancelled', declined || 'Cancelled by the customer');
    return;
  }

  const matches = s.client_reference_id === payment.tranId && s.currency === 'bdt' && s.amount_total === Math.round(payment.amount * 100);
  if (!matches) {
    await closeAs(payment, 'Failed', 'Payment details do not match');
    return;
  }

  const card = s.payment_intent?.latest_charge?.payment_method_details?.card;
  const confirmed = await withTransaction(async (session) => {
    // status: 'Pending' in the filter makes this run once even if the browser returns twice
    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: 'Pending' },
      { status: 'Success', paymentIntentId: s.payment_intent?.id, cardType: card ? `${card.brand.toUpperCase()} ${card.last4}` : 'Card', paidAt: new Date() },
      { new: true, session }
    );
    if (!updated) return null;
    const r = await Reservation.findById(payment.reservation).session(session);
    r.amountPaid = round2(r.amountPaid + payment.amount);
    r.paymentStatus = paymentStatusFor(r, r.amountPaid);
    await r.save({ session });
    return { payment: updated, reservation: r };
  });

  // after the transaction, and only for the call that recorded the payment: a repeated callback sends nothing
  if (confirmed) {
    const { payment: p, reservation: r } = confirmed;
    notifyPaymentConfirmed(p.patient, {
      reservationId: r._id, code: r.code, pharmacy: r.pharmacySnapshot.name, amount: p.amount, type: p.type, tranId: p.tranId, paidAt: p.paidAt,
    });
  }
}

async function closeOpenPayments(user, reservationId) {
  const open = await Payment.find({ reservation: reservationId, patient: user._id, status: 'Pending' });
  for (const payment of open) await settle(payment, { close: true });
}

/** Both return the payment id so the controller can send the browser to the result page. */
async function handleReturn(sessionId) {
  const payment = sessionId && await Payment.findOne({ sessionId });
  if (!payment) return null;
  await settle(payment);
  return payment._id;
}

async function handleCancel(tranId) {
  const payment = tranId && await Payment.findOne({ tranId });
  if (!payment) return null;
  await settle(payment, { close: true });
  return payment._id;
}

// ---------- pharmacy owner ----------

async function ownerPayments(pharmacy) {
  const list = await Payment.find({ pharmacy: pharmacy._id, status: { $ne: 'Pending' } })
    .populate('reservation', 'code medicineSnapshot totalPrice').populate('patient', 'name').sort({ createdAt: -1 }).limit(100);
  return list.map((p) => ({
    id: p._id, tranId: p.tranId, type: p.type, amount: p.amount, status: p.status, cardType: p.cardType,
    createdAt: p.createdAt, paidAt: p.paidAt, refundedAt: p.refundedAt, failReason: p.failReason,
    patient: p.patient?.name, reservation: p.reservation && { id: p.reservation._id, code: p.reservation.code, medicine: p.reservation.medicineSnapshot?.brandName },
  }));
}

async function refundPayment(pharmacy, paymentId) {
  const p = await Payment.findOne({ _id: paymentId, pharmacy: pharmacy._id });
  if (!p) throw ApiError.notFound('Payment not found');
  if (p.status !== 'Success') throw ApiError.conflict('Only successful payments can be refunded');

  if (!p.paymentIntentId) throw ApiError.conflict('This payment was not made through Stripe');

  const res = await gateway.refund(p.paymentIntentId, p._id);
  if (!['succeeded', 'pending'].includes(res.status)) {
    throw new ApiError(502, `Refund rejected by gateway: ${res.failure_reason || res.status}`);
  }

  await withTransaction(async (session) => {
    const updated = await Payment.findOneAndUpdate(
      { _id: p._id, status: 'Success' },
      { status: 'Refunded', refundRefId: res.id, refundedAt: new Date() },
      { new: true, session }
    );
    if (!updated) return;
    const r = await Reservation.findById(p.reservation).session(session);
    r.amountPaid = round2(Math.max(r.amountPaid - p.amount, 0));
    r.paymentStatus = paymentStatusFor(r, r.amountPaid);
    await r.save({ session });
  });
  return Payment.findById(p._id);
}

module.exports = { paymentOptions, myReservations, startPayment, payAtPharmacy, getPayment, handleReturn, handleCancel, ownerPayments, refundPayment };
