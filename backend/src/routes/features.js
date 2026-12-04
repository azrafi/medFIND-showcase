/**
 * Feature registry: which routers belong to which member.
 * Entries are added as each feature is introduced, e.g.
 *   catalog: { member: 1, title: 'Medicine Catalog Management', router: () => require('./catalog.routes') },
 */
const FEATURES = {
  verification: { member: 4, title: 'Pharmacy Verification & Reviews', router: () => require('./verification.routes') },
};

/** Members: { [no]: { name, studentId, portKey, features: [...], jobs: [...] } } */
const MEMBERS = {
  4: { name: 'Md Didarul Islam Nayan', portKey: 'member4', features: ['verification'], jobs: [] },
};

module.exports = { FEATURES, MEMBERS };
