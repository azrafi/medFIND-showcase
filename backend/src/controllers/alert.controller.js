/** Member 4 - Feature 3: Low-Stock & Expiry Alerts */
const service = require('../services/alert.service');
const { ok, getPagination } = require('../utils/helpers');

async function list(req, res) {
  const q = req.validatedQuery;
  ok(res, await service.listAlerts(req.pharmacy, { status: q.status, type: q.type, ...getPagination(q) }), 'Stock alerts');
}

async function resolve(req, res) {
  ok(res, await service.resolveAlert(req.pharmacy, req.params.id, req.body), 'Alert resolved');
}

async function stockLevels(req, res) {
  ok(res, await service.listStockLevels(req.pharmacy, req.validatedQuery), 'Minimum stock levels');
}

async function setMinLevel(req, res) {
  ok(res, await service.setMinStockLevel(req.pharmacy, req.params.itemId, req.body), 'Minimum stock level saved');
}

async function runScan(_req, res) {
  ok(res, await service.scanAlerts(), 'Alert scan finished');
}

module.exports = { list, resolve, stockLevels, setMinLevel, runScan };
