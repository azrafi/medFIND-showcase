/**
 * Member 4 - Feature 3: Low-Stock & Expiry Alerts
 *
 * Rules:
 *  1. LowStock   - an active catalog item whose stock is at or below its minimum stock level.
 *  2. NearExpiry - a batch with units left that expires within ALERT_NEAR_EXPIRY_DAYS (default 30).
 *  3. Expired    - a batch with units left whose expiry date has passed.
 *  4. Only one OPEN alert per item / batch / type (partial unique index on Alert).
 *  5. LowStock alerts close by themselves when stock goes back above the minimum, and the owner
 *     cannot resolve one while stock is still low. A resolved expiry alert never comes back for that batch.
 *
 * scanAlerts() is idempotent: it runs hourly from cron and every time the owner opens the Alerts page.
 */
const { Alert, CatalogItem, InventoryBatch, Pharmacy } = require('../models');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const { addDays, medicineName, pageMeta, escapeRegex } = require('../utils/helpers');
const { notify, sendEmail } = require('./notification.service');

const { ALERT_TYPE_LABELS } = Alert;
const isLow = (item) => item.stockQuantity <= item.minStockLevel;
const day = (date) => new Date(date).toISOString().slice(0, 10);

/** Creates an alert unless an equivalent one exists. Returns true when a NEW alert was inserted. */
async function upsertAlert(filter, update) {
  try {
    const res = await Alert.updateOne(filter, update, { upsert: true });
    return res.upsertedCount === 1;
  } catch (err) {
    if (err.code === 11000) return false; // another scan created it at the same moment
    throw err;
  }
}

/**
 * Checks stock levels and batch expiry dates, creates missing alerts and closes alerts that no longer apply.
 * @param {{ pharmacyId?: string }} options  limit the scan to one pharmacy (owner page) or scan all (cron)
 */
async function scanAlerts({ pharmacyId } = {}) {
  const now = new Date();
  const scope = pharmacyId ? { pharmacy: pharmacyId } : {};
  const newAlerts = []; // { pharmacy, message }

  // ----- 1. low stock (one alert per catalog item) -----
  const items = await CatalogItem.find({ ...scope, isActive: true }).populate('medicine', 'brandName strength');
  const lowItemIds = [];
  for (const item of items) {
    if (!isLow(item)) continue;
    lowItemIds.push(item._id);
    const message = `${medicineName(item.medicine)} is low on stock: ${item.stockQuantity} left (minimum ${item.minStockLevel})`;
    const created = await upsertAlert(
      { catalogItem: item._id, batch: null, type: 'LowStock', resolved: false },
      {
        // keep the numbers of an open alert up to date
        $set: { message, details: { stockQuantity: item.stockQuantity, minStockLevel: item.minStockLevel } },
        $setOnInsert: { pharmacy: item.pharmacy },
      }
    );
    if (created) newAlerts.push({ pharmacy: item.pharmacy, message });
  }

  // stock is back above the minimum (or the item was removed): close the open LowStock alert
  const lowCleared = await Alert.updateMany(
    { ...scope, type: 'LowStock', resolved: false, catalogItem: { $nin: lowItemIds } },
    { $set: { resolved: true, resolvedAt: now, resolvedBy: 'system', resolutionNote: 'Stock is back above the minimum level' } }
  );

  // ----- 2. near expiry / expired (one alert per batch and type) -----
  const limit = addDays(now, env.alerts.nearExpiryDays);
  const batches = await InventoryBatch.find({ ...scope, quantity: { $gt: 0 }, expiryDate: { $ne: null, $lte: limit } })
    .populate({ path: 'catalogItem', select: 'isActive medicine', populate: { path: 'medicine', select: 'brandName strength' } });

  const activeKeys = new Set(); // "batchId:type" that still apply
  for (const b of batches) {
    if (!b.catalogItem || !b.catalogItem.isActive) continue;
    const type = b.expiryDate <= now ? 'Expired' : 'NearExpiry';
    activeKeys.add(`${b._id}:${type}`);
    const label = `${medicineName(b.catalogItem.medicine)} batch ${b.batchNumber}`;
    const message = type === 'Expired'
      ? `${label} expired on ${day(b.expiryDate)} (${b.quantity} units). Remove it from the shelf.`
      : `${label} expires on ${day(b.expiryDate)} (${b.quantity} units left)`;
    // no "resolved" in the filter: a batch that already had this alert (open OR resolved) never gets a second one
    const created = await upsertAlert(
      { batch: b._id, type },
      {
        $setOnInsert: {
          pharmacy: b.pharmacy, catalogItem: b.catalogItem._id, message, resolved: false,
          details: { batchNumber: b.batchNumber, expiryDate: b.expiryDate, quantity: b.quantity },
        },
      }
    );
    if (created) newAlerts.push({ pharmacy: b.pharmacy, message });
  }

  // close open batch alerts that no longer apply (batch emptied or deleted, or NearExpiry that has now expired)
  const openBatchAlerts = await Alert.find({ ...scope, type: { $in: ['NearExpiry', 'Expired'] }, resolved: false }, 'batch type');
  const stale = openBatchAlerts.filter((a) => !activeKeys.has(`${a.batch}:${a.type}`)).map((a) => a._id);
  if (stale.length) {
    await Alert.updateMany(
      { _id: { $in: stale } },
      { $set: { resolved: true, resolvedAt: now, resolvedBy: 'system', resolutionNote: 'No longer applies (batch emptied, removed or now expired)' } }
    );
  }

  // ----- 3. tell each owner about NEW alerts (one notification per pharmacy, plus an email if EMAIL_STOCK_ALERTS=true) -----
  const byPharmacy = new Map();
  for (const a of newAlerts) {
    const key = String(a.pharmacy);
    if (!byPharmacy.has(key)) byPharmacy.set(key, []);
    byPharmacy.get(key).push(a.message);
  }
  if (byPharmacy.size) {
    const pharmacies = await Pharmacy.find({ _id: { $in: [...byPharmacy.keys()] } }, 'name owner').populate('owner', 'email');
    for (const p of pharmacies) {
      if (!p.owner) continue;
      const messages = byPharmacy.get(String(p._id));
      const title = `${messages.length} new stock alert${messages.length === 1 ? '' : 's'}`;
      notify(p.owner._id, { type: 'stock_alert', title, message: messages.slice(0, 3).join('; ') + (messages.length > 3 ? ' ...' : ''), data: { pharmacyId: p._id } });
      if (env.email.stockAlerts) sendEmail(p.owner.email, `MedFind: ${title} for ${p.name}`).catch(() => {});
    }
  }

  return { created: newAlerts.length, autoResolved: lowCleared.modifiedCount + stale.length, pharmaciesNotified: byPharmacy.size };
}

function summary(a) {
  const item = a.catalogItem;
  return {
    id: a._id,
    type: a.type,
    typeLabel: ALERT_TYPE_LABELS[a.type],
    medicine: item && item.medicine ? medicineName(item.medicine) : null,
    catalogItemId: item && item._id ? item._id : item,
    batchId: a.batch,
    message: a.message,
    details: a.details,
    resolved: a.resolved,
    resolvedAt: a.resolvedAt || null,
    resolvedBy: a.resolvedBy || null,
    resolutionNote: a.resolutionNote || null,
    createdAt: a.createdAt,
  };
}

// ---------- Owner ----------

async function listAlerts(pharmacy, { status = 'open', type, page, limit, skip }) {
  await scanAlerts({ pharmacyId: pharmacy._id }); // always show fresh alerts

  const base = { pharmacy: pharmacy._id };
  const filter = { ...base, ...(type ? { type } : {}) };
  if (status === 'open') filter.resolved = false;
  if (status === 'resolved') filter.resolved = true;

  const [total, list, open, lowStock, nearExpiry, expired, resolved] = await Promise.all([
    Alert.countDocuments(filter),
    Alert.find(filter)
      .populate({ path: 'catalogItem', select: 'medicine', populate: { path: 'medicine', select: 'brandName strength' } })
      .sort({ resolved: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Alert.countDocuments({ ...base, resolved: false }),
    ...['LowStock', 'NearExpiry', 'Expired'].map((t) => Alert.countDocuments({ ...base, resolved: false, type: t })),
    Alert.countDocuments({ ...base, resolved: true }),
  ]);

  return {
    counts: { open, lowStock, nearExpiry, expired, resolved },
    nearExpiryDays: env.alerts.nearExpiryDays,
    alerts: list.map(summary),
    pagination: pageMeta(page, limit, total),
  };
}

async function resolveAlert(pharmacy, id, { note }) {
  const alert = await Alert.findOne({ _id: id, pharmacy: pharmacy._id });
  if (!alert) throw ApiError.notFound('Alert not found');
  if (alert.resolved) throw ApiError.conflict('This alert is already resolved');

  if (alert.type === 'LowStock') {
    const item = await CatalogItem.findById(alert.catalogItem);
    if (item && item.isActive && isLow(item)) {
      throw ApiError.conflict(`Stock is still below the minimum (${item.stockQuantity} of ${item.minStockLevel}). Restock or lower the minimum level first.`);
    }
  }

  alert.resolved = true;
  alert.resolvedAt = new Date();
  alert.resolvedBy = 'owner';
  if (note) alert.resolutionNote = note;
  await alert.save();
  await alert.populate({ path: 'catalogItem', select: 'medicine', populate: { path: 'medicine', select: 'brandName strength' } });
  return summary(alert);
}

/** Medicines in the owner's catalog with their stock and minimum level (lowest stock first). */
async function listStockLevels(pharmacy, { search }) {
  const items = await CatalogItem.find({ pharmacy: pharmacy._id, isActive: true })
    .populate('medicine', 'brandName genericName strength unit');
  const re = search ? new RegExp(escapeRegex(search), 'i') : null;
  return items
    .filter((i) => !re || re.test(i.medicine.brandName) || re.test(i.medicine.genericName))
    .map((i) => ({
      id: i._id,
      medicine: medicineName(i.medicine),
      genericName: i.medicine.genericName,
      unit: i.medicine.unit,
      stockQuantity: i.stockQuantity,
      minStockLevel: i.minStockLevel,
      stockStatus: i.stockStatus,
    }))
    .sort((a, b) => Number(b.stockQuantity <= b.minStockLevel) - Number(a.stockQuantity <= a.minStockLevel) || a.medicine.localeCompare(b.medicine));
}

async function setMinStockLevel(pharmacy, itemId, { minStockLevel }) {
  const item = await CatalogItem.findOne({ _id: itemId, pharmacy: pharmacy._id, isActive: true }).populate('medicine', 'brandName strength');
  if (!item) throw ApiError.notFound('Medicine not found in your catalog');
  item.minStockLevel = minStockLevel;
  await item.save();
  const scan = await scanAlerts({ pharmacyId: pharmacy._id }); // raise or clear the LowStock alert now
  return {
    id: item._id,
    medicine: medicineName(item.medicine),
    stockQuantity: item.stockQuantity,
    minStockLevel: item.minStockLevel,
    stockStatus: item.stockStatus,
    lowStockAlert: isLow(item) ? 'open' : 'none',
    scan,
  };
}

module.exports = { scanAlerts, listAlerts, resolveAlert, listStockLevels, setMinStockLevel };
