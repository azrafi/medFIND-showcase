/**
 * Seeds a DEVELOPMENT database with a small set of FAKE demo data (showcase version).
 * Safe to run repeatedly: it clears the collections of the models it seeds first.
 *
 *   npm run seed
 *
 * WARNING: this deletes all documents in the users, pharmacies, mastermedicines, catalogitems,
 * counters and notifications collections of the database in MONGODB_URI. Never point it at a shared database.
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

  console.log('Seed complete.');
  console.log('\nDemo accounts (FAKE, development only), password:', DEMO_PASSWORD);
  console.log(`  patient: ${patient.email}`);
  console.log(`  owner:   ${owner.email}  (${pharmacy.name})`);
  console.log(`  admin:   ${admin.email}`);
  console.log(`  owner:   ${pendingOwner.email}  (${pendingPharmacy.name}, Pending)`);
  console.log(`  owner:   ${rejectedOwner.email}  (${rejectedPharmacy.name}, Rejected)`);
  console.log(`  owner:   ${newOwner.email}  (no pharmacy yet)`);
  console.log('\nMedicines:');
  for (const m of meds) console.log(`  ${m._id}  ${m.brandName} ${m.strength}${m.requiresPrescription ? '  (prescription required)' : ''}`);
}

main()
  .catch((err) => {
    console.error('[seed] failed:', err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
