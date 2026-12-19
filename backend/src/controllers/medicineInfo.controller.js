/** Member 4 - Feature 4: AI Medicine Information */
const service = require('../services/medicineInfo.service');
const { ok, created, getPagination } = require('../utils/helpers');

async function publicInfo(req, res) {
  ok(res, await service.publicInfo(req.params.medicineId), 'Medicine information');
}

async function adminList(req, res) {
  const q = req.validatedQuery;
  ok(res, await service.adminList({ status: q.status, search: q.search, ...getPagination(q) }), 'AI medicine summaries');
}

async function adminDetail(req, res) {
  ok(res, await service.adminDetail(req.params.medicineId), 'AI medicine summary');
}

async function generate(req, res) {
  created(res, await service.generateInfo(req.user, req.params.medicineId), 'Summary generated: review it before publishing');
}

async function edit(req, res) {
  ok(res, await service.editInfo(req.user, req.params.medicineId, req.body), 'Summary updated');
}

async function review(req, res) {
  ok(res, await service.reviewInfo(req.user, req.params.medicineId, req.body), `Summary ${req.body.decision.toLowerCase()}`);
}

module.exports = { publicInfo, adminList, adminDetail, generate, edit, review };
