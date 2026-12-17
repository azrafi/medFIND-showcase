/**
 * Member 4 - Feature 4: AI Medicine Information
 *
 * Flow: admin generates (status Pending) -> admin may edit (back to Pending) -> admin Publishes or Rejects.
 * Patients only see Published summaries, always with the server's disclaimer.
 * A summary with safety flags cannot be published until the flagged text is edited out.
 */
const { MasterMedicine, MedicineInfo } = require('../models');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const ai = require('./ai.service');
const { escapeRegex, medicineName, pageMeta } = require('../utils/helpers');

const { DISCLAIMER } = MedicineInfo;

function medicineSummary(m) {
  return {
    id: m._id,
    name: medicineName(m),
    brandName: m.brandName,
    genericName: m.genericName,
    strength: m.strength,
    dosageForm: m.dosageForm,
    manufacturer: m.manufacturer,
    requiresPrescription: m.requiresPrescription,
  };
}

function infoDetail(info) {
  if (!info) return null;
  return {
    id: info._id,
    status: info.status,
    content: info.content,
    source: info.source,
    aiModel: info.aiModel,
    flags: info.flags,
    generatedBy: info.generatedBy && info.generatedBy.name ? info.generatedBy.name : undefined,
    generatedAt: info.generatedAt,
    reviewedBy: info.reviewedBy && info.reviewedBy.name ? info.reviewedBy.name : undefined,
    reviewedAt: info.reviewedAt || null,
    reviewNote: info.reviewNote || null,
    history: info.history.map((h) => ({ action: h.action, note: h.note, at: h.at })),
  };
}

async function loadMedicine(medicineId) {
  const m = await MasterMedicine.findById(medicineId);
  if (!m) throw ApiError.notFound('Medicine not found');
  return m;
}

async function loadInfo(medicineId) {
  const info = await MedicineInfo.findOne({ medicine: medicineId });
  if (!info) throw ApiError.notFound('No AI summary for this medicine yet. Generate one first.');
  return info;
}

async function detailResponse(medicine, info) {
  if (info) await info.populate([{ path: 'generatedBy', select: 'name' }, { path: 'reviewedBy', select: 'name' }]);
  return {
    medicine: medicineSummary(medicine),
    info: infoDetail(info),
    disclaimer: DISCLAIMER,
    aiMode: env.ai.geminiApiKey ? `Gemini (${env.ai.geminiModel})` : 'Demo generator (no GEMINI_API_KEY set)',
  };
}

// ---------- Admin ----------

/** All master medicines with the status of their summary ("NotGenerated" when none exists). */
async function adminList({ status, search, page, limit, skip }) {
  const filter = { isActive: true };
  if (search) {
    const re = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ brandName: re }, { genericName: re }];
  }
  const medicines = await MasterMedicine.find(filter).sort({ brandName: 1, strength: 1 });
  const infos = await MedicineInfo.find({ medicine: { $in: medicines.map((m) => m._id) } }, 'medicine status flags source updatedAt');
  const byMedicine = new Map(infos.map((i) => [String(i.medicine), i]));

  const rows = medicines.map((m) => {
    const info = byMedicine.get(String(m._id));
    return {
      ...medicineSummary(m),
      status: info ? info.status : 'NotGenerated',
      flagCount: info ? info.flags.length : 0,
      source: info ? info.source : null,
      updatedAt: info ? info.updatedAt : null,
    };
  });

  const counts = { NotGenerated: 0, Pending: 0, Published: 0, Rejected: 0 };
  for (const r of rows) counts[r.status] += 1;
  const shown = status ? rows.filter((r) => r.status === status) : rows;
  return { counts, medicines: shown.slice(skip, skip + limit), pagination: pageMeta(page, limit, shown.length) };
}

async function adminDetail(medicineId) {
  const medicine = await loadMedicine(medicineId);
  return detailResponse(medicine, await MedicineInfo.findOne({ medicine: medicineId }));
}

/** Asks the AI (or the demo generator) for a new summary. It always starts as Pending. */
async function generateInfo(admin, medicineId) {
  const medicine = await loadMedicine(medicineId);
  const result = await ai.generate(medicine); // throws 502 if the AI fails: nothing is saved

  let info = await MedicineInfo.findOne({ medicine: medicineId });
  if (!info) info = new MedicineInfo({ medicine: medicineId });
  info.set({
    content: result.content,
    source: result.source,
    aiModel: result.aiModel,
    flags: result.flags,
    status: 'Pending',
    generatedBy: admin._id,
    generatedAt: new Date(),
    reviewedBy: undefined,
    reviewedAt: undefined,
    reviewNote: undefined,
  });
  info.history.push({
    action: 'generated',
    by: admin._id,
    note: `${result.source === 'gemini' ? result.aiModel : 'demo generator'}${result.flags.length ? `, ${result.flags.length} safety flag(s)` : ''}`,
  });
  await info.save();
  return detailResponse(medicine, info);
}

/** Admin corrects the text. The safety check runs again and the summary goes back to Pending. */
async function editInfo(admin, medicineId, content) {
  const medicine = await loadMedicine(medicineId);
  const info = await loadInfo(medicineId);
  info.content = content;
  info.flags = ai.safetyCheck(content);
  info.status = 'Pending';
  info.history.push({ action: 'edited', by: admin._id, note: info.flags.length ? `${info.flags.length} safety flag(s) remain` : 'No safety flags' });
  await info.save();
  return detailResponse(medicine, info);
}

async function reviewInfo(admin, medicineId, { decision, note }) {
  const medicine = await loadMedicine(medicineId);
  const info = await loadInfo(medicineId);
  if (info.status === decision) throw ApiError.conflict(`This summary is already ${decision}`);
  if (decision === 'Rejected' && !note) throw ApiError.badRequest('A note is required to reject a summary');
  if (decision === 'Published' && info.flags.length) {
    throw ApiError.badRequest(`Cannot publish: the safety check found ${info.flags.length} problem(s). Edit the text first.`, info.flags.map((f) => ({ field: 'content', message: f })));
  }

  info.status = decision;
  info.reviewedBy = admin._id;
  info.reviewedAt = new Date();
  info.reviewNote = note;
  info.history.push({ action: decision === 'Published' ? 'published' : 'rejected', by: admin._id, note });
  await info.save();
  return detailResponse(medicine, info);
}

// ---------- Public ----------

async function publicInfo(medicineId) {
  const info = await MedicineInfo.findOne({ medicine: medicineId, status: 'Published' });
  if (!info) throw ApiError.notFound('No reviewed AI summary for this medicine yet');
  return {
    medicineId,
    content: info.content,
    aiGenerated: true,
    reviewedAt: info.reviewedAt,
    disclaimer: DISCLAIMER,
  };
}

module.exports = { adminList, adminDetail, generateInfo, editInfo, reviewInfo, publicInfo };
