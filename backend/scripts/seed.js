/**
 * Seeds a DEVELOPMENT database with a small set of FAKE demo data (showcase version).
 * Safe to run repeatedly: it clears the collections of the models it seeds first.
 *
 *   npm run seed
 *
 * WARNING: this deletes all documents in the users, pharmacies, mastermedicines, catalogitems,
 * counters, notifications and searchlogs collections of the database in MONGODB_URI. Never point it at a shared database.
 *
 * Feature branches extend this file with their own sections (e.g. reservations).
 */
const env = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const M = require('../src/models');
const crypto = require('crypto');
const { Types } = require('mongoose');
const { addDays } = require('../src/utils/helpers');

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

// [brandName, genericName, manufacturer, strength, dosageForm, unit, requiresPrescription]
const MEDICINES = [
  ['Napa', 'Paracetamol', 'Beximco Pharmaceuticals', '500 mg', 'Tablet', 'pc', false],
  ['Fexo 120', 'Fexofenadine', 'Square Pharmaceuticals', '120 mg', 'Tablet', 'pc', false],
  ['Seclo 20', 'Omeprazole', 'Square Pharmaceuticals', '20 mg', 'Capsule', 'pc', false],
  ['Moxacil 500', 'Amoxicillin', 'Square Pharmaceuticals', '500 mg', 'Capsule', 'pc', true],
  // Medicine Search & Filter (Member 3): extra demo medicines so the filters have something to show
  ['Ace', 'Paracetamol', 'Square Pharmaceuticals', '500 mg', 'Tablet', 'pc', false],
  ['Napa Extra', 'Paracetamol + Caffeine', 'Beximco Pharmaceuticals', '500 mg + 65 mg', 'Tablet', 'pc', false],
  ['Napa Syrup', 'Paracetamol', 'Beximco Pharmaceuticals', '120 mg/5 ml', 'Syrup', 'bottle', false],
  ['Losectil 20', 'Omeprazole', 'Eskayef Pharmaceuticals', '20 mg', 'Capsule', 'pc', false],
  ['Fenadin 120', 'Fexofenadine', 'Renata', '120 mg', 'Tablet', 'pc', false],
  ['Alatrol', 'Cetirizine', 'Square Pharmaceuticals', '10 mg', 'Tablet', 'pc', false],
  ['Zimax 500', 'Azithromycin', 'Square Pharmaceuticals', '500 mg', 'Tablet', 'pc', true],
  ['Orsaline-N', 'Oral Rehydration Salts', 'SMC Enterprise', '10.25 g', 'Powder', 'pack', false],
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
  await item('Napa', 1.2, 300, 50, 2);
  await item('Fexo 120', 8, 15, 20, 24);
  await item('Seclo 20', 6, 0, 20, 72);
  await item('Moxacil 500', 12, 100, 20, 5);
  // Medicine Search & Filter (Member 3): listings for the extra demo medicines
  // (Losectil 20 and Orsaline-N stay unlisted, to show "0 pharmacies list this")
  await item('Ace', 1, 250, 50, 3);
  await item('Napa Extra', 2.5, 120, 30, 6);
  await item('Napa Syrup', 35, 0, 10, 48);
  await item('Fenadin 120', 9, 40, 20, 12);
  await item('Alatrol', 3, 200, 30, 8);
  await item('Zimax 500', 35, 25, 10, 20);

  // ---------- search log (Medicine Search & Filter, Member 3: popular searches) ----------
  await M.SearchLog.insertMany([['napa', 'Napa', 42], ['seclo 20', 'Seclo 20', 25], ['fexo 120', 'Fexo 120', 19], ['ace', 'Ace', 12], ['alatrol', 'Alatrol', 9], ['orsaline', 'Orsaline', 7]].map(([term, displayTerm, count]) => ({ term, displayTerm, count })));

  console.log('Seed complete.');
  console.log('\nDemo accounts (FAKE, development only), password:', DEMO_PASSWORD);
  console.log(`  patient: ${patient.email}`);
  console.log(`  owner:   ${owner.email}  (${pharmacy.name})`);
  console.log('\nMedicines:');
  for (const m of meds) console.log(`  ${m._id}  ${m.brandName} ${m.strength}${m.requiresPrescription ? '  (prescription required)' : ''}`);
}

main()
  .catch((err) => {
    console.error('[seed] failed:', err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
