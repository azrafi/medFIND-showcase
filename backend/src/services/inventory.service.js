/**
 * STUB (showcase): only the read-side of Member 1's shared stock engine that reservations need.
 * The full version (FEFO batch consumption, stock recalculation, adjustments) arrives with Member 1's features.
 */
const mongoose = require('mongoose');

// Same as Reservation.HOLDING_STATUSES: stock is held for these
const HOLDING_STATUSES = ['Confirmed', 'ReadyForPickup'];

/** Units held by Confirmed/ReadyForPickup reservations. 0 while no Reservation model is registered. */
async function heldQuantity(catalogItemId, { excludeReservationId, session } = {}) {
  const Reservation = mongoose.models.Reservation;
  if (!Reservation) return 0;
  const match = { catalogItem: catalogItemId, status: { $in: HOLDING_STATUSES } };
  if (excludeReservationId) match._id = { $ne: excludeReservationId };
  const [row] = await Reservation.aggregate([{ $match: match }, { $group: { _id: null, qty: { $sum: '$quantity' } } }]).session(session || null);
  return row ? row.qty : 0;
}

/** Reported stock minus what is already held for other reservations. */
async function reservableQuantity(item, options = {}) {
  const held = await heldQuantity(item._id, options);
  return Math.max(item.stockQuantity - held, 0);
}

module.exports = { heldQuantity, reservableQuantity };
