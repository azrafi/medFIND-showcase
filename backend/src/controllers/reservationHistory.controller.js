/** Member 2 - Feature 3: Reservation History & Reorder */
const service = require('../services/reservationHistory.service');
const { ok, created, getPagination } = require('../utils/helpers');

async function myHistory(req, res) {
  const q = req.validatedQuery;
  ok(res, await service.myHistory(req.user, { ...q, ...getPagination(q) }), 'Reservation history');
}

async function ownerHistory(req, res) {
  const q = req.validatedQuery;
  ok(res, await service.ownerHistory(req.pharmacy, { ...q, ...getPagination(q) }), 'Pharmacy reservation history');
}

async function reorderCheck(req, res) {
  ok(res, await service.reorderCheck(req.user, req.params.id), 'Current price and availability');
}

async function reorder(req, res) {
  created(res, await service.reorder(req.user, req.params.id, req.body, req.file), 'Reservation request sent');
}

module.exports = { myHistory, ownerHistory, reorderCheck, reorder };
