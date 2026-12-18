const mongoose = require('mongoose');

/**
 * Member 1 - Module 3: Online Payment (Stripe test mode).
 * One row per payment attempt for a reservation. Flow:
 *   Pending (sent to gateway) -> Success | Failed | Cancelled ; Success -> Refunded (by the pharmacy owner, or automatically)
 */
const PAYMENT_STATUSES = ['Pending', 'Success', 'Failed', 'Cancelled', 'Refunded'];

const paymentSchema = new mongoose.Schema(
  {
    reservation: { type: mongoose.Schema.Types.ObjectId, ref: 'Reservation', required: true, index: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    pharmacy: { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
    type: { type: String, enum: ['advance', 'full'], required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'BDT' },
    tranId: { type: String, required: true, unique: true }, // our transaction ID, sent to Stripe
    status: { type: String, enum: PAYMENT_STATUSES, default: 'Pending', index: true },
    // filled from the gateway
    sessionId: { type: String, index: true }, // Stripe Checkout Session, e.g. cs_test_...
    paymentIntentId: String, // Stripe's own payment ID (pi_...), needed for refunds
    cardType: String, // e.g. "VISA 4242"
    failReason: String,
    paidAt: Date,
    refundReason: String, // set = money we must give back automatically; never counted in Reservation.amountPaid, shown to the patient
    refundRefId: String,
    refundedAt: Date,
  },
  { timestamps: true }
);

paymentSchema.set('toJSON', { versionKey: false });

module.exports = mongoose.model('Payment', paymentSchema);
module.exports.PAYMENT_STATUSES = PAYMENT_STATUSES;
