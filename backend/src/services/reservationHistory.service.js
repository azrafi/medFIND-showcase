/** Member 2 - Feature 3: Reservation History & Reorder */
const { Reservation } = require('../models');
const ApiError = require('../utils/ApiError');
const { pageMeta, localDateTime, localParts, addDays, medicineName } = require('../utils/helpers');
const { getAvailability, createReservation } = require('./reservationRequest.service');

const { STATUS_LABELS, ACTIVE_STATUSES } = Reservation;
const FINISHED_STATUSES = ['Collected', 'Rejected', 'Cancelled', 'Expired'];

/** One history row. Prices are the snapshot stored when the request was made, not the current catalog price. */
function historyRow(r) {
  const finished = r.statusHistory.filter((h) => h.status === r.status).pop();
  return {
    id: r._id,
    code: r.code,
    medicine: medicineName(r.medicineSnapshot),
    medicineId: r.medicine,
    pharmacy: r.pharmacySnapshot.name,
    pharmacyId: r.pharmacy,
    quantity: r.quantity,
    unitPrice: r.unitPrice,
    totalPrice: r.totalPrice,
    pickupAt: r.pickupAt,
    finishedAt: finished ? finished.at : null,
    status: r.status,
    statusLabel: STATUS_LABELS[r.status],
    rejectionReason: r.status === 'Rejected' && r.rejection ? r.rejection.reason : undefined,
  };
}

/** Pickup date range: both days inclusive, in local (Dhaka) time. */
function pickupRange(from, to) {
  if (!from && !to) return {};
  return {
    pickupAt: {
      ...(from ? { $gte: localDateTime(from, '00:00') } : {}),
      ...(to ? { $lt: addDays(localDateTime(to, '00:00'), 1) } : {}),
    },
  };
}

/** Finished reservations matching `scope`, newest pickup first. Counts follow the date range but not the status filter. */
async function listHistory(scope, { status, from, to, page, limit, skip }) {
  const base = { ...scope, ...pickupRange(from, to) };
  const filter = { ...base, status: status || { $in: FINISHED_STATUSES } };
  const [list, ...perStatus] = await Promise.all([
    Reservation.find(filter).populate('patient', 'name phone').sort({ pickupAt: -1, _id: -1 }).skip(skip).limit(limit),
    ...FINISHED_STATUSES.map((s) => Reservation.countDocuments({ ...base, status: s })),
  ]);
  const counts = { all: perStatus.reduce((sum, n) => sum + n, 0) };
  FINISHED_STATUSES.forEach((s, i) => { counts[s.toLowerCase()] = perStatus[i]; });
  const total = status ? counts[status.toLowerCase()] : counts.all;
  return { list, counts, pagination: pageMeta(page, limit, total) };
}

async function myHistory(patient, query) {
  const { list, counts, pagination } = await listHistory({ patient: patient._id }, query);
  return { counts, reservations: list.map(historyRow), pagination };
}

async function ownerHistory(pharmacy, query) {
  const { list, counts, pagination } = await listHistory({ pharmacy: pharmacy._id }, query);
  return {
    counts,
    reservations: list.map((r) => ({ ...historyRow(r), patient: { name: r.patient.name, phone: r.patient.phone } })),
    pagination,
  };
}

async function loadFinished(patient, id) {
  const r = await Reservation.findById(id);
  if (!r) throw ApiError.notFound('Reservation not found');
  if (!r.patient.equals(patient._id)) throw ApiError.forbidden('This reservation does not belong to you');
  if (!FINISHED_STATUSES.includes(r.status)) {
    throw ApiError.conflict(`Reservation ${r.code} is still active (${STATUS_LABELS[r.status]}). Only finished reservations can be reordered.`);
  }
  return r;
}

/** What a reorder would look like now: current price and stock next to the old order. Creates nothing. */
async function reorderCheck(patient, id) {
  const r = await loadFinished(patient, id);

  let current = null;
  let active = null;
  let blockedReason = null;
  try {
    current = await getAvailability(r.medicine, r.pharmacy, r.quantity);
  } catch (err) {
    // delisted medicine, or a pharmacy that is no longer verified: still show the old order, with the reason
    if (!(err instanceof ApiError) || err.statusCode !== 404) throw err;
    blockedReason = err.message;
  }

  if (current) {
    active = await Reservation.findOne(
      { patient: patient._id, catalogItem: current.catalogItemId, status: { $in: ACTIVE_STATUSES } }, 'code'
    );
    if (active) blockedReason = `You already have an active reservation (${active.code}) for this medicine at this pharmacy`;
    else if (current.reservableQuantity < 1) blockedReason = 'This medicine is out of stock at this pharmacy right now';
  }

  return {
    reservation: historyRow(r),
    previous: { quantity: r.quantity, unitPrice: r.unitPrice, totalPrice: r.totalPrice },
    current,
    priceChanged: Boolean(current) && current.pricePerUnit !== r.unitPrice,
    priceDifference: current ? Number((current.pricePerUnit - r.unitPrice).toFixed(2)) : 0,
    stockIsLower: Boolean(current) && current.reservableQuantity < r.quantity,
    suggestedQuantity: current ? Math.min(r.quantity, current.reservableQuantity) : 0,
    suggestedPickupTime: localParts(r.pickupAt).time,
    prescriptionRequired: Boolean(current && current.prescriptionRequired),
    activeReservation: active ? { id: active._id, code: active.code } : null,
    canReorder: !blockedReason,
    blockedReason,
  };
}

/** Sends a new request for the same medicine and pharmacy. All request rules are applied by createReservation. */
async function reorder(patient, id, { expectedUnitPrice, ...request }, prescriptionFile) {
  const r = await loadFinished(patient, id);
  const { pricePerUnit } = await getAvailability(r.medicine, r.pharmacy, request.quantity);
  if (pricePerUnit !== expectedUnitPrice) {
    throw ApiError.conflict(`The price is now Tk ${pricePerUnit.toFixed(2)} per unit, not Tk ${expectedUnitPrice.toFixed(2)}. Please check the new total and confirm again.`);
  }
  return createReservation(patient, { ...request, medicineId: r.medicine, pharmacyId: r.pharmacy }, prescriptionFile);
}

module.exports = { myHistory, ownerHistory, reorderCheck, reorder };
