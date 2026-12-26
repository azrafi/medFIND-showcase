/** Member 1 - Feature 1: Medicine Catalog Management */
const { CatalogItem, MasterMedicine, PriceHistory } = require('../models');
const ApiError = require('../utils/ApiError');
const { escapeRegex, pageMeta, medicineName } = require('../utils/helpers');
const { withTransaction } = require('./transaction');
const inventory = require('./inventory.service');
const { readSheet } = require('../utils/sheet');

const STATUS_FILTERS = {
  in_stock: { $expr: { $gt: ['$stockQuantity', '$minStockLevel'] } },
  low_stock: { $expr: { $and: [{ $gt: ['$stockQuantity', 0] }, { $lte: ['$stockQuantity', '$minStockLevel'] }] } },
  out_of_stock: { stockQuantity: { $lte: 0 } },
};

async function masterIdsMatching(search) {
  const rx = new RegExp(escapeRegex(search), 'i');
  const docs = await MasterMedicine.find({ $or: [{ brandName: rx }, { genericName: rx }] }, '_id');
  return docs.map((d) => d._id);
}

function formatItem(item) {
  const m = item.medicine;
  return {
    id: item._id,
    medicine: m && {
      id: m._id, brandName: m.brandName, genericName: m.genericName, manufacturer: m.manufacturer,
      strength: m.strength, dosageForm: m.dosageForm, requiresPrescription: m.requiresPrescription,
    },
    price: item.price,
    stockQuantity: item.stockQuantity,
    minStockLevel: item.minStockLevel,
    stockStatus: item.stockStatus,
    lastUpdatedAt: item.lastUpdatedAt,
  };
}

/** Step 1 of "Add medicine": browse the master list, flagging medicines already in this pharmacy's catalog. */
async function searchMasterList(pharmacy, { search, page, limit, skip }) {
  const filter = { isActive: true };
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ brandName: rx }, { genericName: rx }, { manufacturer: rx }];
  }
  const [total, docs] = await Promise.all([
    MasterMedicine.countDocuments(filter),
    MasterMedicine.find(filter).sort({ brandName: 1, strength: 1 }).skip(skip).limit(limit),
  ]);
  const inCatalog = await CatalogItem.find(
    { pharmacy: pharmacy._id, isActive: true, medicine: { $in: docs.map((d) => d._id) } }, 'medicine'
  );
  const inCatalogSet = new Set(inCatalog.map((c) => String(c.medicine)));
  return {
    medicines: docs.map((d) => ({
      id: d._id, brandName: d.brandName, genericName: d.genericName, manufacturer: d.manufacturer,
      strength: d.strength, dosageForm: d.dosageForm, requiresPrescription: d.requiresPrescription,
      alreadyInCatalog: inCatalogSet.has(String(d._id)),
    })),
    pagination: pageMeta(page, limit, total),
  };
}

async function listCatalog(pharmacy, { search, status, page, limit, skip }) {
  const base = { pharmacy: pharmacy._id, isActive: true };
  if (search) base.medicine = { $in: await masterIdsMatching(search) };
  const filter = status && status !== 'all' ? { ...base, ...STATUS_FILTERS[status] } : base;

  const [total, items, counts] = await Promise.all([
    CatalogItem.countDocuments(filter),
    CatalogItem.find(filter).populate('medicine').sort({ lastUpdatedAt: -1 }).skip(skip).limit(limit),
    Promise.all([
      CatalogItem.countDocuments(base),
      CatalogItem.countDocuments({ ...base, ...STATUS_FILTERS.in_stock }),
      CatalogItem.countDocuments({ ...base, ...STATUS_FILTERS.low_stock }),
      CatalogItem.countDocuments({ ...base, ...STATUS_FILTERS.out_of_stock }),
    ]),
  ]);

  return {
    counts: { all: counts[0], inStock: counts[1], lowStock: counts[2], outOfStock: counts[3] },
    items: items.map(formatItem),
    pagination: pageMeta(page, limit, total),
  };
}

async function findOwnedItem(pharmacy, itemId, { session } = {}) {
  const item = await CatalogItem.findOne({ _id: itemId, pharmacy: pharmacy._id, isActive: true })
    .populate('medicine').session(session || null);
  if (!item) throw ApiError.notFound('Catalog medicine not found in your pharmacy');
  return item;
}

async function getCatalogItem(pharmacy, itemId) {
  return formatItem(await findOwnedItem(pharmacy, itemId));
}

async function addToCatalog(pharmacy, user, { masterMedicineId, price, stockQuantity, minStockLevel }) {
  const medicine = await MasterMedicine.findOne({ _id: masterMedicineId, isActive: true });
  if (!medicine) throw ApiError.notFound('Medicine not found in the master list');

  const existing = await CatalogItem.findOne({ pharmacy: pharmacy._id, medicine: medicine._id });
  if (existing && existing.isActive) {
    throw ApiError.conflict(`${medicineName(medicine)} is already in your catalog`);
  }

  const itemId = await withTransaction(async (session) => {
    let item;
    if (existing) {
      // re-adding a previously removed medicine reactivates the same catalog entry
      existing.set({ isActive: true, price, minStockLevel, lastUpdatedAt: new Date() });
      item = await existing.save({ session });
    } else {
      [item] = await CatalogItem.create(
        [{ pharmacy: pharmacy._id, medicine: medicine._id, price, minStockLevel, stockQuantity: 0 }],
        { session }
      );
    }
    await inventory.setStockLevel(item, stockQuantity, session);
    await PriceHistory.create(
      [{ catalogItem: item._id, pharmacy: pharmacy._id, oldPrice: null, newPrice: price, changedBy: user._id, source: 'catalog-add' }],
      { session }
    );
    return item._id;
  });

  return getCatalogItem(pharmacy, itemId);
}

async function updateCatalogItem(pharmacy, user, itemId, { price, stockQuantity, minStockLevel }) {
  await withTransaction(async (session) => {
    const item = await findOwnedItem(pharmacy, itemId, { session });
    if (price !== undefined && price !== item.price) {
      await PriceHistory.create(
        [{ catalogItem: item._id, pharmacy: pharmacy._id, oldPrice: item.price, newPrice: price, changedBy: user._id, source: 'catalog-edit' }],
        { session }
      );
      item.price = price;
    }
    if (minStockLevel !== undefined) item.minStockLevel = minStockLevel;
    item.lastUpdatedAt = new Date();
    await item.save({ session });
    if (stockQuantity !== undefined) await inventory.setStockLevel(item, stockQuantity, session);
  });
  return getCatalogItem(pharmacy, itemId);
}

/** Soft delete: customers stop seeing it; existing reservations keep their snapshot and are not affected. */
async function removeCatalogItem(pharmacy, itemId) {
  const item = await findOwnedItem(pharmacy, itemId);
  item.isActive = false;
  item.lastUpdatedAt = new Date();
  await item.save();
  return { id: item._id, medicine: `${medicineName(item.medicine)}`, removed: true };
}

async function priceHistory(pharmacy, itemId) {
  const item = await findOwnedItem(pharmacy, itemId);
  const history = await PriceHistory.find({ catalogItem: item._id }).sort({ changedAt: -1 });
  return { item: formatItem(item), history };
}

// ----- Module 3: Bulk Inventory Update (CSV / Excel) -----
const MAX_BULK_ROWS = 1000;
const HEADER_SEARCH_ROWS = 10; // a title or notes may stand above the headings
const norm = (s) => String(s ?? '').toLowerCase().replace(/[\s_-]+/g, '');
/** Headings may carry a unit or a mark: "Price (BDT)", "Price in Tk", "Strength *". */
const normHeader = (s) => norm(String(s ?? '').replace(/\([^)]*\)|\[[^\]]*\]/g, '')).replace(/[*:.৳]/g, '').replace(/(in)?(bdt|tk|taka)$/, '');
/** Accepted header names (after normHeader) for each field. */
const COLUMNS = {
  brandName: ['brandname', 'brand', 'medicine', 'medicinename', 'name'],
  strength: ['strength'],
  dosageForm: ['dosageform', 'form'],
  manufacturer: ['manufacturer', 'company'],
  price: ['price', 'sellingprice', 'unitprice'],
  stockQuantity: ['stockquantity', 'stock', 'quantity', 'qty'],
  minStockLevel: ['minstocklevel', 'minstock'],
};

/** Finds the heading row and which column holds which field. ignored = headings we do not know. */
function readHeader(sheet) {
  const read = (row) => {
    const names = row.map(normHeader);
    const col = {};
    for (const [field, accepted] of Object.entries(COLUMNS)) col[field] = names.findIndex((h) => accepted.includes(h));
    const used = Object.values(col);
    return { col, ignored: row.map((c) => String(c).trim()).filter((c, i) => c && !used.includes(i)) };
  };
  const at = sheet.slice(0, HEADER_SEARCH_ROWS).findIndex((row) => {
    const { col } = read(row);
    return col.brandName >= 0 && col.strength >= 0;
  });
  const index = Math.max(at, 0); // none found: report what is missing in the first row
  return { index, ...read(sheet[index]) };
}

function parseNumber(raw, label, { int = false, min, max }) {
  if (raw === undefined || String(raw).trim() === '') return undefined;
  const n = Number(String(raw).trim());
  if (!Number.isFinite(n)) throw new Error(`${label} must be a number`);
  if (int && !Number.isInteger(n)) throw new Error(`${label} must be a whole number`);
  if (n < min || n > max) throw new Error(`${label} must be between ${min} and ${max}`);
  return n;
}

/**
 * Adds or updates many catalog medicines from a spreadsheet. Each row is matched to the master list by
 * brand name + strength (dosage form / manufacturer columns narrow ambiguous matches) and applied in its own
 * transaction, so one bad row never blocks the others. Price changes are recorded with source "bulk-import".
 * dryRun = preview only: validates and matches every row, writes nothing.
 */
async function bulkImport(pharmacy, user, file, { dryRun = false } = {}) {
  if (!file) throw ApiError.badRequest('Attach a .csv or .xlsx file in the "file" field');
  const sheet = readSheet(file).filter((r) => r.some((c) => String(c).trim() !== ''));
  if (sheet.length < 2) throw ApiError.badRequest('The file has no data rows');
  const { index: headerAt, col, ignored } = readHeader(sheet);
  const missing = ['brandName', 'strength'].filter((f) => col[f] < 0);
  if (col.price < 0 && col.stockQuantity < 0) missing.push('price or stockQuantity');
  if (missing.length) throw ApiError.badRequest(`Missing column(s): ${missing.join(', ')}`);
  const dataRows = sheet.length - 1 - headerAt;
  if (dataRows < 1) throw ApiError.badRequest('The file has no data rows');
  if (dataRows > MAX_BULK_ROWS) throw ApiError.badRequest(`At most ${MAX_BULK_ROWS} rows per file`);

  const masters = await MasterMedicine.find({ isActive: true });
  const seen = new Set();
  const results = [];

  for (let i = headerAt + 1; i < sheet.length; i += 1) {
    const cells = sheet[i];
    const get = (f) => (col[f] >= 0 ? String(cells[col[f]] ?? '').trim() : '');
    const row = { row: cells.number, brandName: get('brandName'), strength: get('strength') };
    try {
      if (!row.brandName || !row.strength) throw new Error('brandName and strength are required');
      const price = parseNumber(get('price'), 'price', { min: 0.01, max: 100000 });
      const stockQuantity = parseNumber(get('stockQuantity'), 'stockQuantity', { int: true, min: 0, max: 1000000 });
      const minStockLevel = parseNumber(get('minStockLevel'), 'minStockLevel', { int: true, min: 0, max: 1000000 });
      if (price === undefined && stockQuantity === undefined) throw new Error('Provide a price or a stock quantity');

      const form = norm(get('dosageForm'));
      const maker = norm(get('manufacturer'));
      const matches = masters.filter((m) => norm(m.brandName) === norm(row.brandName) && norm(m.strength) === norm(row.strength)
        && (!form || norm(m.dosageForm) === form) && (!maker || norm(m.manufacturer) === maker));
      if (matches.length === 0) throw new Error('Not found in the master medicine list');
      if (matches.length > 1) throw new Error('Matches several master medicines; add a dosageForm or manufacturer column');
      const medicine = matches[0];
      if (seen.has(String(medicine._id))) throw new Error('Duplicate of an earlier row in this file');
      seen.add(String(medicine._id));
      row.medicine = medicineName(medicine);

      // preview values (also shown after applying)
      const current = await CatalogItem.findOne({ pharmacy: pharmacy._id, medicine: medicine._id, isActive: true }, 'price stockQuantity');
      if (!current && price === undefined) throw new Error('New medicine: price is required');
      Object.assign(row, {
        currentPrice: current ? current.price : null, newPrice: price ?? current.price,
        currentStock: current ? current.stockQuantity : null, newStock: stockQuantity ?? (current ? current.stockQuantity : 0),
      });
      if (dryRun) {
        const changes = [];
        if (current && row.newPrice !== current.price) changes.push(`price ${current.price} → ${row.newPrice}`);
        if (current && row.newStock !== current.stockQuantity) changes.push(`stock ${current.stockQuantity} → ${row.newStock}`);
        results.push({ ...row, status: current ? 'updated' : 'added', message: current ? changes.join(', ') || 'No changes' : 'Will be added to catalog' });
        continue;
      }

      const outcome = await withTransaction(async (session) => {
        let item = await CatalogItem.findOne({ pharmacy: pharmacy._id, medicine: medicine._id }).session(session);
        const isNew = !item || !item.isActive;
        if (isNew && price === undefined) throw new Error('New medicine: price is required');
        const changes = [];
        const oldPrice = item && item.isActive ? item.price : null;

        if (!item) {
          [item] = await CatalogItem.create([{ pharmacy: pharmacy._id, medicine: medicine._id, price, minStockLevel: minStockLevel ?? 10, stockQuantity: 0 }], { session });
        } else {
          if (!item.isActive) item.isActive = true;
          if (price !== undefined) item.price = price;
          if (minStockLevel !== undefined) item.minStockLevel = minStockLevel;
          item.lastUpdatedAt = new Date();
          await item.save({ session });
        }
        if (price !== undefined && price !== oldPrice) {
          await PriceHistory.create([{ catalogItem: item._id, pharmacy: pharmacy._id, oldPrice, newPrice: price, changedBy: user._id, source: 'bulk-import' }], { session });
          if (!isNew) changes.push(`price ${oldPrice} → ${price}`);
        }
        if (stockQuantity !== undefined) {
          const before = item.stockQuantity;
          const after = await inventory.setStockLevel(item, stockQuantity, session);
          if (!isNew && after !== before) changes.push(`stock ${before} → ${after}`);
        }
        return { status: isNew ? 'added' : 'updated', message: isNew ? 'Added to catalog' : changes.join(', ') || 'No changes' };
      });
      results.push({ ...row, ...outcome });
    } catch (err) {
      results.push({ ...row, status: 'rejected', message: err.message });
    }
  }

  const count = (s) => results.filter((r) => r.status === s).length;
  return { summary: { total: results.length, added: count('added'), updated: count('updated'), rejected: count('rejected') }, ignoredColumns: ignored, rows: results };
}

module.exports = { bulkImport, searchMasterList, listCatalog, getCatalogItem, addToCatalog, updateCatalogItem, removeCatalogItem, priceHistory, formatItem };
