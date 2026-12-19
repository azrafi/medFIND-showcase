/**
 * Seeds a DEVELOPMENT database with a small set of FAKE demo data (showcase version).
 * Safe to run repeatedly: it clears the collections of the models it seeds first.
 *
 *   npm run seed
 *
 * Run it only against a LOCAL TEST database (e.g. mongodb://127.0.0.1:27017/medfind_showcase), never the team's database.
 * WARNING: this deletes all documents in the users, pharmacies, mastermedicines, catalogitems,
 * counters, notifications, pricehistories, inventorybatches, reservations, searchlogs, reviews, areas, complaints, alerts, medicineinfos, emailtokens, featuredpharmacies and favourites collections of the database
 * in MONGODB_URI.
 *
 * Feature branches extend this file with their own sections (e.g. reservations).
 */
const env = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const M = require('../src/models');
const crypto = require('crypto');
const { Types } = require('mongoose');
const { localParts, addDays } = require('../src/utils/helpers');
const { recalculateRating } = require('../src/services/verification.service');
const { recalculateStock } = require('../src/services/inventory.service');
const { scanAlerts } = require('../src/services/alert.service');
const ai = require('../src/services/ai.service');

/** Deterministic ObjectIds so links and Postman requests keep working after every re-seed. */
const oid = (key) => new Types.ObjectId(crypto.createHash('md5').update(`medfind:${key}`).digest('hex').slice(0, 24));

if (env.nodeEnv === 'production' && !process.argv.includes('--force')) {
  console.error('Refusing to reset a production database. Pass --force if you really mean it.');
  process.exit(1);
}

// Dummy password for the fake demo accounts below (development only).
const DEMO_PASSWORD = 'DemoPass-123';
const now = new Date();
const days = (n) => addDays(now, n);
const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000);
const DAILY = (open, close) => [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open, close }));

/** Local date (YYYY-MM-DD) n days from today at HH:mm, Dhaka time. */
function localAt(n, hhmm) {
  return new Date(`${localParts(days(n)).dateKey}T${hhmm}:00${env.timezoneOffset}`);
}

// [brandName, genericName, manufacturer, strength, dosageForm, unit, requiresPrescription]
const MEDICINES = [
  ['Napa', 'Paracetamol', 'Beximco Pharmaceuticals', '500 mg', 'Tablet', 'pc', false],
  ['Fexo 120', 'Fexofenadine', 'Square Pharmaceuticals', '120 mg', 'Tablet', 'pc', false],
  ['Seclo 20', 'Omeprazole', 'Square Pharmaceuticals', '20 mg', 'Capsule', 'pc', false],
  ['Moxacil 500', 'Amoxicillin', 'Square Pharmaceuticals', '500 mg', 'Capsule', 'pc', true],
  // Member 1 (Medicine Catalog Management): more master-list medicines for the "Add medicine" search
  // (Member 3's Medicine Search & Filter also uses these for its filters)
  ['Napa Extra', 'Paracetamol + Caffeine', 'Beximco Pharmaceuticals', '500 mg + 65 mg', 'Tablet', 'pc', false],
  ['Napa Syrup', 'Paracetamol', 'Beximco Pharmaceuticals', '120 mg/5 ml', 'Syrup', 'bottle', false],
  ['Napa Extend', 'Paracetamol', 'Beximco Pharmaceuticals', '665 mg', 'Tablet', 'pc', false],
  ['Ace', 'Paracetamol', 'Square Pharmaceuticals', '500 mg', 'Tablet', 'pc', false],
  ['Ace Syrup', 'Paracetamol', 'Square Pharmaceuticals', '120 mg/5 ml', 'Syrup', 'bottle', false],
  ['Monas 10', 'Montelukast', 'ACME Laboratories', '10 mg', 'Tablet', 'pc', false],
  ['Alatrol', 'Cetirizine', 'Square Pharmaceuticals', '10 mg', 'Tablet', 'pc', false],
  ['Losectil 20', 'Omeprazole', 'Eskayef Pharmaceuticals', '20 mg', 'Capsule', 'pc', false],
  ['Maxpro 20', 'Esomeprazole', 'Renata', '20 mg', 'Tablet', 'pc', false],
  ['Sergel 20', 'Esomeprazole', 'Healthcare Pharmaceuticals', '20 mg', 'Capsule', 'pc', false],
  ['Fenadin 120', 'Fexofenadine', 'Renata', '120 mg', 'Tablet', 'pc', false],
  ['Azithrocin 500', 'Azithromycin', 'Beximco Pharmaceuticals', '500 mg', 'Tablet', 'pc', true],
  ['Ventolin Inhaler', 'Salbutamol', 'GlaxoSmithKline', '100 mcg', 'Inhaler', 'pc', true],
  ['Orsaline-N', 'Oral Rehydration Salts', 'SMC Enterprise', '10.25 g', 'Powder', 'pack', false],
  // Member 3 (Medicine Search & Filter): a second azithromycin brand (Azithrocin 500 is Beximco's) that no pharmacy
  // lists, so the search results show "0 pharmacies list this"
  ['Zimax 500', 'Azithromycin', 'Square Pharmaceuticals', '500 mg', 'Tablet', 'pc', true],
];

// Member 3 (Nearby Pharmacies & Sorting): areas for "Choose your location" [city, area, lat, lng] (approximate centre points)
const AREAS = [
  ['Dhaka', 'Mirpur 1', 23.7957, 90.3537], ['Dhaka', 'Mirpur 2', 23.8057, 90.361], ['Dhaka', 'Mirpur 10', 23.8069, 90.3687],
  ['Dhaka', 'Mirpur 11', 23.8193, 90.3654], ['Dhaka', 'Uttara', 23.8728, 90.3984], ['Dhaka', 'Dhanmondi', 23.7461, 90.3742],
  ['Dhaka', 'Gulshan', 23.7925, 90.4078], ['Dhaka', 'Banani', 23.7937, 90.4066], ['Dhaka', 'Mohammadpur', 23.7662, 90.3589],
  ['Dhaka', 'Motijheel', 23.733, 90.4172], ['Chattogram', 'Agrabad', 22.326, 91.812], ['Chattogram', 'GEC Circle', 22.359, 91.8215],
];

async function main() {
  await connectDB();
  await Promise.all(Object.values(M).map((Model) => Model.deleteMany({})));
  await Promise.all(Object.values(M).map((Model) => Model.syncIndexes()));

  // ---------- users (fake) ----------
  const mk = (name, email, role, phone) => M.User.create({ _id: oid(`user:${email}`), name, email, role, phone, password: DEMO_PASSWORD });
  const patient = await mk('Demo Patient', 'patient@example.test', 'patient', '01700000002');
  const owner = await mk('Demo Owner', 'owner@example.test', 'owner', '01700000003');

  // ---------- pharmacy (fake, verified) ----------
  const pharmacy = await M.Pharmacy.create({
    _id: oid('pharmacy:demo'),
    owner: owner._id,
    name: 'Demo Pharmacy',
    phone: '01700000001',
    email: 'demo.pharmacy@example.test',
    address: { line: 'House 1, Demo Road', area: 'Demo Area', city: 'Dhaka' },
    location: { type: 'Point', coordinates: [90.3687, 23.8069] },
    openingHours: DAILY('00:00', '23:59'),
    openingHoursText: 'Open 24 hours (demo)',
    licence: { tradeLicenceNo: 'TRD-DEMO-0001', drugLicenceNo: 'DL-DEMO-0001', submittedAt: days(-30) },
    verification: {
      status: 'Verified',
      note: 'Demo pharmacy',
      checklist: { tradeLicenceMatches: true, drugLicenceValid: true, contactComplete: true, noDuplicate: true },
      reviewedAt: days(-28),
      history: [{ status: 'Pending', at: days(-30), note: 'Registration submitted' }, { status: 'Verified', at: days(-28), note: 'Demo pharmacy' }],
    },
  });

  // ---------- master medicines ----------
  const meds = await M.MasterMedicine.insertMany(MEDICINES.map(([brandName, genericName, manufacturer, strength, dosageForm, unit, requiresPrescription]) => ({
    _id: oid(`medicine:${brandName}`), brandName, genericName, manufacturer, strength, dosageForm, unit, requiresPrescription,
  })));
  const med = (brand) => meds.find((m) => m.brandName === brand);

  // ---------- catalog items (stock set directly; no inventory batches in the showcase) ----------
  const item = (brand, price, stockQuantity, minStockLevel, updatedHoursAgo) => M.CatalogItem.create({
    _id: oid(`item:${pharmacy.name}:${brand}`), pharmacy: pharmacy._id, medicine: med(brand)._id,
    price, stockQuantity, minStockLevel, lastUpdatedAt: hoursAgo(updatedHoursAgo),
  });
  const napa = await item('Napa', 1.2, 300, 50, 2);
  const fexo = await item('Fexo 120', 8, 15, 20, 24);
  await item('Seclo 20', 6, 0, 20, 72);
  await item('Moxacil 500', 12, 100, 20, 5);
  // ---------- Member 3: Medicine Search & Filter (fake) ----------
  // listings for more search results (Ace and Alatrol are listed by Member 1's section below);
  // created before the stock-batch block so their stock is backed by batches too.
  // Zimax 500 stays unlisted, to show "0 pharmacies list this".
  await item('Napa Extra', 2.5, 120, 30, 6);
  await item('Napa Syrup', 35, 0, 10, 48);
  await item('Fenadin 120', 9, 40, 20, 12);

  // search log: popular searches
  await M.SearchLog.insertMany([['napa', 'Napa', 42], ['seclo 20', 'Seclo 20', 25], ['fexo 120', 'Fexo 120', 19], ['ace', 'Ace', 12], ['alatrol', 'Alatrol', 9], ['orsaline', 'Orsaline', 7]].map(([term, displayTerm, count]) => ({ term, displayTerm, count })));

  // ---------- Member 1: Medicine Catalog Management (fake demo data matching the Figma screens) ----------
  // more catalog rows so the list shows all three statuses and a second page (10 per page)
  await item('Ace Syrup', 32, 60, 10, 72);
  await item('Monas 10', 14, 95, 20, 96);
  await item('Ace', 1.5, 8, 30, 30);
  await item('Alatrol', 3, 240, 40, 12);
  await item('Losectil 20', 5.5, 0, 15, 200);
  await item('Maxpro 20', 7, 150, 25, 48);
  await item('Sergel 20', 7.5, 45, 20, 6);
  await item('Azithrocin 500', 35, 30, 10, 20);
  await item('Orsaline-N', 6, 400, 50, 168);
  // "Napa Extend" and "Ventolin Inhaler" are left out of the catalog so they can be added live from the master list
  // during the demo (Napa Extra, Napa Syrup and Fenadin 120 are listed by Member 3's section above).

  // Every catalog stock number is backed by inventory: one undated stock-adjustment batch per item,
  // so price/stock edits recalculate from batches exactly as they do in the real stock engine.
  const items = await M.CatalogItem.find({ pharmacy: pharmacy._id });
  await M.InventoryBatch.insertMany(items.filter((i) => i.stockQuantity > 0).map((i) => ({
    pharmacy: pharmacy._id, catalogItem: i._id, batchNumber: 'ADJ-STOCK', quantity: i.stockQuantity,
    initialQuantity: i.stockQuantity, expiryDate: null, source: 'adjustment',
  })));

  // price history: the price each item was added at, plus one earlier price change for Napa
  await M.PriceHistory.insertMany(items.map((i) => ({
    catalogItem: i._id, pharmacy: pharmacy._id, oldPrice: null, newPrice: i.medicine.equals(med('Napa')._id) ? 1 : i.price,
    changedBy: owner._id, source: 'catalog-add', changedAt: days(-20),
  })));
  await M.PriceHistory.create({
    catalogItem: oid(`item:${pharmacy.name}:Napa`), pharmacy: pharmacy._id, oldPrice: 1, newPrice: 1.2,
    changedBy: owner._id, source: 'catalog-edit', changedAt: hoursAgo(2),
  });

  // ---------- Member 1: Stock & Expiry Tracking (fake dated delivery batches matching the Figma screens) ----------
  // These items get real batches instead of the undated adjustment batch above. Expiry dates are relative to
  // today, so the 30/60/90-day and expired tabs always have rows. Stock is then recounted from NON-EXPIRED batches.
  // [brand, batchNumber, quantity, expiresInDays, purchasePrice]
  const BATCHES = [
    ['Napa', 'NP-2411', 120, 48, 0.85],
    ['Napa', 'NP-2412', 200, 920, 0.85],
    ['Napa', 'NP-2409', 20, 95, 0.8],
    ['Napa', 'NP-2301', 60, -33, 0.75], // expired: not counted
    ['Seclo 20', 'SC-2201', 25, -10, 4.5], // expired: Seclo 20 stays out of stock
    ['Fexo 120', 'FX-2405', 15, 55, 6],
    ['Ace Syrup', 'AS-2203', 60, 27, 25],
    ['Monas 10', 'MN-2310', 40, 85, 10],
    ['Monas 10', 'MN-2402', 55, 400, 10],
    ['Sergel 20', 'SG-2306', 45, 12, 5.5],
    ['Azithrocin 500', 'AZ-2311', 30, 18, 28],
    ['Losectil 20', 'LS-2210', 12, -5, 4], // expired: Losectil 20 stays out of stock
  ];
  const dated = [...new Set(BATCHES.map(([brand]) => oid(`item:${pharmacy.name}:${brand}`).toString()))];
  await M.InventoryBatch.deleteMany({ catalogItem: { $in: dated }, source: 'adjustment' });
  await M.InventoryBatch.insertMany(BATCHES.map(([brand, batchNumber, quantity, expiresIn, purchasePrice]) => ({
    pharmacy: pharmacy._id, catalogItem: oid(`item:${pharmacy.name}:${brand}`), batchNumber, quantity, initialQuantity: quantity,
    manufacturingDate: days(Math.min(expiresIn - 730, -30)), expiryDate: days(expiresIn), purchasePrice, source: 'delivery',
  })));
  for (const id of dated) await recalculateStock(id, { touch: false });

  // ---------- Member 2: reservations (fake) ----------
  // Confirmed/Ready reservations only HOLD stock (inventory.service.heldQuantity); batches are consumed on pickup.
  let seq = 1000;
  async function reservation({ item: catalogItem, qty, status, pickupAt, history, extra = {} }) {
    seq += 1;
    const m = await M.MasterMedicine.findById(catalogItem.medicine);
    return M.Reservation.create({
      code: `R-${seq}`, patient: patient._id, pharmacy: pharmacy._id, catalogItem: catalogItem._id, medicine: m._id,
      medicineSnapshot: { brandName: m.brandName, genericName: m.genericName, strength: m.strength, dosageForm: m.dosageForm, manufacturer: m.manufacturer, requiresPrescription: m.requiresPrescription },
      pharmacySnapshot: { name: pharmacy.name, area: pharmacy.address.area },
      quantity: qty, unitPrice: catalogItem.price, totalPrice: Number((catalogItem.price * qty).toFixed(2)),
      pickupAt, pickupDeadline: new Date(pickupAt.getTime() + env.reservation.graceMinutes * 60000),
      status, statusHistory: history, ...extra,
    });
  }
  // Pending request, as created by the reservation request form
  const rPending = await reservation({ item: napa, qty: 10, status: 'Pending', pickupAt: localAt(1, '18:00'), history: [{ status: 'Pending', by: patient._id, at: days(-0.1), note: 'Request sent' }] });
  // Confirmed by the owner: holds 5 units, so only 10 of the 15 Fexo 120 can still be reserved
  const rConfirmed = await reservation({ item: fexo, qty: 5, status: 'Confirmed', pickupAt: localAt(2, '17:00'), history: [{ status: 'Pending', by: patient._id, at: days(-1), note: 'Request sent' }, { status: 'Confirmed', by: owner._id, at: days(-0.9), note: 'Availability confirmed' }] });
  await M.Counter.create({ _id: 'reservation', seq });

  // ---------- Member 4: pharmacy verification (fake) ----------
  const admin = await mk('Demo Admin', 'admin@example.test', 'admin', '01700000010');
  const pendingOwner = await mk('Pending Owner', 'pending.owner@example.test', 'owner', '01700000011');
  const rejectedOwner = await mk('Rejected Owner', 'rejected.owner@example.test', 'owner', '01700000012');
  const newOwner = await mk('New Owner', 'new.owner@example.test', 'owner', '01700000013'); // no pharmacy yet: use to try registration
  const verificationPharmacy = (key, owner, name, phone, lng, lat, trade, drug, verification) => M.Pharmacy.create({
    _id: oid(`pharmacy:${key}`),
    owner: owner._id,
    name,
    phone,
    email: `${key}.pharmacy@example.test`,
    address: { line: `House 2, ${name} Road`, area: 'Demo Area', city: 'Dhaka' },
    location: { type: 'Point', coordinates: [lng, lat] },
    openingHours: DAILY('09:00', '22:00'),
    openingHoursText: '9 AM - 10 PM (demo)',
    licence: { tradeLicenceNo: trade, drugLicenceNo: drug, submittedAt: verification.status === 'Pending' ? days(-2) : days(-7) },
    verification,
  });
  const pendingPharmacy = await verificationPharmacy('pending', pendingOwner, 'Pending Demo Pharmacy', '01700000021', 90.3712, 23.8101, 'TRD-DEMO-0002', 'DL-DEMO-0002', {
    status: 'Pending',
    history: [{ status: 'Pending', by: pendingOwner._id, at: days(-2), note: 'Registration submitted' }],
  });
  const rejectedNote = 'Drug licence number does not match the licence document (demo)';
  const rejectedPharmacy = await verificationPharmacy('rejected', rejectedOwner, 'Rejected Demo Pharmacy', '01700000022', 90.3650, 23.8020, 'TRD-DEMO-0003', 'DL-DEMO-0003', {
    status: 'Rejected',
    note: rejectedNote,
    reviewedBy: admin._id,
    reviewedAt: days(-5),
    checklist: { tradeLicenceMatches: true, drugLicenceValid: false, contactComplete: true, noDuplicate: true },
    history: [{ status: 'Pending', by: rejectedOwner._id, at: days(-7), note: 'Registration submitted' }, { status: 'Rejected', by: admin._id, at: days(-5), note: rejectedNote }],
  });

  // ---------- Member 4: pharmacy reviews (fake) ----------
  // Collected reservations at Demo Pharmacy. Codes come from the reservation Counter so they stay unique.
  // Collected reservations do not hold stock, so catalog numbers are unchanged.
  const reviewerOne = await mk('Reviewer One', 'reviewer.one@example.test', 'patient', '01700000031');
  const reviewerTwo = await mk('Reviewer Two', 'reviewer.two@example.test', 'patient', '01700000032');
  async function collectedReservation(who, catalogItem, qty, dayOffset, extra = {}) {
    const seqNo = await M.Counter.next('reservation', 1000);
    const m = await M.MasterMedicine.findById(catalogItem.medicine);
    const pickupAt = localAt(dayOffset, '18:00');
    const at = (h) => new Date(pickupAt.getTime() + h * 3600 * 1000);
    return M.Reservation.create({
      code: `R-${seqNo}`, patient: who._id, pharmacy: pharmacy._id, catalogItem: catalogItem._id, medicine: m._id,
      medicineSnapshot: { brandName: m.brandName, genericName: m.genericName, strength: m.strength, dosageForm: m.dosageForm, manufacturer: m.manufacturer, requiresPrescription: m.requiresPrescription },
      pharmacySnapshot: { name: pharmacy.name, area: pharmacy.address.area },
      quantity: qty, unitPrice: catalogItem.price, totalPrice: Number((catalogItem.price * qty).toFixed(2)),
      pickupAt, pickupDeadline: new Date(pickupAt.getTime() + env.reservation.graceMinutes * 60000),
      status: 'Collected', collectedAt: pickupAt,
      statusHistory: [
        { status: 'Pending', by: who._id, at: at(-26), note: 'Request sent' },
        { status: 'Confirmed', by: owner._id, at: at(-25), note: 'Availability confirmed' },
        { status: 'ReadyForPickup', by: owner._id, at: at(-2), note: 'Ready for pickup' },
        { status: 'Collected', by: owner._id, at: pickupAt, note: 'Collected by patient' },
      ],
      ...extra,
    });
  }
  // the demo patient can review this one (not reviewed yet)
  const rReviewable = await collectedReservation(patient, napa, 10, -3);
  const rReviewerOne = await collectedReservation(reviewerOne, fexo, 2, -12, { reviewed: true });
  const rReviewerTwo = await collectedReservation(reviewerTwo, napa, 20, -20, { reviewed: true });
  const review = (who, r, rating, text, daysAgo) => M.Review.create({ patient: who._id, pharmacy: pharmacy._id, reservation: r._id, rating, text, createdAt: days(-daysAgo) });
  await review(reviewerOne, rReviewerOne, 5, 'Medicine was in stock exactly as listed. Quick pickup. (demo)', 11);
  await review(reviewerTwo, rReviewerTwo, 4, 'Good price. Waited a few minutes at pickup. (demo)', 19);
  const demoRating = await recalculateRating(pharmacy._id);

  // ---------- Member 2: reservation status tracking (fake) ----------
  // More statuses for the demo patient's list and timeline. Codes come from the reservation Counter, after the reviews above.
  async function statusReservation(catalogItem, qty, status, pickupAt, history, extra = {}) {
    const seqNo = await M.Counter.next('reservation', 1000);
    const m = await M.MasterMedicine.findById(catalogItem.medicine);
    return M.Reservation.create({
      code: `R-${seqNo}`, patient: patient._id, pharmacy: pharmacy._id, catalogItem: catalogItem._id, medicine: m._id,
      medicineSnapshot: { brandName: m.brandName, genericName: m.genericName, strength: m.strength, dosageForm: m.dosageForm, manufacturer: m.manufacturer, requiresPrescription: m.requiresPrescription },
      pharmacySnapshot: { name: pharmacy.name, area: pharmacy.address.area },
      quantity: qty, unitPrice: catalogItem.price, totalPrice: Number((catalogItem.price * qty).toFixed(2)),
      pickupAt, pickupDeadline: new Date(pickupAt.getTime() + env.reservation.graceMinutes * 60000),
      status, statusHistory: history, ...extra,
    });
  }
  const fenadin = await M.CatalogItem.findById(oid(`item:${pharmacy.name}:Fenadin 120`));
  const seclo = await M.CatalogItem.findById(oid(`item:${pharmacy.name}:Seclo 20`));
  // Ready for pickup: holds 4 units, so only 36 of the 40 Fenadin 120 can still be reserved
  const rReady = await statusReservation(fenadin, 4, 'ReadyForPickup', localAt(1, '18:00'), [
    { status: 'Pending', by: patient._id, at: days(-1), note: 'Request sent' },
    { status: 'Confirmed', by: owner._id, at: days(-0.95), note: 'Availability confirmed' },
    { status: 'ReadyForPickup', by: owner._id, at: days(-0.5), note: 'Ready for pickup' },
  ]);
  // Rejected and Cancelled reservations hold no stock
  const rejectMessage = 'Sorry, this medicine is sold out. New stock arrives next week. (demo)';
  const rRejected = await statusReservation(seclo, 2, 'Rejected', localAt(-4, '17:00'), [
    { status: 'Pending', by: patient._id, at: days(-5), note: 'Request sent' },
    { status: 'Rejected', by: owner._id, at: days(-4.9), note: `Out of stock: ${rejectMessage}` },
  ], { rejection: { reason: 'Out of stock', message: rejectMessage } });
  const rCancelled = await statusReservation(fexo, 3, 'Cancelled', localAt(-8, '10:00'), [
    { status: 'Pending', by: patient._id, at: days(-9), note: 'Request sent' },
    { status: 'Cancelled', by: patient._id, at: days(-8.5), note: 'Cancelled by patient' },
  ]);

  // ---------- Member 3: Nearby Pharmacies & Sorting (fake) ----------
  await M.Area.insertMany(AREAS.map(([city, name, lat, lng]) => ({ _id: oid(`area:${name}`), city, name, location: { type: 'Point', coordinates: [lng, lat] } })));
  // More verified pharmacies at different distances from Mirpur 10 (where Demo Pharmacy is), with different prices,
  // stock levels and opening hours, so the distance / price / recently-updated sorts and "Open now" have something to show.
  // Nearby Demo Pharmacy D is in Dhanmondi (about 7 km away): it appears only with a 10 km or larger radius.
  async function nearbyPharmacy(key, name, area, lat, lng, phoneNo, open, close, listings) {
    const n = String(phoneNo).padStart(2, '0');
    const nearbyOwner = await mk(`${name} Owner`, `nearby.${key}.owner@example.test`, 'owner', `017000000${n}`);
    const p = await M.Pharmacy.create({
      _id: oid(`pharmacy:nearby-${key}`),
      owner: nearbyOwner._id,
      name,
      phone: `017000001${n}`,
      email: `nearby.${key}.pharmacy@example.test`,
      address: { line: `House ${phoneNo}, Demo Lane`, area, city: 'Dhaka' },
      location: { type: 'Point', coordinates: [lng, lat] },
      openingHours: DAILY(open, close),
      openingHoursText: `${open} - ${close} (demo)`,
      licence: { tradeLicenceNo: `TRD-DEMO-01${n}`, drugLicenceNo: `DL-DEMO-01${n}`, submittedAt: days(-20) },
      verification: {
        status: 'Verified',
        note: 'Demo pharmacy',
        checklist: { tradeLicenceMatches: true, drugLicenceValid: true, contactComplete: true, noDuplicate: true },
        reviewedBy: admin._id,
        reviewedAt: days(-18),
        history: [{ status: 'Pending', at: days(-20), note: 'Registration submitted' }, { status: 'Verified', by: admin._id, at: days(-18), note: 'Demo pharmacy' }],
      },
    });
    for (const [brand, price, stockQuantity, minStockLevel, updatedHoursAgo] of listings) {
      const ci = await M.CatalogItem.create({
        _id: oid(`item:${name}:${brand}`), pharmacy: p._id, medicine: med(brand)._id,
        price, stockQuantity, minStockLevel, lastUpdatedAt: hoursAgo(updatedHoursAgo),
      });
      // stock backed by one undated adjustment batch, like Demo Pharmacy's items above
      if (stockQuantity > 0) {
        await M.InventoryBatch.create({ pharmacy: p._id, catalogItem: ci._id, batchNumber: 'ADJ-STOCK', quantity: stockQuantity, initialQuantity: stockQuantity, expiryDate: null, source: 'adjustment' });
      }
      await M.PriceHistory.create({ catalogItem: ci._id, pharmacy: p._id, oldPrice: null, newPrice: price, changedBy: nearbyOwner._id, source: 'catalog-add', changedAt: days(-15) });
    }
    return { pharmacy: p, owner: nearbyOwner };
  }
  // [brand, price, stock, minStockLevel, updated hours ago]
  const nearbyDemo = [
    await nearbyPharmacy('a', 'Nearby Demo Pharmacy A', 'Mirpur 10', 23.8075, 90.368, 41, '08:00', '23:00', [['Napa', 1.1, 80, 30, 1], ['Fexo 120', 8.5, 12, 20, 30], ['Seclo 20', 6.5, 40, 20, 10]]),
    await nearbyPharmacy('b', 'Nearby Demo Pharmacy B', 'Mirpur 2', 23.805, 90.3625, 42, '09:00', '21:00', [['Napa', 1.0, 200, 50, 20], ['Seclo 20', 6, 60, 20, 4]]),
    await nearbyPharmacy('c', 'Nearby Demo Pharmacy C', 'Mirpur 11', 23.819, 90.366, 43, '06:00', '08:00', [['Napa', 1.3, 25, 30, 8], ['Fexo 120', 7.5, 50, 20, 3]]),
    await nearbyPharmacy('d', 'Nearby Demo Pharmacy D', 'Dhanmondi', 23.7465, 90.375, 44, '09:00', '22:00', [['Napa', 1.15, 150, 30, 12]]),
  ];

  // ---------- Member 2: reservation history & reorder (fake) ----------
  // More finished reservations for the history filters, each showing a different reorder case.
  // Codes come from the reservation Counter. Finished reservations hold no stock.
  async function finishedReservation(at, brand, qty, status, dayOffset, finalSteps, { unitPrice, ...extra } = {}) {
    const seqNo = await M.Counter.next('reservation', 1000);
    const m = med(brand);
    const catalogItem = await M.CatalogItem.findById(oid(`item:${at.pharmacy.name}:${brand}`));
    const price = unitPrice ?? catalogItem.price;
    const pickupAt = localAt(dayOffset, '18:00');
    const hours = (h) => new Date(pickupAt.getTime() + h * 3600 * 1000);
    return M.Reservation.create({
      code: `R-${seqNo}`, patient: patient._id, pharmacy: at.pharmacy._id, catalogItem: catalogItem._id, medicine: m._id,
      medicineSnapshot: { brandName: m.brandName, genericName: m.genericName, strength: m.strength, dosageForm: m.dosageForm, manufacturer: m.manufacturer, requiresPrescription: m.requiresPrescription },
      pharmacySnapshot: { name: at.pharmacy.name, area: at.pharmacy.address.area },
      quantity: qty, unitPrice: price, totalPrice: Number((price * qty).toFixed(2)),
      pickupAt, pickupDeadline: new Date(pickupAt.getTime() + env.reservation.graceMinutes * 60000),
      status, createdAt: hours(-26),
      statusHistory: [{ status: 'Pending', by: patient._id, at: hours(-26), note: 'Request sent' }, ...finalSteps(hours, at.owner)],
      ...(status === 'Collected' ? { collectedAt: pickupAt } : {}),
      ...extra,
    });
  }
  const collectedSteps = (hours, by) => [
    { status: 'Confirmed', by: by._id, at: hours(-25), note: 'Availability confirmed' },
    { status: 'ReadyForPickup', by: by._id, at: hours(-2), note: 'Ready for pickup' },
    { status: 'Collected', by: by._id, at: hours(0), note: 'Collected by patient' },
  ];
  const demoPharmacy = { pharmacy, owner };
  const rxMessage = 'This is a prescription-only medicine. Please attach a prescription. (demo)';
  const rHistory = [
    // the price went from 0.90 to 1.00 since then (price history below)
    await finishedReservation(nearbyDemo[1], 'Napa', 20, 'Collected', -10, collectedSteps, { unitPrice: 0.9 }),
    // 20 were collected then, only 12 are in stock now
    await finishedReservation(nearbyDemo[0], 'Fexo 120', 20, 'Collected', -13, collectedSteps),
    // same price, enough stock: a plain reorder
    await finishedReservation(demoPharmacy, 'Alatrol', 10, 'Expired', -15, (hours) => [
      { status: 'Expired', at: hours(env.reservation.graceMinutes / 60), note: 'Pickup deadline passed' },
    ]),
    // prescription-only: a reorder needs a new prescription image
    await finishedReservation(demoPharmacy, 'Moxacil 500', 10, 'Rejected', -17, (hours, by) => [
      { status: 'Rejected', by: by._id, at: hours(-24), note: `Prescription required: ${rxMessage}` },
    ], { rejection: { reason: 'Prescription required', message: rxMessage } }),
  ];
  const napaAtB = oid(`item:${nearbyDemo[1].pharmacy.name}:Napa`);
  await M.PriceHistory.updateOne({ catalogItem: napaAtB, source: 'catalog-add' }, { newPrice: 0.9 });
  await M.PriceHistory.create({
    catalogItem: napaAtB, pharmacy: nearbyDemo[1].pharmacy._id, oldPrice: 0.9, newPrice: 1,
    changedBy: nearbyDemo[1].owner._id, source: 'catalog-edit', changedAt: hoursAgo(20),
  });

  // ---------- Member 4: Complaints & Disputes (fake) ----------
  // Codes (C-201, C-202, ...) come from the complaint Counter. Only RESOLVED complaints from the last 30 days count
  // towards suspension (3 needed): Nearby Demo Pharmacy B has 2 plus one Open complaint, so resolving that one live
  // in the admin screen makes "Suspend pharmacy" available.
  const complaint = async (data) => {
    const seqNo = await M.Counter.next('complaint', 200);
    return M.Complaint.create({ code: `C-${seqNo}`, ...data });
  };
  const { pharmacy: pharmacyB, owner: ownerB } = nearbyDemo[1];
  // Open, no reply yet: the Demo Owner can respond to it live
  const cOpen = await complaint({
    patient: patient._id, pharmacy: pharmacy._id, targetType: 'reservation', reservation: rRejected._id,
    issueType: 'Medicine listed but unavailable', status: 'Open',
    description: 'Seclo 20 was listed on the app, but my reservation was rejected as sold out. (demo)',
    history: [{ action: 'filed', status: 'Open', by: patient._id, at: days(-2) }],
  });
  // Under review with the pharmacy's reply: the admin can resolve or dismiss it live
  const cReview = await complaint({
    patient: patient._id, pharmacy: pharmacy._id, targetType: 'pharmacy', issueType: 'Overcharging', status: 'UnderReview',
    description: 'I was charged Tk 10 per strip of Napa, but the app listed Tk 1.20 per tablet. (demo)',
    pharmacyResponse: { message: 'The price on the app was updated late. We will refund the difference. (demo)', respondedAt: days(-3), respondedBy: owner._id },
    history: [
      { action: 'filed', status: 'Open', by: patient._id, at: days(-4) },
      { action: 'pharmacy_response', status: 'Open', by: owner._id, at: days(-3), note: 'Pharmacy responded' },
      { action: 'status_change', status: 'UnderReview', by: admin._id, at: days(-2) },
    ],
  });
  // Dismissed (closed): no policy violation found
  const cDismissed = await complaint({
    patient: reviewerTwo._id, pharmacy: pharmacy._id, targetType: 'pharmacy', issueType: 'Rude behaviour', status: 'Dismissed',
    description: 'The pharmacist was impatient when I asked questions. (demo)',
    pharmacyResponse: { message: 'Our staff followed our service standards, but we apologise for the experience. (demo)', respondedAt: days(-9), respondedBy: owner._id },
    resolutionNote: 'No policy violation found.', reviewedBy: admin._id, resolvedAt: days(-8),
    history: [
      { action: 'filed', status: 'Open', by: reviewerTwo._id, at: days(-10) },
      { action: 'pharmacy_response', status: 'Open', by: owner._id, at: days(-9), note: 'Pharmacy responded' },
      { action: 'status_change', status: 'Dismissed', by: admin._id, at: days(-8), note: 'No policy violation found.' },
    ],
  });
  // Nearby Demo Pharmacy B: two valid (Resolved) complaints in the last 30 days + one Open
  const resolvedB = (who, issueType, description, d) => complaint({
    patient: who._id, pharmacy: pharmacyB._id, targetType: 'pharmacy', issueType, description, status: 'Resolved',
    resolutionNote: 'Complaint upheld. Warning issued to the pharmacy. (demo)', reviewedBy: admin._id, resolvedAt: days(-d),
    history: [
      { action: 'filed', status: 'Open', by: who._id, at: days(-d - 3) },
      { action: 'status_change', status: 'Resolved', by: admin._id, at: days(-d), note: 'Complaint upheld. Warning issued to the pharmacy. (demo)' },
    ],
  });
  const cResolvedB1 = await resolvedB(reviewerOne, 'Overcharging', 'Charged Tk 1.50 per Napa tablet instead of the listed Tk 1.00. (demo)', 6);
  const cResolvedB2 = await resolvedB(reviewerTwo, 'Medicine listed but unavailable', 'Seclo 20 was listed in stock, but they had none when I arrived. (demo)', 12);
  const cOpenB = await complaint({
    patient: patient._id, pharmacy: pharmacyB._id, targetType: 'pharmacy', issueType: 'Expired or damaged medicine', status: 'Open',
    description: 'The Napa strip I bought had expired two months earlier. (demo)',
    history: [{ action: 'filed', status: 'Open', by: patient._id, at: days(-1) }],
  });

  // ---------- Member 3: Featured Pharmacies & Favourites (fake) ----------
  // Nearby Demo Pharmacy A gets two reviews (5 and 4 stars), so it is "well-rated" and the admin can feature it live.
  const { pharmacy: pharmacyA, owner: ownerA } = nearbyDemo[0];
  const napaA = await M.CatalogItem.findOne({ pharmacy: pharmacyA._id, medicine: med('Napa')._id });
  async function collectedAtA(who, qty, dayOffset) {
    const seqNo = await M.Counter.next('reservation', 1000);
    const m = med('Napa');
    const pickupAt = localAt(dayOffset, '17:00');
    const at = (h) => new Date(pickupAt.getTime() + h * 3600 * 1000);
    return M.Reservation.create({
      code: `R-${seqNo}`, patient: who._id, pharmacy: pharmacyA._id, catalogItem: napaA._id, medicine: m._id,
      medicineSnapshot: { brandName: m.brandName, genericName: m.genericName, strength: m.strength, dosageForm: m.dosageForm, manufacturer: m.manufacturer, requiresPrescription: m.requiresPrescription },
      pharmacySnapshot: { name: pharmacyA.name, area: pharmacyA.address.area },
      quantity: qty, unitPrice: napaA.price, totalPrice: Number((napaA.price * qty).toFixed(2)),
      pickupAt, pickupDeadline: new Date(pickupAt.getTime() + env.reservation.graceMinutes * 60000),
      status: 'Collected', collectedAt: pickupAt, reviewed: true,
      statusHistory: [
        { status: 'Pending', by: who._id, at: at(-20), note: 'Request sent' },
        { status: 'Confirmed', by: ownerA._id, at: at(-19), note: 'Availability confirmed' },
        { status: 'ReadyForPickup', by: ownerA._id, at: at(-1), note: 'Ready for pickup' },
        { status: 'Collected', by: ownerA._id, at: pickupAt, note: 'Collected by patient' },
      ],
    });
  }
  const rA1 = await collectedAtA(reviewerOne, 10, -8);
  const rA2 = await collectedAtA(reviewerTwo, 20, -15);
  await M.Review.create({ patient: reviewerOne._id, pharmacy: pharmacyA._id, reservation: rA1._id, rating: 5, text: 'Close by and always has Napa in stock. (demo)', createdAt: days(-7) });
  await M.Review.create({ patient: reviewerTwo._id, pharmacy: pharmacyA._id, reservation: rA2._id, rating: 4, text: 'Friendly staff, quick pickup. (demo)', createdAt: days(-14) });
  const ratingA = await recalculateRating(pharmacyA._id);
  // Demo Pharmacy is featured now (until 11 days from today) and was featured once before (expired)
  await M.FeaturedPharmacy.create({ pharmacy: pharmacy._id, startsAt: days(-40), endsAt: days(-26), note: 'Launch promotion (demo)', createdBy: admin._id });
  const featuredDemo = await M.FeaturedPharmacy.create({ pharmacy: pharmacy._id, startsAt: days(-3), endsAt: days(11), note: 'Top rated in Mirpur (demo)', createdBy: admin._id });
  // the demo patient's favourites
  await M.Favourite.insertMany([
    { user: patient._id, kind: 'pharmacy', pharmacy: pharmacy._id },
    { user: patient._id, kind: 'pharmacy', pharmacy: pharmacyA._id },
    { user: patient._id, kind: 'medicine', medicine: med('Napa')._id },
    { user: patient._id, kind: 'medicine', medicine: med('Fexo 120')._id },
  ]);

  // ---------- Member 4: Low-Stock & Expiry Alerts (fake) ----------
  // Alerts come from the real scan over Member 1's demo stock: low-stock items (Fexo 120, Ace, Seclo 20, ...),
  // batches expiring within 30 days (Ace Syrup, Sergel 20, Azithrocin 500) and expired batches (NP-2301, SC-2201, LS-2210).
  const alertScan = await scanAlerts();
  // one alert the owner already dealt with, so the Resolved tab has an example
  await M.Alert.updateOne(
    { type: 'Expired', 'details.batchNumber': 'NP-2301' },
    { $set: { resolved: true, resolvedAt: hoursAgo(3), resolvedBy: 'owner', resolutionNote: 'Expired strips removed from the shelf and returned to the supplier. (demo)' } }
  );

  // ---------- Member 4: AI Medicine Information (fake, demo generator, no API key needed) ----------
  async function aiInfo(brand, status, { editUses, note } = {}) {
    const m = med(brand);
    // always the offline demo text, so seeding never calls Gemini (even when GEMINI_API_KEY is set)
    const content = ai.cleanContent(ai.demoSummary(m));
    const aiModel = 'demo-template';
    if (editUses) content.uses = editUses;
    const flags = ai.safetyCheck(content);
    const history = [{ action: 'generated', by: admin._id, at: days(-3), note: 'demo generator' }];
    if (status !== 'Pending') history.push({ action: status.toLowerCase(), by: admin._id, at: days(-2), note });
    return M.MedicineInfo.create({
      medicine: m._id, content, status, source: 'demo', aiModel, flags, generatedBy: admin._id, generatedAt: days(-3),
      ...(status !== 'Pending' ? { reviewedBy: admin._id, reviewedAt: days(-2), reviewNote: note } : {}),
      history,
    });
  }
  const infos = [
    await aiInfo('Napa', 'Published'),
    await aiInfo('Fexo 120', 'Published'),
    await aiInfo('Seclo 20', 'Pending'),
    // contains a dose instruction on purpose: the safety check flags it and Publish is blocked until it is edited
    await aiInfo('Moxacil 500', 'Pending', { editUses: ['Bacterial infections such as chest, ear and throat infections', 'Take 1 capsule three times a day for 7 days'] }),
    await aiInfo('Alatrol', 'Rejected', { note: 'Side effects list is too short. Regenerate. (demo)' }),
  ];

  console.log('Seed complete.');
  console.log('\nDemo accounts (FAKE, development only), password:', DEMO_PASSWORD);
  console.log(`  patient: ${patient.email}`);
  console.log(`  owner:   ${owner.email}  (${pharmacy.name})`);
  console.log(`  admin:   ${admin.email}`);
  console.log(`  owner:   ${pendingOwner.email}  (${pendingPharmacy.name}, Pending)`);
  console.log(`  owner:   ${rejectedOwner.email}  (${rejectedPharmacy.name}, Rejected)`);
  console.log(`  owner:   ${newOwner.email}  (no pharmacy yet)`);
  console.log(`  patient: ${reviewerOne.email}, ${reviewerTwo.email}  (wrote the demo reviews)`);
  for (const { pharmacy: p, owner: o } of nearbyDemo) console.log(`  owner:   ${o.email}  (${p.name}, ${p.address.area})`);
  console.log(`\n${pharmacy.name} rating: ${demoRating.ratingAverage} from ${demoRating.ratingCount} reviews`);
  console.log('\nMedicines:');
  for (const m of meds) console.log(`  ${m._id}  ${m.brandName} ${m.strength}${m.requiresPrescription ? '  (prescription required)' : ''}`);
  console.log('\nReservations:');
  for (const r of [rPending, rConfirmed, rReviewable, rReviewerOne, rReviewerTwo, rReady, rRejected, rCancelled, ...rHistory]) console.log(`  ${r.code}  ${r.medicineSnapshot.brandName} x ${r.quantity}  ${r.status}`);
  console.log('\nComplaints:');
  for (const c of [cOpen, cReview, cDismissed, cResolvedB1, cResolvedB2, cOpenB]) console.log(`  ${c.code}  ${c.issueType}  ${c.status}  (${c.pharmacy.equals(pharmacyB._id) ? pharmacyB.name : pharmacy.name})`);
  console.log(`  ${pharmacyB.name} (owner ${ownerB.email}): 2 of 3 valid complaints needed for suspension; resolve ${cOpenB.code} to reach 3`);
  console.log('\nFeatured pharmacies:');
  console.log(`  ${pharmacy.name}: featured until ${featuredDemo.endsAt.toISOString().slice(0, 10)}`);
  console.log(`  ${pharmacyA.name}: rating ${ratingA.ratingAverage} from ${ratingA.ratingCount} reviews, can be featured from the admin screen`);
  console.log(`  ${patient.email} has 2 favourite pharmacies and 2 favourite medicines`);

  console.log(`\nStock alerts: ${alertScan.created} raised by the scan (NP-2301 marked resolved by the owner)`);
  console.log('AI medicine summaries:');
  for (const i of infos) console.log(`  ${meds.find((m) => m._id.equals(i.medicine)).brandName}  ${i.status}${i.flags.length ? `  (${i.flags.length} safety flag${i.flags.length === 1 ? "" : "s"})` : ''}`);
}

main()
  .catch((err) => {
    console.error('[seed] failed:', err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
