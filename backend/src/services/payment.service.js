/**
 * Member 1 - Module 3: Online Payment (Stripe test mode)
 *
 * Rules (kept simple on purpose):
 *  - Only Confirmed / Ready-for-pickup reservations can be paid, only by the patient who made them.
 *  - "advance" = 30% of the total (at least Tk 100); allowed only before anything is paid.
 *  - "full"    = whatever is still unpaid (the whole total, or the rest after an advance).
 *  - "Pay at pharmacy" just records the patient's choice; no money moves online. After an advance it is
 *    possible for a rest that is too small to pay online; amountPaid then stays above 0.
 *  - A payment is marked Success only after the server asks Stripe about it
 *    (the browser redirect alone could be faked).
 *  - The pharmacy owner can refund a Success payment; it becomes Refunded.
 *  - Only one payment page per reservation can be open. The same choice again reopens that page.
 *  - A payment that would exceed the total, or that completes after the reservation was cancelled, rejected,
 *    expired or collected, is not counted: it is refunded automatically and the patient is told.
 */
const { Payment, Reservation } = require('../models');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const gateway = require('./stripe');
const { withTransaction } = require('./transaction');
const { notifyPaymentConfirmed, notifyPaymentRefunded } = require('./notification.service');

const PAYABLE = ['Confirmed', 'ReadyForPickup'];
const ADVANCE_RATE = 0.3;
const MIN_ONLINE = 100; // Stripe needs about US$0.50 (Tk 60+); 100 leaves room for exchange-rate changes
const OPENING_MS = 60 * 1000; // a payment without a Stripe page after this long belongs to a request that died
const BUSY = 'A payment page is already being opened for this reservation. Please try again in a moment.';

const round2 = (n) => Math.round(n * 100) / 100;

/** The payment status after a payment or a refund changed the amount. */
function paymentStatusFor(reservation, amountPaid) {
  if (amountPaid >= reservation.totalPrice) return 'Paid';
  if (amountPaid > 0) return 'AdvancePaid';
  return reservation.paymentStatus === 'PayAtPharmacy' ? 'PayAtPharmacy' : 'Refunded'; // only a refund brings it back to 0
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
    canPayAtPharmacy: payable && (r.amountPaid === 0 || remaining < MIN_ONLINE) && r.paymentStatus !== 'PayAtPharmacy',
  };
}

/** Amount the patient chose to pay in person at pickup, or 0 (also once the reservation is finished). */
const dueAtPharmacy = (r) => (PAYABLE.includes(r.status) && r.paymentStatus === 'PayAtPharmacy' ? amountsFor(r).remaining : 0);

function summary(r) {
  return {
    id: r._id, code: r.code, status: r.status, paymentStatus: r.paymentStatus,
    medicine: r.medicineSnapshot, pharmacy: r.pharmacySnapshot, quantity: r.quantity,
    unitPrice: r.unitPrice, totalPrice: r.totalPrice, amountPaid: r.amountPaid, dueAtPharmacy: dueAtPharmacy(r), pickupAt: r.pickupAt,
  };
}

/** Payment part of the reservation pages (Reservation Status Tracking). */
function paymentInfo(r) {
  const { paid, remaining, canPayOnline, canPayAtPharmacy } = amountsFor(r);
  return { status: r.paymentStatus, amountPaid: paid, remaining, dueAtPharmacy: dueAtPharmacy(r), canPay: canPayOnline || canPayAtPharmacy };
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

const amountFor = (r, type) => (type === 'advance' ? amountsFor(r).advance : amountsFor(r).full);

/** The page of an open payment, if it is the same choice and Stripe still accepts it. All other open payments are closed. */
async function reuseOrCloseOpen(r, type) {
  let page = null;
  for (const payment of await Payment.find({ reservation: r._id, status: 'Pending' })) {
    if (!payment.sessionId && Date.now() - payment.createdAt < OPENING_MS) throw ApiError.conflict(BUSY);
    if (!page && payment.sessionId && payment.type === type && payment.amount === amountFor(r, type)) {
      const s = await gateway.getCheckout(payment.sessionId);
      if (s.status === 'open' && s.url) {
        page = { paymentId: payment._id, tranId: payment.tranId, amount: payment.amount, gatewayUrl: s.url };
        continue;
      }
    }
    await settle(payment, { close: true });
  }
  return page;
}

/**
 * Creates the Pending payment. Every claim also writes to the reservation, so of several requests at the same
 * moment MongoDB lets one through and repeats the others, which then find the Pending payment and stop.
 */
function claimPayment(user, reservationId, type) {
  return withTransaction(async (session) => {
    const r = await Reservation.findOne({ _id: reservationId, patient: user._id }).session(session);
    if (await Payment.exists({ reservation: r._id, status: 'Pending' }).session(session)) throw ApiError.conflict(BUSY);
    const amount = amountFor(r, type);
    if (!amount) throw ApiError.conflict(type === 'advance' ? 'Advance payment is not available for this reservation' : 'Nothing to pay online for this reservation');
    const [payment] = await Payment.create([{
      reservation: r._id, patient: user._id, pharmacy: r.pharmacy, type, amount,
      tranId: `MF-${r.code}-${Date.now()}`,
    }], { session });
    r.openPayment = payment._id;
    await r.save({ session });
    return { r, payment };
  });
}

/** Starts an online payment: creates a Pending payment and returns the Stripe page to send the browser to. */
async function startPayment(user, reservationId, type) {
  const page = await reuseOrCloseOpen(await ownReservation(user, reservationId), type);
  if (page) return page;
  const { r, payment } = await claimPayment(user, reservationId, type);

  const back = `${env.backendUrl}/api/payments/stripe`;
  let session;
  try {
    session = await gateway.createCheckout({
      tranId: payment.tranId,
      amount: payment.amount,
      productName: `${r.medicineSnapshot?.brandName || 'Medicine'} x${r.quantity} (${r.code})`,
      email: user.email,
      successUrl: `${back}/return?session_id={CHECKOUT_SESSION_ID}`, // Stripe fills in the session ID
      cancelUrl: `${back}/cancel?tran_id=${encodeURIComponent(payment.tranId)}`,
    });
  } catch (err) {
    await closeAs(payment, 'Failed', err.message);
    throw err;
  }
  const { modifiedCount } = await Payment.updateOne({ _id: payment._id, status: 'Pending' }, { sessionId: session.id });
  if (!modifiedCount) { // closed in the meantime (e.g. "pay at pharmacy" in another tab): nobody gets this page
    await gateway.expireCheckout(session.id).catch((err) => console.error('[payment] could not close an unused page:', err.message));
    throw ApiError.conflict('This payment was closed in the meantime. Please try again.');
  }
  return { paymentId: payment._id, tranId: payment.tranId, amount: payment.amount, gatewayUrl: session.url };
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
  if (p.status === 'Pending' || refundDue(p)) {
    // e.g. the patient paid but closed the tab before coming back: check again now
    await settle(p).catch((err) => console.error('[payment] re-check failed:', err.message));
    p = await Payment.findById(paymentId).populate('reservation');
  }
  return { payment: p.toJSON(), reservation: summary(p.reservation) };
}

// ---------- checking payments with Stripe ----------

/** An automatic refund that has not gone through yet. */
const refundDue = (payment) => payment.status === 'Success' && Boolean(payment.refundReason);

const closeAs = (payment, status, failReason) => Payment.updateOne({ _id: payment._id, status: 'Pending' }, { status, failReason });

/** Why a completed payment cannot be kept, or null if it is fine. */
function refundReasonFor(r, amount) {
  if (!PAYABLE.includes(r.status)) return `The reservation was already ${Reservation.STATUS_LABELS[r.status].toLowerCase()}`;
  if (round2(r.amountPaid + amount) > r.totalPrice) return 'The reservation was already paid';
  return null;
}

/**
 * Updates a Pending payment from what Stripe says (never from what the browser says).
 * Unpaid and still open: stays Pending, or is closed when close = true.
 */
async function settle(payment, { close = false } = {}) {
  if (refundDue(payment)) { await refund(payment); return; }
  if (payment.status !== 'Pending') return; // already handled (e.g. page refreshed)
  if (!payment.sessionId) {
    if (close) await closeAs(payment, 'Cancelled', 'Payment page was never opened');
    return;
  }

  let s = await gateway.getCheckout(payment.sessionId);
  if (s.payment_status !== 'paid' && s.status === 'open') {
    if (!close) return;
    try {
      await gateway.expireCheckout(payment.sessionId);
    } catch (err) {
      s = await gateway.getCheckout(payment.sessionId); // paid or closed at this very moment?
      if (s.status === 'open') throw err;
    }
  }
  if (s.payment_status !== 'paid') {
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
  const recorded = await withTransaction(async (session) => {
    const r = await Reservation.findById(payment.reservation).session(session);
    const refundReason = refundReasonFor(r, payment.amount);
    // status: 'Pending' in the filter makes this run once even if the browser returns twice
    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: 'Pending' },
      { status: 'Success', paymentIntentId: s.payment_intent?.id, cardType: card ? `${card.brand.toUpperCase()} ${card.last4}` : 'Card', paidAt: new Date(), ...(refundReason && { refundReason }) },
      { new: true, session }
    );
    if (!updated) return null;
    if (refundReason) return { payment: updated, reservation: r };
    r.amountPaid = round2(r.amountPaid + payment.amount);
    r.paymentStatus = paymentStatusFor(r, r.amountPaid);
    await r.save({ session });
    return { payment: updated, reservation: r };
  });

  // after the transaction, and only for the call that recorded the payment: a repeated callback sends nothing
  if (recorded) {
    const { payment: p, reservation: r } = recorded;
    if (refundDue(p)) {
      // if Stripe cannot refund right now, settle() tries again when the payment is opened; the owner can refund it too
      await refund(p).catch((err) => console.error(`[payment] automatic refund of ${p.tranId} failed:`, err.message));
      return;
    }
    notifyPaymentConfirmed(p.patient, {
      reservationId: r._id, code: r.code, pharmacy: r.pharmacySnapshot.name, amount: p.amount, type: p.type, tranId: p.tranId, paidAt: p.paidAt,
    });
  }
}

/** Records open payments that were already paid and closes the others, so an old Stripe tab cannot be paid any more. */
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
  return refund(p);
}

/** Gives a Success payment back through Stripe and records it. Used by the owner's refund and the automatic one. */
async function refund(p) {
  const res = await gateway.refund(p.paymentIntentId, p._id);
  if (!['succeeded', 'pending'].includes(res.status)) {
    throw new ApiError(502, `Refund rejected by gateway: ${res.failure_reason || res.status}`);
  }

  const refunded = await withTransaction(async (session) => {
    const updated = await Payment.findOneAndUpdate(
      { _id: p._id, status: 'Success' },
      { status: 'Refunded', refundRefId: res.id, refundedAt: new Date() },
      { new: true, session }
    );
    if (!updated) return null;
    const r = await Reservation.findById(p.reservation).session(session);
    if (updated.refundReason) { // never counted as paid
      if (r.amountPaid === 0) {
        r.paymentStatus = paymentStatusFor(r, 0);
        await r.save({ session });
      }
      return { payment: updated, reservation: r };
    }
    r.amountPaid = round2(Math.max(r.amountPaid - p.amount, 0));
    r.paymentStatus = paymentStatusFor(r, r.amountPaid);
    await r.save({ session });
    return null; // the owner's own refund sends nothing
  });

  // only for the call that recorded an automatic refund, so the patient is told once
  if (refunded) {
    const { payment, reservation: r } = refunded;
    notifyPaymentRefunded(payment.patient, {
      reservationId: r._id, code: r.code, pharmacy: r.pharmacySnapshot.name, amount: payment.amount, reason: payment.refundReason, tranId: payment.tranId, refundedAt: payment.refundedAt,
    });
  }
  return Payment.findById(p._id);
}

module.exports = { paymentOptions, myReservations, startPayment, payAtPharmacy, closeOpenPayments, paymentInfo, getPayment, handleReturn, handleCancel, ownerPayments, refundPayment };
