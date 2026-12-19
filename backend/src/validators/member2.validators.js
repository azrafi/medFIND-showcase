/** Member 2: Medicine Details & Reservation Request + Reservation Status Tracking + Reservation History & Reorder + Email Notifications */
const { z, objectId, pagination, boolFlag } = require('./common');
const { register } = require('./auth.validators');
const { REJECTION_REASONS } = require('../models/Reservation');

// ----- Feature 1 -----
const detailsQuery = z.object({
  sort: z.enum(['price', 'rating', 'updated', 'stock']).default('price'),
  inStockOnly: boolFlag,
});

const availabilityQuery = z.object({ quantity: z.coerce.number().int().min(1).max(500).default(1) });

const createReservation = z.object({
  medicineId: objectId('medicineId'),
  pharmacyId: objectId('pharmacyId'),
  quantity: z.coerce.number({ error: 'quantity must be a number' }).int('quantity must be a whole number').min(1, 'quantity must be at least 1').max(500, 'quantity cannot exceed 500'),
  pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'pickupDate must be YYYY-MM-DD'),
  pickupTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'pickupTime must be HH:mm (24-hour)'),
  note: z.string().trim().max(500).optional(),
});

// ----- Feature 2 -----
const myReservationsQuery = z.object({ tab: z.enum(['all', 'active', 'completed', 'cancelled']).default('all'), ...pagination });
const cancel = z.object({ reason: z.string().trim().max(200).optional() });
const inboxQuery = z.object({
  status: z.enum(['Pending', 'Confirmed', 'ReadyForPickup', 'Collected', 'Rejected', 'Cancelled', 'Expired']).optional(),
  ...pagination,
});
const advanceStatus = z.object({
  status: z.enum(['Confirmed', 'ReadyForPickup', 'Collected'], { error: 'status must be one of Confirmed, ReadyForPickup, Collected' }),
  note: z.string().trim().max(200).optional(),
});
const reject = z.object({
  reason: z.enum(REJECTION_REASONS, { error: `reason must be one of: ${REJECTION_REASONS.join(', ')}` }),
  message: z.string().trim().max(500).optional(),
});

// ----- Feature 3 -----
const historyDate = (label) => z.iso.date({ error: `${label} must be a valid date (YYYY-MM-DD)` }).optional();
const historyQuery = z.object({
  status: z.enum(['Collected', 'Rejected', 'Cancelled', 'Expired'], { error: 'status must be one of Collected, Rejected, Cancelled, Expired' }).optional(),
  from: historyDate('from'),
  to: historyDate('to'),
  ...pagination,
}).refine((q) => !q.from || !q.to || q.from <= q.to, { path: ['from'], message: 'from must not be after to' });
// medicine and pharmacy come from the old reservation; expectedUnitPrice is the price the patient was shown
const reorder = createReservation.omit({ medicineId: true, pharmacyId: true }).extend({
  expectedUnitPrice: z.coerce.number({ error: 'expectedUnitPrice must be a number' }).min(0),
});

// ----- Feature 4 -----
const token = z.string({ error: 'token is required' }).regex(/^[a-f0-9]{64}$/, 'This link is not complete. Please open it from the email again.');
const verifyEmail = z.object({ token });
const forgotPassword = register.pick({ email: true });
const resetPassword = register.pick({ password: true }).extend({ token }); // same password rules as registering

module.exports = {
  detailsQuery, availabilityQuery, createReservation, myReservationsQuery, cancel, inboxQuery, advanceStatus, reject,
  historyQuery, reorder, verifyEmail, forgotPassword, resetPassword, objectId,
};
